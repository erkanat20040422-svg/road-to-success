/**
 * Генератор SVG-плейсхолдеров в web/public/sprites (T-10).
 *
 * Запуск из web/:  node dev/placeholders.js
 *
 * Рисует попиксельно в буфер и пишет SVG из прямоугольников с shape-rendering="crispEdges".
 * Цвета берутся из src/styles/palette.css по имени переменной, поэтому в SVG только цвета палитры.
 * Размеры и кадры должны совпадать с src/assets/registry.ts — это проверяет src/assets/sprites.test.ts.
 * Когда появится настоящий арт, генератор не нужен: файл кладут поверх или меняют путь в реестре.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(webDir, 'public', 'sprites');

// ── палитра ──────────────────────────────────────────────────────────────

const paletteCss = readFileSync(join(webDir, 'src/styles/palette.css'), 'utf8');
const palette = new Map();
for (const [, name, hex] of paletteCss.matchAll(/--c-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)) {
  palette.set(name, hex.toLowerCase());
}

/** K.inkSoft → значение --c-ink-soft, K.skin1 → --c-skin-1. Неизвестное имя — ошибка. */
const K = new Proxy(
  {},
  {
    get(_, prop) {
      const name = String(prop)
        .replace(/([A-Z])/g, '-$1')
        .replace(/(\d+)/g, '-$1')
        .toLowerCase();
      const hex = palette.get(name);
      if (!hex) throw new Error(`нет цвета --c-${name} в palette.css`);
      return hex;
    },
  },
);

// ── пиксельный буфер ─────────────────────────────────────────────────────

class Pix {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }

  get(x, y) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x];
  }

  set(x, y, color) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = color;
    return this;
  }

  /** Прямоугольник; color = null стирает. */
  rect(x, y, w, h, color) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, color);
    return this;
  }

  /** Прямоугольник со ступенчатыми углами: top[i] / bottom[i] — сколько px срезать в i-й строке от края. */
  round(x, y, w, h, color, top = [1], bottom = top) {
    for (let j = 0; j < h; j++) {
      const cut = Math.max(top[j] ?? 0, bottom[h - 1 - j] ?? 0);
      this.rect(x + cut, y + j, w - 2 * cut, 1, color);
    }
    return this;
  }

  /** Отрезки по строкам: { 3: [[10, 21]], 4: [[8, 23]] }, x включительно. */
  spans(rows, color) {
    for (const [y, list] of Object.entries(rows)) {
      for (const [x0, x1] of list) this.rect(x0, Number(y), x1 - x0 + 1, 1, color);
    }
    return this;
  }

  /** Отдельные пиксели: [[x, y], …]. */
  dots(points, color) {
    for (const [x, y] of points) this.set(x, y, color);
    return this;
  }

  /** Залитый эллипс по центрам пикселей. */
  ellipse(cx, cy, rx, ry, color) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.set(x, y, color);
      }
    }
    return this;
  }

  /** Залитый многоугольник (scanline по центрам пикселей). */
  poly(points, color) {
    const ys = points.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y < Math.ceil(Math.max(...ys)); y++) {
      const cy = y + 0.5;
      const xs = [];
      points.forEach(([ax, ay], i) => {
        const [bx, by] = points[(i + 1) % points.length];
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) {
          xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
        }
      });
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.ceil(xs[k] - 0.5);
        const xb = Math.floor(xs[k + 1] - 0.5);
        if (xb >= xa) this.rect(xa, y, xb - xa + 1, 1, color);
      }
    }
    return this;
  }

  /** Линия Брезенхэма квадратной кистью size×size. */
  line(x0, y0, x1, y1, size, color) {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    const half = Math.floor(size / 2);
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.rect(x - half, y - half, size, size, color);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
    return this;
  }

  /** Контур: каждый пустой пиксель рядом (по 4 сторонам) с непустым красится в color. */
  outline(color) {
    const add = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y) !== null) continue;
        const near =
          this.get(x - 1, y) !== null ||
          this.get(x + 1, y) !== null ||
          this.get(x, y - 1) !== null ||
          this.get(x, y + 1) !== null;
        if (near) add.push([x, y]);
      }
    }
    return this.dots(add, color);
  }

  /** Наложить непустые пиксели src со сдвигом. */
  blit(src, dx, dy) {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const color = src.get(x, y);
        if (color !== null) this.set(x + dx, y + dy, color);
      }
    }
    return this;
  }

  /** SVG: горизонтальные отрезки строки, одинаковые отрезки соседних строк сливаются в один rect. */
  svg() {
    const rects = [];
    let open = new Map();
    for (let y = 0; y < this.h; y++) {
      const next = new Map();
      let x = 0;
      while (x < this.w) {
        const color = this.get(x, y);
        if (color === null) {
          x++;
          continue;
        }
        let end = x;
        while (end + 1 < this.w && this.get(end + 1, y) === color) end++;
        const key = `${x}:${end}:${color}`;
        const prev = open.get(key);
        if (prev) {
          prev.h++;
          next.set(key, prev);
        } else {
          const r = { x, y, w: end - x + 1, h: 1, color };
          rects.push(r);
          next.set(key, r);
        }
        x = end + 1;
      }
      open = next;
    }
    const byColor = new Map();
    for (const r of rects) {
      if (!byColor.has(r.color)) byColor.set(r.color, []);
      byColor.get(r.color).push(r);
    }
    const groups = [...byColor].map(
      ([color, list]) =>
        `<g fill="${color}">${list.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`).join('')}</g>`,
    );
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" shape-rendering="crispEdges">`,
      ...groups,
      '</svg>',
      '',
    ].join('\n');
  }
}

/** Симметричная пара отрезков относительно центра кадра 32 px. */
const sym = (x0, x1, w = 32) => [
  [x0, x1],
  [w - 1 - x1, w - 1 - x0],
];

// ── люди: кадр 32×48, 2 кадра (второй — вдох: верх тела ниже на 1 px) ─────

const PW = 32;
const PH = 48;

