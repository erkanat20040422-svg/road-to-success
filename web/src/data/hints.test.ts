import { describe, expect, it } from 'vitest';
import prompts from '../../../docs/prompts.md?raw';
import { STAGE_ORDER } from '@/state/types';
import { hasGlyph } from '@/ui/text/measure';
import { HINTS, SELF_HINTS } from './hints';

/** Строки таблицы `HINTS` из docs/prompts.md: шаг прототипа → подсказка. */
function prototypeHints(): Map<string, string> {
  const rows = new Map<string, string>();
  for (const m of prompts.matchAll(/^\| `(\w+)` \| `?\w+`?[^|]* \| (.+) \|$/gm)) {
    const [, step, hint] = m;
    if (step && hint) rows.set(step, hint);
  }
  return rows;
}

describe('HINTS', () => {
  it('подсказка есть у каждого этапа', () => {
    expect(Object.keys(HINTS)).toEqual([...STAGE_ORDER]);
    for (const stage of STAGE_ORDER) expect(HINTS[stage].trim()).not.toBe('');
  });

  it('подсказки прототипа символ в символ по таблице docs/prompts.md', () => {
    const rows = prototypeHints();
    expect(rows.get('intro')).toBe(HINTS.start);
    expect(rows.get('quiz')).toBe(SELF_HINTS.quiz);
    expect(rows.get('profile')).toBe(SELF_HINTS.profile);
    expect(rows.get('prof')).toBe(HINTS.profession);
    expect(rows.get('iv')).toBe(HINTS.level5);
    expect(rows.get('plan')).toBe(HINTS.plan);
    expect(rows.get('result')).toBe(HINTS.final);
  });

  it('на «Познай себя» по умолчанию — подсказка теста', () => {
    expect(HINTS.self).toBe(SELF_HINTS.quiz);
  });

  it('новые подсказки уровней 1–4: 1–2 предложения', () => {
    for (const stage of ['level1', 'level2', 'level3', 'level4'] as const) {
      const sentences = HINTS[stage].split(/[.!?](?:\s|$)/).filter((s) => s.trim() !== '');
      expect(sentences.length).toBeGreaterThanOrEqual(1);
      expect(sentences.length).toBeLessThanOrEqual(2);
    }
  });

  it('все символы есть в пиксельном шрифте', () => {
    const missing = new Set<string>();
    for (const text of [...Object.values(HINTS), ...Object.values(SELF_HINTS)]) {
      for (const ch of text) if (!hasGlyph(ch)) missing.add(ch);
    }
    expect([...missing]).toEqual([]);
  });
});
