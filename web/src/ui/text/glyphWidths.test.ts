import { describe, expect, it } from 'vitest';
import uiControlsSource from '@/data/uiControls.ts?raw';
import { GLYPH_WIDTH_GROUPS } from './glyphWidths';
import { glyphWidths, hasGlyph } from './measure';

// Все тексты игры должны быть в таблице ширин, иначе перенос строк посчитает их неверно.
const sharedJson = import.meta.glob<unknown>('../../../../shared/*.json', {
  eager: true,
  import: 'default',
});

/** Все строки JSON: значения, без ключей (ключи — идентификаторы). */
function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, out);
  else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

/** Символы, которых нет в таблице (переводы строк и табуляция не рисуются). */
function missingChars(text: string): string[] {
  const missing = new Set<string>();
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t') continue;
    if (!hasGlyph(ch)) missing.add(ch);
  }
  return [...missing];
}

describe('таблица ширин глифов', () => {
  it('ширины целые, от 1 до 12 px; символы не повторяются', () => {
    const seen = new Set<string>();
    for (const [width, chars] of Object.entries(GLYPH_WIDTH_GROUPS)) {
      const w = Number(width);
      expect(Number.isInteger(w) && w >= 1 && w <= 12).toBe(true);
      for (const ch of chars) {
        expect(seen.has(ch)).toBe(false);
        seen.add(ch);
      }
    }
    expect(glyphWidths.size).toBe(seen.size);
  });

  it('есть кириллица целиком, ё, №, кавычки, тире, ▶ ▼, неразрывный пробел', () => {
    const required =
      'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя«»—–№…’▶▼\u00a0';
    expect(missingChars(required)).toEqual([]);
  });

  it('₸ в шрифте нет: в текстах пишем «тенге»', () => {
    expect(hasGlyph('₸')).toBe(false);
  });

  it('shared/*.json найдены', () => {
    expect(Object.keys(sharedJson).length).toBeGreaterThanOrEqual(3);
  });

  it.each(Object.entries(sharedJson))('все символы %s есть в таблице', (_, data) => {
    expect(missingChars(collectStrings(data).join(''))).toEqual([]);
  });

  it('все символы data/uiControls.ts есть в таблице', () => {
    expect(missingChars(uiControlsSource)).toEqual([]);
  });
});