/** Причёски и головные уборы. Голова: x 8..23, y 5..18. */
const hairStyles = {
  // короткая, взъерошенная, чёлка набок
  short(p, h) {
    p.spans(
      {
        2: [
          [12, 12],
          [16, 16],
          [20, 20],
        ],
        3: [[10, 21]],
        4: [[8, 23]],
      },
      h.color,
    );
    p.spans({ 5: [[7, 24]], 6: [[7, 24]], 7: [[7, 24]], 8: [[7, 24]] }, h.color);
    p.spans(
      {
        9: [
          [7, 9],
          [14, 24],
        ],
        10: [
          [7, 8],
          [17, 24],
        ],
        11: sym(7, 8),
      },
      h.color,
    );
  },
  // приглаженные, пробор
  neat(p, h) {
    p.spans({ 3: [[10, 21]], 4: [[8, 23]], 5: [[7, 24]], 6: [[7, 24]], 7: [[7, 24]] }, h.color);
    p.spans(
      {
        8: [[7, 24]],
        9: [
          [7, 10],
          [13, 24],
        ],
        10: sym(7, 8),
        11: sym(7, 8),
      },
      h.color,
    );
    if (h.shade) p.spans({ 4: [[11, 11]], 5: [[11, 11]], 6: [[11, 11]], 7: [[11, 11]] }, h.shade);
  },
  // каре до подбородка, ровная чёлка
  bob(p, h) {
    p.spans({ 3: [[10, 21]], 4: [[8, 23]], 5: [[7, 24]], 6: [[7, 24]], 7: [[7, 24]] }, h.color);
    p.spans({ 8: [[7, 24]], 9: [[7, 24]] }, h.color);
    for (let y = 10; y <= 17; y++) p.spans({ [y]: sym(7, 9) }, h.color);
    if (h.shade) p.spans({ 9: [[10, 21]] }, h.shade);
  },
  // пышные кудри: объём сзади рисует hairBack.curly, здесь только чёлка
  curly(p, h) {
    p.spans({ 5: [[9, 22]], 6: [[8, 23]], 7: [[8, 23]] }, h.color);
    p.dots(
      [
        [9, 8],
        [10, 8],
        [12, 8],
        [13, 8],
        [15, 8],
        [16, 8],
        [18, 8],
        [19, 8],
        [21, 8],
        [22, 8],
      ],
      h.color,
    );
    if (h.shade)
      p.dots(
        [
          [11, 6],
          [15, 5],
          [20, 6],
          [13, 7],
          [18, 7],
        ],
        h.shade,
      );
  },
  // пучок на макушке
  bun(p, h) {
    p.spans({ 1: [[14, 17]], 2: [[13, 18]], 3: [[14, 17]] }, h.color);
    p.spans({ 4: [[9, 22]], 5: [[8, 23]], 6: [[8, 23]], 7: [[8, 23]], 8: [[8, 23]] }, h.color);
    p.spans(
      {
        9: [
          [8, 11],
          [16, 23],
        ],
        10: sym(8, 9),
        11: sym(8, 8),
      },
      h.color,
    );
    if (h.shade) p.spans({ 3: [[14, 17]] }, h.shade);
  },
  // шапка-бини с помпоном, волосы видны по бокам
  beanie(p, h) {
    p.spans(
      {
        11: [
          [7, 12],
          [22, 24],
        ],
        12: sym(7, 9),
        13: sym(7, 8),
      },
      h.color,
    );
    p.rect(14, 1, 4, 2, h.pom);
    p.round(9, 3, 14, 6, h.hat, [3, 1]);
    p.rect(7, 8, 18, 3, h.band);
    p.dots(
      [
        [9, 9],
        [12, 9],
        [15, 9],
        [18, 9],
        [21, 9],
      ],
      h.hat,
    );
  },
  // кепка с козырьком
  cap(p, h) {
    p.spans({ 10: sym(7, 8), 11: sym(7, 8) }, h.color);
    p.round(8, 2, 16, 7, h.hat, [4, 2, 1], [0]);
    p.rect(6, 8, 20, 2, h.visor);
    p.rect(15, 4, 2, 2, h.visor);
  },
};

/** Волосы за головой: рисуются до лица, голова их перекрывает. */
const hairBack = {
  curly(p, h) {
    p.ellipse(16, 9, 10.5, 8.5, h.color);
    if (h.shade)
      p.dots(
        [
          [9, 3],
          [13, 2],
          [18, 2],
          [22, 4],
          [7, 7],
          [24, 7],
          [6, 11],
          [25, 11],
          [6, 14],
          [25, 14],
        ],
        h.shade,
      );
  },
};

/** Одежда: торс x 12..19 y 20..32, рукава x 9..10 и 21..22 y 21..29, кисти y 30..31. */
const outfits = {
  hoodie(p, o) {
    p.rect(12, 20, 8, 1, o.shade);
    p.dots(
      [
        [14, 21],
        [14, 22],
        [17, 21],
        [17, 22],
      ],
      K.white,
    );
    p.rect(13, 27, 6, 3, o.shade);
    p.rect(9, 29, 2, 1, o.shade).rect(21, 29, 2, 1, o.shade);
  },
  sweater(p, o) {
    p.rect(14, 20, 4, 1, o.shade);
    p.rect(12, 25, 8, 2, o.stripe).rect(9, 25, 2, 2, o.stripe).rect(21, 25, 2, 2, o.stripe);
    p.rect(9, 29, 2, 1, o.shade).rect(21, 29, 2, 1, o.shade);
  },
  tshirt(p, o) {
    p.rect(9, 25, 2, 5, o.skin).rect(21, 25, 2, 5, o.skin);
    p.rect(14, 20, 4, 1, o.shade);
  },
  shirt(p, o) {
    p.dots(
      [
        [13, 20],
        [14, 20],
        [14, 21],
        [17, 20],
        [18, 20],
        [17, 21],
      ],
      o.collar,
    );
    p.dots(
      [
        [15, 24],
        [15, 27],
        [15, 30],
      ],
      o.shade,
    );
  },
  jacket(p, o) {
    p.rect(14, 20, 4, 13, o.shirt);
    p.dots(
      [
        [13, 21],
        [13, 22],
        [18, 21],
        [18, 22],
      ],
      o.shade,
    );
  },
  blazer(p, o) {
    p.rect(14, 20, 4, 13, o.shirt);
    p.rect(15, 21, 2, 8, o.tie);
    p.dots(
      [
        [14, 20],
        [17, 20],
      ],
      o.shirt,
    );
    p.dots(
      [
        [13, 21],
        [13, 22],
        [18, 21],
        [18, 22],
      ],
      o.shade,
    );
  },
  vest(p, o) {
    p.spans({ 20: [[14, 17]], 21: [[15, 16]] }, o.shirt);
    if (o.stripe) p.rect(12, 27, 8, 1, o.stripe);
  },
  cardigan(p, o) {
    p.rect(15, 20, 1, 13, o.shade);
    p.dots(
      [
        [16, 23],
        [16, 26],
        [16, 29],
      ],
      o.buttons,
    );
  },
  apron(p, o) {
    p.rect(13, 21, 6, 3, o.apron);
    p.rect(12, 24, 8, 12, o.apron);
    p.rect(14, 29, 4, 2, o.shade);
    p.dots(
      [
        [12, 20],
        [19, 20],
      ],
      o.apron,
    );
  },
};

