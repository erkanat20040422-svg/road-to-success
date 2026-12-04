// Ширина текста в логических px по таблице глифов Ark Pixel 10px (glyphWidths.ts, генерирует
// web/dev/glyph-widths.py). Кернинга нет (font-kerning: none), letter-spacing 0, поэтому ширина
// строки — просто сумма ширин символов.
import { GLYPH_WIDTH_GROUPS } from './glyphWidths';

/** Высота строки основного текста, логических px (docs/fonts.md). */
export const LINE_H = 12;

/**
 * Ширина символа, которого нет в таблице: как у самых широких знаков шрифта (полный em).
 * С запасом, чтобы строка с незнакомым символом не вылезла за окно.
 */
export const FALLBACK_WIDTH = 10;

function buildTable(): ReadonlyMap<number, number> {
  const table = new Map<number, number>();
  for (const [width, chars] of Object.entries(GLYPH_WIDTH_GROUPS)) {
    for (const ch of chars) {
      const cp = ch.codePointAt(0);
      if (cp !== undefined) table.set(cp, Number(width));
    }
  }
  return table;
}

/** Код символа → ширина в логических px. */
export const glyphWidths: ReadonlyMap<number, number> = buildTable();

/** Есть ли символ в таблице (значит, и в шрифте). */
export function hasGlyph(ch: string): boolean {
  const cp = ch.codePointAt(0);
  return cp !== undefined && glyphWidths.has(cp);
}

/** Ширина одного символа (кодовой точки) в логических px. */
export function glyphWidth(cp: number): number {
  return glyphWidths.get(cp) ?? FALLBACK_WIDTH;
}

/** Ширина строки в логических px. Перевод строки не считается. */
export function measure(text: string): number {
  let width = 0;
  for (const ch of text) {
    if (ch === '\n') continue;
    width += glyphWidth(ch.codePointAt(0) ?? 0);
  }
  return width;
}
