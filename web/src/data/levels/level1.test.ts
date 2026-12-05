import { describe, expect, it } from 'vitest';
import professions from '../../../../shared/professions.json';
import { LETTER_SLOTS } from '@/ai/requests';
import { checkLevel } from '@/engine/levelCheck';
import type { AiContext } from '@/engine/types';
import { readyForLevels } from '@/engine/testing';
import { clusterVars } from '@/logic/cluster';
import { tpl, tplProblems, type TplVars } from '@/logic/tpl';
import {
  assembleLetter,
  letterText,
  SHEET_LINES,
  sheetRows,
  sheetTextWidth,
} from '@/mechanics/letter/letter';
import { choiceFits } from '@/ui/ChoicesLayout';
import { MAIN_W_WITH_SIDE } from '@/ui/layout';
import { hasGlyph } from '@/ui/text';
import { LETTER, LETTER_FEEDBACK, letterFallback, letterRequest, level1 } from './level1';
import { LEVELS } from './index';

const byProfession = professions.map((p) => [p.id, clusterVars(p.id)] as const);

/** Все сочетания вариантов по слотам: 3^5 = 243. */
function allPicks(): number[][] {
  return LETTER.slots.reduce<number[][]>(
    (acc, slot) => acc.flatMap((picks) => slot.options.map((_, i) => [...picks, i])),
    [[]],
  );
}

const correctPicks = LETTER.slots.map((slot) => slot.options.findIndex((o) => o.correct));

function ctxWith(vars: TplVars, picks: readonly number[]): Pick<AiContext, 'answers' | 'tpl'> {
  const expand = (text: string) => tpl(text, vars);
  return { answers: { letter: assembleLetter(LETTER, picks, expand) }, tpl: expand };
}

describe('уровень 1: данные', () => {
  it('в реестре уровней', () => {
    expect(LEVELS.level1).toBe(level1);
  });

  it.each(byProfession)('checkLevel пуст для профессии %s', (_, vars) => {
    expect(checkLevel(level1, vars)).toEqual([]);
  });

  it('звонок — 4 выбора по 3–4 варианта, у каждого варианта реплика секретаря', () => {
    const call = level1.parts[0];
    const choices = call?.steps.filter((s) => s.kind === 'choice') ?? [];
    expect(choices.map((s) => s.id)).toEqual(['greet', 'goal', 'ask', 'next']);
    for (const step of choices) {
      expect(step.options.length).toBeGreaterThanOrEqual(3);
      expect(step.options.filter((o) => o.correct)).toHaveLength(1);
      for (const o of step.options) expect(o.reply).toBeTruthy();
    }
  });

  it('ловушки ТЗ: фамильярность и нет цели в звонке; без темы, kotik2005@ в письме', () => {
    const texts = JSON.stringify(level1.parts[0]?.steps);
    expect(texts).toContain('Привет! Есть работа?');
    expect(texts).toContain('как у вас дела');
    const letter = LETTER.slots.flatMap((s) => s.options);
    expect(letter.some((o) => !o.correct && o.letter === '' && o.text.includes('тему'))).toBe(true);
    expect(letter.some((o) => !o.correct && o.text.includes('kotik2005@'))).toBe(true);
    expect(letter.some((o) => !o.correct && o.text.startsWith('Привет'))).toBe(true);
  });

  it('письмо: 5 слотов по LETTER_SLOTS, по 3 варианта, верный один, у неверных советник и правка', () => {
    expect(LETTER.slots.map((s) => s.slot)).toEqual([...LETTER_SLOTS]);
    for (const slot of LETTER.slots) {
      expect(slot.options).toHaveLength(3);
      expect(slot.options.filter((o) => o.correct)).toHaveLength(1);
      for (const o of slot.options.filter((x) => !x.correct)) {
        expect(o.advisor?.text).toBeTruthy();
        expect(o.fix).toBeTruthy();
      }
    }
  });

  it.each(byProfession)(
    'тексты письма для %s: подстановки, глифы, варианты в 2 строки',
    (_, vars) => {
      const texts = [
        LETTER.title,
        LETTER.ready,
        LETTER_FEEDBACK.allGood,
        LETTER_FEEDBACK.noneGood,
        ...LETTER.slots.flatMap((s) => [
          s.label,
          s.prompt,
          s.good,
          ...s.options.flatMap((o) => [o.text, letterText(o), o.advisor?.text ?? '', o.fix ?? '']),
        ]),
      ];
      for (const text of texts) {
        expect(tplProblems(text, vars)).toEqual([]);
        expect(Array.from(text).filter((ch) => !hasGlyph(ch))).toEqual([]);
      }
      for (const option of LETTER.slots.flatMap((s) => s.options)) {
        expect(choiceFits(tpl(option.text, vars)), option.text).toBe(true);
      }
    },
  );

  it.each(byProfession)('письмо для %s помещается на сцене при любых блоках', (_, vars) => {
    const expand = (text: string) => tpl(text, vars);
    const width = sheetTextWidth(MAIN_W_WITH_SIDE);
    for (const picks of allPicks()) {
      const letter = assembleLetter(LETTER, picks, expand);
      for (let current = 0; current <= LETTER.slots.length; current += 1) {
        const rows = sheetRows(LETTER, letter, current, width, expand);
        const lines = rows.reduce((sum, row) => sum + row.lines.length, 0);
        expect(lines, JSON.stringify(letter)).toBeLessThanOrEqual(SHEET_LINES);
      }
    }
  });
});

describe('уровень 1: отзыв на письмо', () => {
  const vars = clusterVars('mech');

  it('всё верно — письмо можно отправлять', () => {
    expect(letterFallback(ctxWith(vars, correctPicks))).toBe(LETTER_FEEDBACK.allGood);
  });

  it('ошибки: что получилось и что поправить', () => {
    const picks = [...correctPicks];
    picks[0] = 0; // без темы
    picks[4] = 0; // kotik2005@
    const text = letterFallback(ctxWith(vars, picks));
    expect(text).toBe(
      'Звучит уверенно: вежливое обращение, спокойный рассказ о себе, ясная цель. ' +
        'Поправь: добавь тему, где видно суть письма и должность; ' +
        'замени kotik2005@ на почту с именем и фамилией.',
    );
  });

  it('всё неверно — без «звучит уверенно»', () => {
    const picks = LETTER.slots.map((slot) => slot.options.findIndex((o) => !o.correct));
    const text = letterFallback(ctxWith(vars, picks));
    expect(text.startsWith(LETTER_FEEDBACK.noneGood)).toBe(true);
    expect(text).not.toContain('Звучит уверенно');
  });

  it('у каждой профессии заготовка не пустая и без подстановок', () => {
    for (const [, v] of byProfession) {
      for (const picks of allPicks()) {
        const text = letterFallback(ctxWith(v, picks));
        expect(text).not.toMatch(/[{}]/);
        expect(text.length).toBeGreaterThan(20);
      }
    }
  });

  it('запрос letter_feedback: тексты блоков по слотам, заготовка уровня', () => {
    const progress = readyForLevels('mech');
    const ctx = ctxWith(vars, correctPicks);
    const request = letterRequest({ ...ctx, progress });
    expect(request.type).toBe('letter_feedback');
    expect(request.data).toEqual({
      professionId: 'mech',
      letter: assembleLetter(LETTER, correctPicks, ctx.tpl),
      hollandAnswers: progress.holland.answers,
    });
    expect(request.fallback()).toBe(LETTER_FEEDBACK.allGood);
  });
});