/** Аксессуары и предметы в руках. Рисуются до контура, поэтому тоже обводятся. */
const extras = {
  glasses(p) {
    p.rect(10, 11, 4, 3, K.inkSoft).rect(11, 12, 2, 1, K.white).set(12, 12, K.ink);
    p.rect(18, 11, 4, 3, K.inkSoft).rect(19, 12, 2, 1, K.white).set(19, 12, K.ink);
    p.rect(14, 12, 4, 1, K.inkSoft);
  },
  headset(p) {
    p.rect(9, 4, 14, 1, K.inkSoft);
    p.rect(7, 5, 1, 5, K.inkSoft);
    p.rect(6, 10, 3, 4, K.inkSoft);
    p.dots(
      [
        [9, 14],
        [10, 15],
        [11, 16],
        [12, 16],
      ],
      K.ink,
    ).set(13, 16, K.accentDark);
  },
  clipboard(p) {
    p.rect(20, 25, 6, 8, K.wood).rect(21, 27, 4, 5, K.white).rect(22, 25, 2, 2, K.inkSoft);
    p.rect(21, 28, 3, 1, K.paper2).rect(21, 30, 4, 1, K.paper2);
  },
  book(p, color) {
    p.rect(20, 26, 5, 6, color).rect(24, 27, 1, 4, K.white);
  },
  tablet(p) {
    p.rect(20, 25, 6, 8, K.inkSoft).rect(21, 26, 4, 6, K.sky);
  },
  briefcase(p) {
    p.rect(5, 32, 7, 6, K.woodDark).rect(7, 31, 3, 1, K.ink).set(8, 34, K.star);
  },
  lanyard(p, color) {
    p.dots(
      [
        [13, 20],
        [13, 21],
        [14, 22],
        [14, 23],
        [18, 20],
        [18, 21],
        [17, 22],
        [17, 23],
      ],
      color,
    );
    p.rect(15, 24, 2, 3, K.white).rect(15, 24, 2, 1, color);
  },
  straps(p, color) {
    p.rect(13, 20, 1, 9, color).rect(18, 20, 1, 9, color);
  },
};

function personUpper(o) {
  const p = new Pix(PW, PH);
  // руки, торс, шея
  const sleeves = o.sleeves ?? o.top;
  p.rect(9, 21, 2, 9, sleeves).rect(21, 21, 2, 9, sleeves);
  p.rect(9, 30, 2, 2, o.skin).rect(21, 30, 2, 2, o.skin);
  p.round(12, 20, 8, 13, o.top, [1], [0]);
  outfits[o.outfit](p, o);
  p.rect(14, 19, 4, 1, o.skin);
  // голова и лицо
  hairBack[o.hair.style]?.(p, o.hair);
  p.round(8, 5, 16, 14, o.skin, [3, 1, 1], [2, 1]);
  p.rect(12, 12, 1, 2, K.ink).rect(19, 12, 1, 2, K.ink);
  p.rect(15, 16, 2, 1, K.inkSoft);
  hairStyles[o.hair.style](p, o.hair);
  for (const [name, arg] of o.extras ?? []) extras[name](p, arg);
  return p;
}

function personLower(o) {
  const p = new Pix(PW, PH);
  p.rect(12, 33, 8, 11, o.pants);
  p.rect(15, 37, 2, 7, null);
  p.rect(11, 44, 4, 3, o.shoes).rect(17, 44, 4, 3, o.shoes);
  return p;
}

/** Лист 64×48: кадр 0 — обычный, кадр 1 — вдох (голова и торс на 1 px ниже, ноги на месте). */
function person(o) {
  const sheet = new Pix(PW * 2, PH);
  const upper = personUpper(o);
  for (let f = 0; f < 2; f++) {
    const frame = new Pix(PW, PH);
    frame.blit(personLower(o), 0, 0);
    frame.blit(upper, 0, f);
    frame.outline(K.ink);
    sheet.blit(frame, f * PW, 0);
  }
  return sheet;
}

// ── герой ×4: нейтральные варианты, разные тон кожи, причёска, одежда ──────

const heroes = {
  'hero-1': {
    skin: K.skin2,
    hair: { style: 'short', color: K.ink },
    outfit: 'hoodie',
    top: K.accent,
    shade: K.accentDark,
    pants: K.inkSoft,
    shoes: K.woodDark,
  },
  'hero-2': {
    skin: K.skin1,
    hair: { style: 'bob', color: K.woodDark, shade: K.wood },
    outfit: 'sweater',
    top: K.skyDeep,
    shade: K.inkSoft,
    stripe: K.white,
    pants: K.woodDark,
    shoes: K.ink,
  },
  'hero-3': {
    skin: K.skin3,
    hair: { style: 'curly', color: K.ink, shade: K.inkSoft },
    outfit: 'jacket',
    top: K.grass,
    shade: K.grassDark,
    shirt: K.white,
    pants: K.skyDeep,
    shoes: K.inkSoft,
  },
  'hero-4': {
    skin: K.skin1,
    hair: { style: 'beanie', color: K.sand, hat: K.warn, band: K.accentDark, pom: K.white },
    outfit: 'tshirt',
    top: K.star,
    shade: K.accentLight,
    pants: K.woodDark,
    shoes: K.ink,
  },
};

// ── NPC ──────────────────────────────────────────────────────────────────

