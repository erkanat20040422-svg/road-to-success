// Перенос строк и деление на страницы. Строки в окнах рвёт код, а не браузер: печать по буквам
// не перескакивает словами со строки на строку, страницы одинаковые в браузере и в тестах.
import { glyphWidth, measure } from './measure';

const SPACE = 0x20;
const NEWLINE = '\n';

/** Строка после переноса. */
export interface TextLine {
  /** Текст строки: без пробелов на месте переноса и без `\n`. */
  text: string;
  /** Где строка лежит в исходном тексте: индексы UTF-16, `end` не включается. */
  start: number;
  end: number;
}

/**
 * Переносит текст в строки шириной не больше `width` логических px.
 * - Рвёт только по обычному пробелу; неразрывный (U+00A0) склеивает слова.
 * - `\n` — принудительный перенос; пустой абзац даёт пустую строку.
 * - Пробелы на месте переноса и в конце абзаца пропадают, в начале абзаца остаются (отступ).
 * - Слово шире строки рвётся по буквам.
 * - `indent` уменьшает только первую строку (место под номер варианта).
 */
export function layoutText(text: string, width: number, indent = 0): TextLine[] {
  const lines: TextLine[] = [];
  const spaceW = glyphWidth(SPACE);
  const limit = () => (lines.length === 0 ? width - indent : width);

  let from = 0;
  for (;;) {
    const nl = text.indexOf(NEWLINE, from);
    const to = nl === -1 ? text.length : nl;

    // Текущая строка: [start, end), ширина w. Пустая, пока end === start.
    let start = from;
    let end = from;
    let w = 0;
    const flush = () => {
      lines.push({ text: text.slice(start, end), start, end });
    };

    let i = from;
    while (i < to) {
      let s = i;
      while (s < to && text.charCodeAt(s) === SPACE) s++;
      if (s >= to) break;
      let e = s;
      while (e < to && text.charCodeAt(e) !== SPACE) e++;

      const gap = (s - i) * spaceW;
      const wordW = measure(text.slice(s, e));

      if (w + gap + wordW <= limit()) {
        end = e;
        w += gap + wordW;
      } else {
        // Не влезает: непустую строку закрываем, пробелы на переносе пропадают.
        if (end > start) flush();
        start = s;
        end = s;
        w = 0;
        if (wordW <= limit()) {
          end = e;
          w = wordW;
        } else {
          // Слово шире строки — по буквам. Хвост остаётся текущей строкой.
          let p = s;
          while (p < e) {
            const cp = text.codePointAt(p) ?? 0;
            const len = cp > 0xffff ? 2 : 1;
            const cw = glyphWidth(cp);
            if (end > start && w + cw > limit()) {
              flush();
              start = p;
              end = p;
              w = 0;
            }
            end = p + len;
            w += cw;
            p += len;
          }
        }
      }
      i = e;
    }
    flush();

    if (nl === -1) break;
    from = nl + 1;
  }
  return lines;
}

/** Только тексты строк. */
export function wrapText(text: string, width: number, indent = 0): string[] {
  return layoutText(text, width, indent).map((line) => line.text);
}

/** Делит строки на страницы по `perPage` (не меньше 1). */
export function paginate<T>(lines: readonly T[], perPage: number): T[][] {
  const n = Math.max(1, Math.floor(perPage));
  const pages: T[][] = [];
  for (let i = 0; i < lines.length; i += n) pages.push(lines.slice(i, i + n));
  return pages;
}
