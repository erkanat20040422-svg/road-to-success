// Проверка данных уровня для тестов T-18…T-22: опечатки в подстановках, говорящие, варианты,
// символы шрифта. Возвращает список проблем; пустой — данные в порядке.
//
//   it('данные уровня 1', () => {
//     expect(checkLevel(level1, sampleVars)).toEqual([]);
//   });
import professions from '../../../shared/professions.json';
import { CHECK_COMPANY } from '@/data/levels/check';
import { tpl, tplProblems, tplVars, type TplVars } from '@/logic/tpl';
import { choiceFits } from '@/ui/ChoicesLayout';
import { hasGlyph } from '@/ui/text';
import { isKnownSpeaker } from './level';
import type { LevelDef, SpeakerId, Step } from './types';

const longestProfession = professions.reduce(
  (longest, p) => (p.name.length > longest.length ? p.name : longest),
  '',
);

/** Самая длинная профессия и длинная компания: так проверяется, что варианты помещаются. */
export const CHECK_VARS: TplVars = tplVars(longestProfession, CHECK_COMPANY);

interface Text {
  where: string;
  text: string;
}

/** Все тексты шага с адресом для сообщения об ошибке. */
function stepTexts(step: Step, where: string): Text[] {
  const out: Text[] = [];
  const add = (field: string, text: string | undefined) => {
    if (text !== undefined) out.push({ where: `${where}.${field}`, text });
  };
  add('hint', step.hint);
  switch (step.kind) {
    case 'line':
      add('text', step.text);
      break;
    case 'choice':
      add('prompt', step.prompt);
      step.options.forEach((o, i) => {
        add(`options[${String(i)}].text`, o.text);
        add(`options[${String(i)}].reply`, o.reply);
        add(`options[${String(i)}].advisor`, o.advisor?.text);
      });
      break;
    case 'input':
      add('prompt', step.prompt);
      add('placeholder', step.placeholder);
      add('tooShort', step.tooShort);
      break;
    case 'mechanic':
      add('prompt', step.prompt);
      break;
    case 'ai':
      add('wait', step.wait);
      break;
  }
  return out;
}

function stepSpeakers(step: Step): SpeakerId[] {
  switch (step.kind) {
    case 'line':
      return [step.speaker];
    case 'choice':
      return [step.speaker, step.replyBy].filter((s): s is SpeakerId => s !== undefined);
    case 'input':
      return step.speaker === undefined ? [] : [step.speaker];
    case 'mechanic':
    case 'ai':
      return [];
  }
}

/** Первая и последняя реплика шага в диалоге (если известны заранее). */
function dialogEnds(step: Step): { first?: string; last?: string } {
  switch (step.kind) {
    case 'line':
      return { first: step.text, last: step.text };
    case 'choice':
      return {
        first: step.prompt,
        last: step.options.every((o) => o.reply === undefined) ? step.prompt : undefined,
      };
    case 'input':
      return { first: step.prompt, last: step.prompt };
    case 'mechanic':
    case 'ai':
      return {};
  }
}

/** Проблемы данных уровня. vars — значения подстановок, по умолчанию длинная профессия. */
export function checkLevel(def: LevelDef, vars: TplVars = CHECK_VARS): string[] {
  const problems: string[] = [];
  const texts: Text[] = [];

  def.intro.forEach((line, i) => texts.push({ where: `intro[${String(i)}]`, text: line.text }));
  Object.entries(def.speakers ?? {}).forEach(([id, name]) => {
    if (name !== undefined) texts.push({ where: `speakers.${id}`, text: name });
  });
  ([1, 2, 3] as const).forEach((n) =>
    texts.push({ where: `result.advisor[${String(n)}]`, text: def.result.advisor[n] }),
  );

  if (def.parts.length < 1 || def.parts.length > 3) {
    problems.push(`parts: ${String(def.parts.length)}, expected 1–3`);
  }

  const ids = new Set<string>();
  let prevLast: string | undefined;
  def.parts.forEach((part, p) => {
    if (part.steps.length === 0) problems.push(`parts[${String(p)}] (${part.id}): no steps`);
    part.scene.actors.forEach((actor) => {
      if (actor.x < 0 || actor.x > 1) {
        problems.push(`parts[${String(p)}].scene: ${actor.who} x=${String(actor.x)} not in 0..1`);
      }
    });
    part.steps.forEach((step, s) => {
      const where = `${part.id}[${String(s)}]`;
      texts.push(...stepTexts(step, where));

      if (step.id !== undefined) {
        if (ids.has(step.id)) problems.push(`${where}: duplicate step id "${step.id}"`);
        ids.add(step.id);
      }
      for (const speaker of stepSpeakers(step)) {
        if (!isKnownSpeaker(def, speaker)) problems.push(`${where}: unknown speaker "${speaker}"`);
      }
      if (step.kind === 'choice') {
        const n = step.options.length;
        if (n < 2 || n > 4) problems.push(`${where}: ${String(n)} options, expected 2–4`);
        if (!step.options.some((o) => o.correct)) problems.push(`${where}: no correct option`);
        step.options.forEach((o, i) => {
          // ТЗ: при ошибке советник объясняет, что не так.
          if (!o.correct && !o.advisor) {
            problems.push(`${where}.options[${String(i)}]: wrong option without advisor`);
          }
          if (tplProblems(o.text, vars).length === 0 && !choiceFits(tpl(o.text, vars))) {
            problems.push(`${where}.options[${String(i)}]: longer than 2 lines at 224`);
          }
        });
      }
      // Две одинаковые реплики подряд DialogBox не перепечатывает: варианты бы не включились.
      const ends = dialogEnds(step);
      if (step.kind === 'choice' && ends.first !== undefined && ends.first === prevLast) {
        problems.push(`${where}: prompt repeats the previous line`);
      }
      prevLast = ends.last;
    });
  });

  for (const { where, text } of texts) {
    for (const problem of tplProblems(text, vars)) problems.push(`${where}: ${problem}`);
    const missing = [...new Set(Array.from(text).filter((ch) => ch !== '\n' && !hasGlyph(ch)))];
    if (missing.length > 0) problems.push(`${where}: no glyph for ${missing.join(' ')}`);
  }
  return problems;
}