const npcs = {
  secretary: {
    skin: K.skin1,
    hair: { style: 'bun', color: K.woodDark, shade: K.accentDark },
    outfit: 'shirt',
    top: K.sky,
    collar: K.white,
    shade: K.skyDeep,
    pants: K.inkSoft,
    shoes: K.ink,
    extras: [['headset']],
  },
  hr: {
    skin: K.skin2,
    hair: { style: 'neat', color: K.ink, shade: K.inkSoft },
    outfit: 'blazer',
    top: K.inkSoft,
    shade: K.ink,
    shirt: K.white,
    tie: K.warn,
    pants: K.inkSoft,
    shoes: K.ink,
    extras: [['clipboard']],
  },
  specialist: {
    skin: K.skin3,
    hair: { style: 'short', color: K.accentDark },
    outfit: 'jacket',
    top: K.grassDark,
    shade: K.ink,
    shirt: K.white,
    pants: K.woodDark,
    shoes: K.ink,
    extras: [['lanyard', K.star], ['tablet']],
  },
  classmate: {
    skin: K.skin2,
    hair: { style: 'curly', color: K.woodDark, shade: K.wood },
    outfit: 'hoodie',
    top: K.leaf,
    shade: K.grass,
    pants: K.skyDeep,
    shoes: K.inkSoft,
    extras: [['straps', K.woodDark]],
  },
  teacher: {
    skin: K.skin1,
    hair: { style: 'neat', color: K.mute, shade: K.shadow },
    outfit: 'vest',
    top: K.wood,
    sleeves: K.white,
    shirt: K.white,
    pants: K.woodDark,
    shoes: K.ink,
    extras: [['glasses'], ['book', K.skyDeep]],
  },
  relative: {
    skin: K.skin3,
    hair: { style: 'curly', color: K.white, shade: K.paper2 },
    outfit: 'cardigan',
    top: K.warn,
    shade: K.accentDark,
    buttons: K.white,
    pants: K.shadow,
    shoes: K.woodDark,
  },
  supervisor: {
    skin: K.skin2,
    hair: { style: 'cap', color: K.ink, hat: K.skyDeep, visor: K.inkSoft },
    outfit: 'vest',
    top: K.accentLight,
    sleeves: K.skyDeep,
    shirt: K.skyDeep,
    stripe: K.white,
    pants: K.inkSoft,
    shoes: K.woodDark,
  },
  student: {
    skin: K.skin1,
    hair: { style: 'bob', color: K.sand, shade: K.wood },
    outfit: 'tshirt',
    top: K.sky,
    shade: K.skyDeep,
    pants: K.skyDeep,
    shoes: K.inkSoft,
    extras: [['straps', K.woodDark]],
  },
  experienced: {
    skin: K.skin3,
    hair: { style: 'neat', color: K.mute, shade: K.ink },
    outfit: 'blazer',
    top: K.shadow,
    shade: K.inkSoft,
    shirt: K.white,
    tie: K.accent,
    pants: K.inkSoft,
    shoes: K.ink,
    extras: [['briefcase']],
  },
  'career-changer': {
    skin: K.skin2,
    hair: { style: 'curly', color: K.accentDark, shade: K.woodDark },
    outfit: 'apron',
    top: K.grass,
    apron: K.paper2,
    shade: K.sand,
    pants: K.woodDark,
    shoes: K.ink,
    extras: [['book', K.skyDeep]],
  },
};

// ── робот-советник 32×32, 3 эмоции; цвета --c-ai* ──────────────────────

function robot(mood) {
  const p = new Pix(32, 32);
  const light = { normal: K.aiLight, hint: K.star, approve: K.leaf }[mood];
  // антенна и лампочка
  p.rect(15, 4, 2, 4, K.ai);
  p.rect(14, 2, 4, 2, light);
  if (mood === 'hint') {
    p.dots(
      [
        [10, 2],
        [9, 3],
        [10, 3],
        [11, 3],
        [10, 4],
        [21, 3],
        [20, 4],
        [21, 4],
        [22, 4],
        [21, 5],
      ],
      K.star,
    );
  }
  // «уши»-болты, голова, экран
  p.rect(4, 13, 3, 5, K.aiDark).rect(25, 13, 3, 5, K.aiDark);
  p.round(7, 8, 18, 15, K.ai, [3, 1, 1]);
  p.round(9, 10, 14, 11, K.aiDark);
  p.round(10, 11, 12, 9, K.aiLight);
  // шея, корпус, огонёк, опоры
  p.rect(14, 23, 4, 1, K.aiDark);
  p.round(10, 24, 12, 5, K.ai);
  p.rect(14, 25, 4, 2, light);
  p.rect(12, 29, 2, 1, K.aiDark).rect(18, 29, 2, 1, K.aiDark);
  // лицо по эмоции
  if (mood === 'normal') {
    p.rect(12, 13, 2, 3, K.ink).rect(18, 13, 2, 3, K.ink);
    p.rect(14, 18, 4, 1, K.aiDark);
  } else if (mood === 'hint') {
    p.rect(13, 13, 2, 2, K.ink).rect(19, 13, 2, 2, K.ink);
    p.rect(18, 11, 4, 1, K.aiDark);
    p.rect(15, 17, 2, 2, K.aiDark);
  } else {
    p.dots(
      [
        [11, 15],
        [12, 14],
        [13, 14],
        [14, 15],
        [17, 15],
        [18, 14],
        [19, 14],
        [20, 15],
      ],
      K.ink,
    );
    p.dots(
      [
        [13, 17],
        [14, 18],
        [15, 18],
        [16, 18],
        [17, 18],
        [18, 17],
      ],
      K.aiDark,
    );
    p.dots(
      [
        [11, 17],
        [20, 17],
      ],
      K.accentLight,
    );
  }
  p.outline(K.aiDark);
  return p;
}

// ── фоны 320×96 ──────────────────────────────────────────────────────────

const BW = 320;
const BH = 96;

/** Комната: стена, панель, плинтус, пол с досками. Пол с y 66, персонажи стоят на y≈92. */
function interior(p, { wall, wainscot, trim, floor, boards }) {
  p.rect(0, 0, BW, 66, wall);
  if (wainscot) p.rect(0, 46, BW, 18, wainscot).rect(0, 45, BW, 1, trim);
  p.rect(0, 64, BW, 2, K.woodDark);
  p.rect(0, 66, BW, 30, floor);
  if (boards) {
    p.rect(0, 73, BW, 1, boards).rect(0, 82, BW, 1, boards);
    for (let x = 30; x < BW; x += 64) p.rect(x, 66, 1, 7, boards);
    for (let x = 62; x < BW; x += 64) p.rect(x, 74, 1, 8, boards);
    for (let x = 14; x < BW; x += 64) p.rect(x, 83, 1, 13, boards);
  }
}

function tiles(p, y0, y1, tw, th, a, b) {
  for (let y = y0, j = 0; y < y1; y += th, j++) {
    for (let x = 0, i = 0; x < BW; x += tw, i++)
      p.rect(x, y, tw, Math.min(th, y1 - y), (i + j) % 2 ? b : a);
  }
}

function windowFrame(p, x, y, w, h, glass, frame = K.wood) {
  p.rect(x, y, w, h, frame);
  p.rect(x + 2, y + 2, w - 4, h - 4, glass);
  return () => {
    p.rect(x + Math.floor(w / 2) - 1, y, 2, h, frame);
    p.rect(x, y + Math.floor(h / 2) - 1, w, 2, frame);
    p.rect(x - 2, y + h, w + 4, 2, K.paper2);
  };
}

