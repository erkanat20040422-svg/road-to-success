import { describe, expect, it } from 'vitest';
import {
  advisorAsset,
  asset,
  assetIds,
  heroAsset,
  heroLooks,
  isAssetId,
  type AssetId,
} from './registry';

// Файлы public/sprites: путь от src/assets → содержимое SVG.
const svgFiles = import.meta.glob<string>('../../public/sprites/**/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const allFiles = Object.keys(import.meta.glob('../../public/sprites/**/*'));

/** '../../public/sprites/hero/hero-1.svg' → '/sprites/hero/hero-1.svg' (как src в реестре). */
const toSrc = (path: string) => path.replace('../../public', '');
const svgBySrc = new Map(Object.entries(svgFiles).map(([path, svg]) => [toSrc(path), svg]));

interface NodeFs {
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): NodeFs;
}

/**
 * palette.css как текст. Vitest подменяет любой CSS пустой строкой (даже с ?raw), а типов Node
 * в tsconfig.app нет, поэтому fs берём через process.getBuiltinModule (Node ≥ 20.16).
 * База URL в переменной: литерал `new URL('…', import.meta.url)` Vite переписал бы в http-адрес.
 */
function readPaletteCss(): string {
  const { process } = globalThis as unknown as { process: NodeProcess };
  const here = import.meta.url;
  const path = decodeURIComponent(new URL('../styles/palette.css', here).pathname);
  return process.getBuiltinModule('node:fs').readFileSync(path, 'utf8');
}

const paletteCss = readPaletteCss();
const paletteHex = new Set(
  [...paletteCss.matchAll(/--c-[a-z0-9-]+\s*:\s*(#[0-9a-f]{6})\b/gi)].map((m) =>
    m[1]?.toLowerCase(),
  ),
);

describe('реестр ассетов', () => {
  it('у каждого id есть файл в public/sprites', () => {
    const files = new Set(allFiles.map(toSrc));
    const missing = assetIds.filter((id) => !files.has(asset(id).src));
    expect(missing).toEqual([]);
  });

  it('в public/sprites нет файлов вне реестра', () => {
    const used = new Set(assetIds.map((id) => asset(id).src));
    const orphans = allFiles.map(toSrc).filter((src) => !used.has(src));
    expect(orphans).toEqual([]);
  });

  it('размеры SVG совпадают с реестром: лист = w × frames, высота = h', () => {
    for (const id of assetIds) {
      const def = asset(id);
      const svg = svgBySrc.get(def.src);
      if (svg === undefined) continue; // не SVG — размеры не проверить
      const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? '';
      expect(root, id).toContain(`width="${String(def.w * (def.frames ?? 1))}"`);
      expect(root, id).toContain(`height="${String(def.h)}"`);
    }
  });

  it('есть всё, что требует тикет: 4 героя, 3 эмоции советника, NPC, фоны', () => {
    const count = (prefix: string) => assetIds.filter((id) => id.startsWith(prefix)).length;
    expect(count('hero-')).toBe(4);
    expect(count('advisor-')).toBe(3);
    expect(count('npc-')).toBe(10);
    expect(count('bg-')).toBe(13);
  });

  it('хелперы героя и советника отдают id из реестра', () => {
    expect(heroLooks.map((_, look) => heroAsset(look as 0 | 1 | 2 | 3))).toEqual([
      'hero-1',
      'hero-2',
      'hero-3',
      'hero-4',
    ]);
    expect(advisorAsset('hint')).toBe<AssetId>('advisor-hint');
    expect(isAssetId('bg-cafe')).toBe(true);
    expect(isAssetId('bg-nowhere')).toBe(false);
  });
});

describe('SVG-плейсхолдеры', () => {
  const entries = [...svgBySrc];

  it('палитра прочитана', () => {
    expect(paletteHex.size).toBeGreaterThanOrEqual(16);
  });

  it.each(entries)('%s: цвета только из palette.css', (_, svg) => {
    const used = [...svg.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0].toLowerCase());
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((hex) => !paletteHex.has(hex))).toEqual([]);
    // других способов задать цвет нет
    expect(svg).not.toMatch(/rgba?\(|hsla?\(|currentColor|url\(|opacity=/i);
    expect(svg.match(/\bfill="([^"#][^"]*)"/g) ?? []).toEqual([]);
  });

  it.each(entries)('%s: crispEdges и без текста', (_, svg) => {
    expect(svg).toMatch(/<svg\b[^>]*shape-rendering="crispEdges"/);
    expect(svg).not.toMatch(/<text\b|<image\b/);
  });
});