function lamp(p, x, shade) {
  p.rect(x, 0, 1, 12, K.ink);
  p.poly(
    [
      [x - 6, 18],
      [x + 7, 18],
      [x + 4, 12],
      [x - 3, 12],
    ],
    shade,
  );
  p.rect(x - 1, 18, 3, 2, K.star);
}

const backgrounds = {
  // старт: комната героя, день
  room() {
    const p = new Pix(BW, BH);
    interior(p, {
      wall: K.wall,
      wainscot: K.sand,
      trim: K.wood,
      floor: K.floor,
      boards: K.woodDark,
    });
    p.rect(122, 7, 76, 2, K.woodDark);
    const bars = windowFrame(p, 136, 10, 48, 32, K.sky);
    p.round(142, 15, 14, 5, K.white, [2, 1]).round(164, 30, 12, 4, K.white, [1]);
    bars();
    p.rect(126, 8, 9, 38, K.accentLight).rect(185, 8, 9, 38, K.accentLight);
    p.rect(56, 14, 28, 22, K.woodDark).rect(58, 16, 24, 18, K.leaf);
    p.poly(
      [
        [58, 34],
        [68, 22],
        [75, 29],
        [81, 24],
        [82, 34],
      ],
      K.grass,
    ).rect(76, 18, 3, 3, K.star);
    p.rect(24, 56, 12, 10, K.accentDark)
      .ellipse(30, 50, 9, 8, K.grass)
      .dots(
        [
          [27, 47],
          [32, 52],
          [29, 44],
        ],
        K.grassDark,
      );
    p.rect(292, 34, 6, 40, K.wood);
    p.rect(216, 58, 78, 10, K.woodDark)
      .rect(218, 68, 3, 6, K.woodDark)
      .rect(289, 68, 3, 6, K.woodDark);
    p.rect(216, 50, 76, 8, K.white).rect(216, 50, 52, 9, K.skyDeep).rect(264, 50, 4, 9, K.sky);
    p.round(272, 44, 18, 7, K.paper);
    p.round(96, 80, 128, 10, K.accentLight, [2, 1]).rect(100, 84, 120, 2, K.accent);
    return p;
  },

  // «Познай себя»: та же комната вечером, дневник на столе под лампой
  'room-diary'() {
    const p = new Pix(BW, BH);
    interior(p, {
      wall: K.sand,
      wainscot: K.wood,
      trim: K.woodDark,
      floor: K.floor,
      boards: K.woodDark,
    });
    const bars = windowFrame(p, 40, 10, 40, 32, K.skyDeep);
    p.ellipse(52, 20, 4, 4, K.paper).dots(
      [
        [66, 15],
        [70, 30],
        [60, 34],
        [47, 31],
      ],
      K.star,
    );
    bars();
    p.poly(
      [
        [188, 39],
        [202, 39],
        [214, 52],
        [176, 52],
      ],
      K.accentLight,
    );
    p.rect(104, 52, 112, 4, K.wood).rect(108, 56, 104, 6, K.woodDark);
    p.rect(110, 62, 4, 26, K.woodDark).rect(206, 62, 4, 26, K.woodDark);
    p.rect(170, 56, 36, 10, K.wood).rect(187, 60, 2, 2, K.star);
    p.rect(138, 50, 36, 2, K.accent);
    p.rect(140, 47, 15, 4, K.white).rect(157, 47, 15, 4, K.white).rect(155, 46, 2, 6, K.accentDark);
    p.rect(142, 48, 11, 1, K.paper2).rect(159, 48, 9, 1, K.paper2).rect(162, 52, 1, 4, K.warn);
    p.rect(176, 50, 8, 1, K.skyDeep);
    p.rect(190, 49, 10, 3, K.inkSoft).rect(194, 38, 2, 11, K.inkSoft);
    p.poly(
      [
        [186, 38],
        [204, 38],
        [200, 31],
        [190, 31],
      ],
      K.star,
    );
    p.rect(232, 30, 64, 3, K.woodDark);
    p.rect(236, 16, 5, 14, K.skyDeep).rect(241, 19, 4, 11, K.warn).rect(245, 14, 6, 16, K.grass);
    p.rect(251, 18, 4, 12, K.star).rect(255, 16, 5, 14, K.accent).rect(262, 25, 14, 5, K.paper2);
    p.rect(282, 24, 8, 6, K.accentDark).ellipse(286, 20, 5, 5, K.leaf);
    return p;
  },

  // выбор профессии: доска объявлений, три карточки
  board() {
    const p = new Pix(BW, BH);
    p.rect(0, 0, BW, 64, K.paper2).rect(0, 64, BW, 2, K.woodDark);
    tiles(p, 66, 96, 20, 10, K.sand, K.paper);
    p.rect(60, 6, 200, 50, K.woodDark).rect(63, 9, 194, 44, K.wood);
    [K.skyDeep, K.grass, K.accent].forEach((color, i) => {
      const x = 80 + i * 58;
      p.rect(x, 14, 44, 34, K.white).rect(x, 14, 44, 8, color);
      for (let k = 0; k < 4; k++) p.rect(x + 5, 26 + k * 5, k % 2 ? 24 : 34, 2, K.paper2);
      p.rect(x + 21, 12, 2, 3, K.warn);
    });
    p.rect(66, 12, 10, 8, K.star).rect(68, 40, 9, 10, K.sky).rect(244, 30, 10, 12, K.leaf);
    p.rect(20, 30, 4, 34, K.woodDark).rect(296, 30, 4, 34, K.woodDark);
    return p;
  },

  // ур.1: стол с телефоном и ноутбуком
  'desk-phone'() {
    const p = new Pix(BW, BH);
    interior(p, { wall: K.paper2, floor: K.mute });
    p.rect(60, 14, 22, 26, K.white).rect(60, 14, 22, 6, K.warn);
    for (let y = 23; y < 38; y += 4) for (let x = 63; x < 80; x += 4) p.rect(x, y, 2, 2, K.paper2);
    p.ellipse(250, 22, 10, 10, K.inkSoft).ellipse(250, 22, 9, 9, K.white);
    p.rect(249, 15, 2, 8, K.ink).rect(249, 21, 6, 2, K.ink);
    p.rect(88, 54, 168, 4, K.wood).rect(92, 58, 160, 16, K.woodDark);
    p.rect(94, 74, 4, 14, K.woodDark).rect(246, 74, 4, 14, K.woodDark);
    p.rect(210, 60, 36, 12, K.wood).rect(226, 65, 4, 2, K.star);
    p.rect(116, 30, 36, 21, K.inkSoft).rect(118, 32, 32, 17, K.sky);
    p.rect(120, 34, 28, 3, K.white).rect(120, 39, 18, 2, K.skyDeep).rect(120, 43, 22, 2, K.white);
    p.rect(112, 51, 44, 3, K.shadow);
    p.round(176, 46, 22, 8, K.warn, [2, 1], [0]);
    p.round(174, 42, 26, 4, K.accentDark);
    for (let x = 181; x < 194; x += 4) p.rect(x, 49, 2, 1, K.white).rect(x, 51, 2, 1, K.white);
    p.dots(
      [
        [198, 51],
        [200, 52],
        [202, 53],
        [204, 53],
      ],
      K.inkSoft,
    );
    p.rect(226, 47, 7, 7, K.white).rect(233, 49, 2, 3, K.white).rect(227, 47, 5, 1, K.accentDark);
    return p;
  },

  // ур.2: карта знакомых — дорожки между полянками-узлами
  'contacts-map'() {
    const p = new Pix(BW, BH);
    p.rect(0, 0, BW, BH, K.leaf);
    for (const [x, y] of [
      [20, 40],
      [100, 14],
      [150, 88],
      [210, 30],
      [290, 60],
      [60, 90],
      [250, 8],
    ]) {
      p.ellipse(x, y, 12, 6, K.grass);
    }
    p.ellipse(150, 20, 16, 9, K.sky).rect(144, 16, 6, 1, K.white);
    const paths = [
      [
        [0, 70],
        [60, 60],
        [120, 72],
        [180, 50],
        [240, 62],
        [320, 40],
      ],
      [
        [120, 72],
        [140, 96],
      ],
      [
        [180, 50],
        [172, 0],
      ],
      [
        [240, 62],
        [270, 96],
      ],
      [
        [60, 60],
        [40, 20],
      ],
    ];
    for (const path of paths) {
      for (let i = 0; i + 1 < path.length; i++) p.line(...path[i], ...path[i + 1], 4, K.sand);
    }
    for (const [x, y] of [
      [60, 60],
      [120, 72],
      [180, 50],
      [240, 62],
      [40, 20],
    ]) {
      p.ellipse(x, y, 8, 6, K.paper2).ellipse(x, y, 4, 3, K.sand);
    }
    for (const [x, y, roof] of [
      [24, 76, K.warn],
      [92, 30, K.accent],
      [214, 74, K.skyDeep],
      [286, 18, K.warn],
      [300, 80, K.accent],
    ]) {
      p.rect(x, y, 14, 10, K.white)
        .poly(
          [
            [x - 2, y],
            [x + 7, y - 7],
            [x + 16, y],
          ],
          roof,
        )
        .rect(x + 5, y + 4, 4, 6, K.wood);
    }
    for (const [x, y] of [
      [80, 50],
      [200, 12],
      [262, 40],
      [12, 12],
      [160, 66],
      [306, 50],
    ]) {
      p.ellipse(x, y, 5, 5, K.grassDark)
        .ellipse(x - 1, y - 1, 3, 3, K.grass)
        .rect(x - 1, y + 4, 2, 3, K.woodDark);
    }
    return p;
  },

  // ур.2: кофейня
  cafe() {
    const p = new Pix(BW, BH);
    interior(p, { wall: K.sand, wainscot: K.wood, trim: K.woodDark, floor: K.paper2 });
    tiles(p, 66, 96, 16, 8, K.paper2, K.wood);
    const bars = windowFrame(p, 20, 8, 100, 36, K.sky, K.woodDark);
    p.ellipse(44, 37, 12, 4, K.leaf)
      .ellipse(96, 37, 10, 4, K.leaf)
      .round(60, 14, 20, 5, K.white, [2, 1]);
    bars();
    p.rect(44, 8, 2, 36, K.woodDark).rect(94, 8, 2, 36, K.woodDark);
    for (let i = 0; i < 6; i++) p.rect(18 + i * 18, 4, 18, 5, i % 2 ? K.white : K.warn);
    p.rect(212, 4, 64, 18, K.wood).rect(214, 6, 60, 14, K.ink);
    p.rect(218, 9, 30, 1, K.paper2).rect(218, 12, 40, 1, K.paper2).rect(218, 15, 24, 1, K.paper2);
    p.rect(212, 44, 108, 22, K.woodDark).rect(208, 41, 112, 3, K.wood);
    p.rect(216, 50, 104, 2, K.wood);
    p.rect(236, 22, 22, 19, K.inkSoft).rect(244, 33, 6, 3, K.ink).rect(244, 37, 6, 4, K.white);
    p.round(274, 29, 22, 12, K.sky, [3, 1], [0])
      .rect(279, 36, 5, 5, K.star)
      .rect(286, 37, 5, 4, K.accentLight);
    lamp(p, 140, K.accent);
    lamp(p, 180, K.accent);
    p.rect(132, 58, 40, 3, K.woodDark)
      .rect(150, 61, 4, 20, K.woodDark)
      .rect(144, 81, 16, 2, K.woodDark);
    p.rect(140, 55, 5, 3, K.white).rect(160, 55, 5, 3, K.white);
    return p;
  },

  // ур.3: экран ноутбука — сайт вакансий, газета, канал
  'laptop-screen'() {
    const p = new Pix(BW, BH);
    p.rect(0, 0, BW, BH, K.inkSoft);
    p.round(12, 2, 296, 80, K.ink, [2, 1]);
    p.rect(18, 6, 284, 72, K.white);
    p.rect(18, 6, 284, 8, K.paper2);
    p.rect(22, 9, 2, 2, K.warn).rect(26, 9, 2, 2, K.star).rect(30, 9, 2, 2, K.grass);
    p.rect(40, 8, 140, 4, K.white);
    p.rect(24, 18, 96, 6, K.skyDeep);
    for (const y of [28, 44, 60]) {
      p.rect(24, y, 96, 13, K.paper).rect(28, y + 3, 40, 2, K.inkSoft);
      p.rect(28, y + 7, 70, 1, K.mute)
        .rect(28, y + 9, 56, 1, K.mute)
        .rect(104, y + 3, 12, 6, K.leaf);
    }
    p.rect(128, 18, 80, 58, K.paper2).rect(132, 21, 72, 5, K.ink);
    for (let y = 30; y < 74; y += 3) p.rect(132, y, 34, 1, K.mute).rect(170, y, 34, 1, K.mute);
    p.rect(170, 30, 34, 14, K.sand);
    p.rect(216, 18, 80, 58, K.sky);
    for (const [y, w, h] of [
      [22, 56, 12],
      [38, 64, 14],
      [56, 48, 12],
    ]) {
      p.ellipse(225, y + 4, 4, 4, K.skyDeep);
      p.round(232, y, w, h, K.white)
        .rect(236, y + 3, w - 10, 1, K.paper2)
        .rect(236, y + 6, w - 20, 1, K.paper2);
    }
    p.rect(4, 82, 312, 4, K.shadow).rect(140, 82, 40, 2, K.mute);
    p.rect(0, 86, BW, 10, K.wood).rect(0, 86, BW, 1, K.woodDark);
    return p;
  },

  // ур.3: зал ярмарки вакансий, три стенда
  'job-fair'() {
    const p = new Pix(BW, BH);
    p.rect(0, 0, BW, 56, K.paper2);
    for (let x = 16; x < BW; x += 64) p.rect(x, 3, 40, 8, K.sky).rect(x + 19, 3, 2, 8, K.white);
    p.rect(0, 54, BW, 2, K.woodDark);
    tiles(p, 56, 96, 32, 10, K.sand, K.paper);
    [
      [12, K.skyDeep, K.inkSoft],
      [116, K.grass, K.grassDark],
      [220, K.accent, K.accentDark],
    ].forEach(([x, color, dark]) => {
      p.rect(x, 18, 88, 40, color);
      p.rect(x - 2, 12, 92, 8, dark);
      p.round(x + 34, 26, 20, 14, K.white).ellipse(x + 44, 33, 4, 4, dark);
      p.rect(x + 8, 58, 72, 14, K.white)
        .rect(x + 8, 62, 72, 3, color)
        .rect(x + 6, 56, 76, 2, K.paper2);
      p.rect(x + 14, 53, 6, 3, K.star).rect(x + 66, 53, 6, 3, K.leaf);
    });
    return p;
  },

  // ур.4: стол с карточками-блоками резюме
  'cards-table'() {
    const p = new Pix(BW, BH);
    interior(p, { wall: K.paper, floor: K.floor, boards: K.woodDark });
    p.rect(40, 12, 50, 28, K.wood)
      .rect(44, 16, 14, 18, K.white)
      .rect(62, 15, 12, 10, K.star)
      .rect(76, 18, 10, 16, K.sky);
    const bars = windowFrame(p, 232, 10, 48, 30, K.sky);
    p.round(240, 15, 14, 4, K.white, [1]);
    bars();
    lamp(p, 160, K.skyDeep);
    p.poly(
      [
        [40, 50],
        [280, 50],
        [304, 74],
        [16, 74],
      ],
      K.wood,
    );
    p.rect(16, 74, 289, 5, K.woodDark)
      .rect(24, 79, 6, 17, K.woodDark)
      .rect(290, 79, 6, 17, K.woodDark);
    [
      [60, 54, K.white, K.skyDeep],
      [96, 58, K.paper2, K.grass],
      [134, 53, K.white, K.accent],
      [170, 57, K.white, K.star],
      [210, 54, K.paper2, K.warn],
      [246, 59, K.white, K.skyDeep],
    ].forEach(([x, y, card, strip]) => {
      p.rect(x, y, 22, 12, card).rect(x, y, 22, 3, strip);
      p.rect(x + 3, y + 5, 16, 1, K.mute).rect(x + 3, y + 8, 11, 1, K.mute);
    });
    p.rect(124, 66, 26, 7, K.white).rect(126, 64, 26, 7, K.white).rect(128, 66, 20, 1, K.paper2);
    return p;
  },

  // ур.5: лифт офисного здания
  elevator() {
    const p = new Pix(BW, BH);
    p.rect(0, 0, BW, 80, K.woodDark);
    for (let x = 8; x < BW; x += 64) p.rect(x, 14, 56, 62, K.wood);
    p.rect(0, 0, BW, 6, K.inkSoft).rect(40, 2, 80, 2, K.white).rect(200, 2, 80, 2, K.white);
    p.rect(138, 7, 44, 6, K.ink);
    p.dots(
      [
        [159, 8],
        [160, 8],
        [158, 9],
        [161, 9],
      ],
      K.star,
    ).rect(159, 9, 2, 3, K.star);
    p.rect(146, 9, 2, 2, K.star)
      .rect(150, 9, 2, 2, K.mute)
      .rect(168, 9, 2, 2, K.mute)
      .rect(172, 9, 2, 2, K.mute);
    p.rect(122, 16, 76, 38, K.star).rect(124, 18, 72, 34, K.sky);
    p.line(132, 48, 152, 22, 2, K.white).line(142, 48, 158, 27, 1, K.white);
    p.rect(0, 56, BW, 3, K.star).rect(0, 59, BW, 1, K.accentDark);
    p.rect(280, 24, 14, 30, K.inkSoft);
    for (let r = 0; r < 5; r++)
      p.rect(283, 27 + r * 5, 3, 3, r === 1 ? K.star : K.paper2).rect(
        288,
        27 + r * 5,
        3,
        3,
        K.paper2,
      );
    p.rect(0, 80, BW, 16, K.inkSoft).rect(0, 82, BW, 1, K.shadow);
    return p;
  },

  // ур.5: переговорная с панорамным окном
  'meeting-room'() {
    const p = new Pix(BW, BH);
    p.rect(0, 0, BW, 52, K.sky);
    p.round(30, 8, 30, 5, K.white, [2, 1]).round(200, 12, 24, 4, K.white, [1]);
    for (const [x, y, w] of [
      [0, 30, 30],
      [34, 20, 22],
      [60, 34, 26],
      [90, 26, 18],
      [112, 16, 24],
      [140, 32, 30],
      [174, 22, 20],
      [198, 30, 28],
      [230, 18, 22],
      [256, 28, 26],
      [286, 24, 34],
    ]) {
      p.rect(x, y, w, 52 - y, K.skyDeep);
      for (let wy = y + 3; wy < 48; wy += 5)
        for (let wx = x + 3; wx < x + w - 2; wx += 5) p.rect(wx, wy, 2, 2, K.sky);
    }
    p.rect(0, 0, BW, 3, K.white);
    for (const x of [0, 79, 159, 239, 317]) p.rect(x, 0, 3, 52, K.white);
    p.rect(0, 50, BW, 3, K.paper2).rect(0, 53, BW, 13, K.paper2).rect(0, 64, BW, 2, K.woodDark);
    p.rect(0, 66, BW, 30, K.mute);
    for (const x of [100, 140, 180, 220]) p.round(x - 7, 42, 14, 15, K.inkSoft, [2, 1], [0]);
    p.rect(72, 56, 176, 5, K.wood).rect(76, 61, 168, 6, K.woodDark);
    p.rect(84, 67, 4, 18, K.woodDark).rect(232, 67, 4, 18, K.woodDark);
    p.rect(110, 54, 12, 2, K.white)
      .rect(150, 54, 20, 2, K.shadow)
      .rect(196, 52, 3, 4, K.sky)
      .rect(206, 54, 12, 2, K.white);
    p.rect(290, 70, 14, 12, K.accentDark)
      .ellipse(297, 60, 10, 12, K.grass)
      .dots(
        [
          [293, 54],
          [300, 60],
          [295, 66],
        ],
        K.grassDark,
      );
    return p;
  },

  // план карьеры: дорога в гору, на вершине цель
  'mountain-road'() {
    const p = new Pix(BW, BH);
    p.rect(0, 0, BW, BH, K.sky);
    p.ellipse(44, 18, 9, 9, K.star);
    p.round(70, 12, 30, 7, K.white, [2, 1]).round(250, 24, 26, 6, K.white, [2, 1]);
    p.poly(
      [
        [0, 72],
        [30, 46],
        [64, 62],
        [100, 38],
        [140, 60],
        [160, 72],
      ],
      K.skyDeep,
    );
    p.poly(
      [
        [220, 72],
        [262, 46],
        [300, 60],
        [320, 52],
        [320, 72],
      ],
      K.skyDeep,
    );
    p.poly(
      [
        [70, 96],
        [200, 10],
        [330, 96],
      ],
      K.grass,
    );
    p.poly(
      [
        [200, 10],
        [330, 96],
        [262, 96],
      ],
      K.grassDark,
    );
    p.poly(
      [
        [200, 10],
        [186, 26],
        [194, 23],
        [200, 28],
        [207, 22],
        [214, 26],
      ],
      K.white,
    );
    p.poly(
      [
        [0, 80],
        [90, 86],
        [200, 90],
        [320, 84],
        [320, 96],
        [0, 96],
      ],
      K.leaf,
    );
    const road = [
      [40, 95, 5],
      [120, 84, 4],
      [230, 70, 4],
      [170, 56, 3],
      [215, 42, 3],
      [192, 30, 2],
      [202, 18, 2],
    ];
    for (let i = 0; i + 1 < road.length; i++) {
      const [x0, y0, s] = road[i];
      const [x1, y1] = road[i + 1];
      p.line(x0, y0, x1, y1, s, K.sand);
    }
    for (const [x, y, flag] of [
      [124, 78, K.star],
      [174, 50, K.accentLight],
      [196, 25, K.leaf],
    ]) {
      p.rect(x, y, 1, 5, K.woodDark).rect(x + 1, y, 3, 2, flag);
    }
    p.rect(200, 1, 1, 10, K.woodDark).rect(201, 1, 8, 5, K.accent);
    p.dots(
      [
        [30, 88],
        [31, 87],
        [120, 92],
        [121, 91],
        [280, 90],
        [281, 89],
        [250, 93],
      ],
      K.grassDark,
    );
    return p;
  },

  // финал: вершина над облаками
  summit() {
    const p = new Pix(BW, BH);
    p.rect(0, 0, BW, BH, K.sky);
    p.rect(0, 0, BW, 4, K.skyDeep).rect(0, 6, BW, 1, K.skyDeep);
    p.ellipse(220, 24, 12, 12, K.star);
    for (const [x, y, w, h] of [
      [218, 6, 4, 4],
      [218, 38, 4, 4],
      [200, 22, 4, 4],
      [236, 22, 4, 4],
    ])
      p.rect(x, y, w, h, K.accentLight);
    p.poly(
      [
        [20, 66],
        [50, 42],
        [80, 66],
      ],
      K.skyDeep,
    ).poly(
      [
        [44, 47],
        [50, 42],
        [56, 47],
        [50, 46],
      ],
      K.white,
    );
    p.poly(
      [
        [236, 64],
        [270, 38],
        [304, 64],
      ],
      K.skyDeep,
    ).poly(
      [
        [264, 43],
        [270, 38],
        [276, 43],
        [270, 42],
      ],
      K.white,
    );
    p.round(0, 58, 90, 12, K.white, [3, 1])
      .round(96, 62, 100, 10, K.white, [3, 1])
      .round(210, 56, 110, 12, K.white, [3, 1]);
    p.poly(
      [
        [0, 96],
        [0, 80],
        [40, 74],
        [120, 72],
        [200, 72],
        [280, 75],
        [320, 80],
        [320, 96],
      ],
      K.grass,
    );
    p.poly(
      [
        [0, 96],
        [0, 88],
        [60, 86],
        [160, 88],
        [260, 86],
        [320, 90],
        [320, 96],
      ],
      K.grassDark,
    );
    p.ellipse(30, 80, 6, 4, K.mute).ellipse(292, 82, 7, 4, K.mute).ellipse(110, 76, 4, 2, K.mute);
    p.rect(250, 38, 2, 36, K.woodDark).rect(252, 38, 18, 11, K.accent);
    p.dots(
      [
        [260, 41],
        [259, 42],
        [260, 42],
        [261, 42],
        [258, 43],
        [259, 43],
        [260, 43],
        [261, 43],
        [262, 43],
        [259, 44],
        [261, 44],
        [260, 45],
      ],
      K.star,
    );
    for (const [x, y] of [
      [60, 20],
      [110, 34],
      [176, 12],
      [300, 30],
    ]) {
      p.dots(
        [
          [x, y - 1],
          [x - 1, y],
          [x, y],
          [x + 1, y],
          [x, y + 1],
        ],
        K.white,
      );
    }
    return p;
  },
};

// ── запись ───────────────────────────────────────────────────────────────

function write(file, pix) {
  const path = join(outDir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, pix.svg());
  return file;
}

const written = [];
for (const [id, def] of Object.entries(heroes)) written.push(write(`hero/${id}.svg`, person(def)));
for (const mood of ['normal', 'hint', 'approve'])
  written.push(write(`advisor/${mood}.svg`, robot(mood)));
for (const [id, def] of Object.entries(npcs)) written.push(write(`npc/${id}.svg`, person(def)));
for (const [id, draw] of Object.entries(backgrounds)) written.push(write(`bg/${id}.svg`, draw()));

console.log(`placeholders: ${written.length} файлов в public/sprites`);
