import { describe, expect, it } from 'vitest';
import { initialProgress, progressReducer, type ProgressAction } from './reducer';
import {
  QUIZ_ANSWERS,
  type CompleteLevel,
  SAMPLE_PLAN,
  consented,
  deepFreeze,
  finished,
  levelResult,
  quizDone,
  run,
  withProfession,
} from './testing';
import type { HeroLook, LevelId, Progress, Rating, RiasecKey, StageId } from './types';

/** Действие недопустимо: редьюсер возвращает тот же объект. */
function expectUnchanged(state: Progress, action: ProgressAction) {
  expect(progressReducer(deepFreeze(state), action)).toBe(state);
}

describe('initialProgress', () => {
  it('пустой прогресс по схеме, каждый раз новый объект', () => {
    const p = initialProgress();
    expect(p).toEqual({
      version: 1,
      consent: false,
      hero: { look: 0 },
      stage: 'start',
      holland: { answers: [] },
      levels: {},
      feedback: { rating: 0, text: '' },
      settings: { sound: true },
    });
    expect(initialProgress()).not.toBe(p);
  });
});

describe('setConsent', () => {
  it('ставит и снимает согласие', () => {
    expect(consented().consent).toBe(true);
    expect(run([{ type: 'setConsent', consent: false }], consented()).consent).toBe(false);
  });

  it('то же значение — без изменений', () => {
    expectUnchanged(initialProgress(), { type: 'setConsent', consent: false });
  });
});

describe('setHeroLook', () => {
  it('выбирает внешность', () => {
    expect(run([{ type: 'setHeroLook', look: 2 }]).hero.look).toBe(2);
  });

  it('та же внешность или вне 0–3 — без изменений', () => {
    const p = initialProgress();
    expectUnchanged(p, { type: 'setHeroLook', look: 0 });
    expectUnchanged(p, { type: 'setHeroLook', look: 4 as HeroLook });
    expectUnchanged(p, { type: 'setHeroLook', look: 1.5 as HeroLook });
  });
});

describe('answerHolland и hollandBack', () => {
  it('ответы копятся по порядку', () => {
    expect(quizDone().holland.answers).toEqual(QUIZ_ANSWERS);
  });

  it('без согласия ответить нельзя', () => {
    expectUnchanged(initialProgress(), { type: 'answerHolland', answer: 'R' });
  });

  it('больше вопросов, чем в тесте, не принимает', () => {
    expectUnchanged(quizDone(), { type: 'answerHolland', answer: 'R' });
  });

  it('неизвестный тип не принимает', () => {
    expectUnchanged(consented(), { type: 'answerHolland', answer: 'X' as RiasecKey });
  });

  it('«Назад» убирает последний ответ, и его можно дать заново', () => {
    const back = run([{ type: 'hollandBack' }], quizDone());
    expect(back.holland.answers).toEqual(QUIZ_ANSWERS.slice(0, -1));
    const again = run([{ type: 'answerHolland', answer: 'E' }], back);
    expect(again.holland.answers).toEqual([...QUIZ_ANSWERS.slice(0, -1), 'E']);
  });

  it('«Назад» на первом вопросе — без изменений', () => {
    expectUnchanged(consented(), { type: 'hollandBack' });
  });
});

describe('resetHolland', () => {
  it('стирает ответы теста: тест начинается с первого вопроса', () => {
    const after = run([{ type: 'resetHolland' }], quizDone());
    expect(after.holland.answers).toEqual([]);
    const again = run([{ type: 'answerHolland', answer: 'S' }], after);
    expect(again.holland.answers).toEqual(['S']);
  });

  it('сбрасывает всё, что зависит от теста: профессию, «почему», уровни и план', () => {
    const before = finished();
    const after = run([{ type: 'resetHolland' }], before);
    expect(after.holland.answers).toEqual([]);
    expect(after.professionId).toBeUndefined();
    expect(after.why).toBeUndefined();
    expect(after.levels).toEqual({});
    expect(after.plan).toBeUndefined();
    expect(after.consent).toBe(before.consent);
    expect(after.hero).toEqual(before.hero);
    expect(after.stage).toBe(before.stage);
    expect(after.feedback).toEqual(before.feedback);
    expect(after.settings).toEqual(before.settings);
  });

  it('пустой тест без профессии — без изменений', () => {
    expectUnchanged(consented(), { type: 'resetHolland' });
  });
});

describe('pickProfession', () => {
  it('выбирает профессию после теста', () => {
    expect(withProfession('doc').professionId).toBe('doc');
  });

  it('до конца теста выбрать нельзя', () => {
    const p = run([{ type: 'hollandBack' }], quizDone());
    expectUnchanged(p, { type: 'pickProfession', professionId: 'dev' });
  });

  it('неизвестную профессию не принимает', () => {
    expectUnchanged(quizDone(), { type: 'pickProfession', professionId: 'astronaut' });
  });

  it('повторный выбор той же профессии ничего не сбрасывает', () => {
    const p = finished();
    expectUnchanged(p, { type: 'pickProfession', professionId: 'dev' });
  });

  it('другая профессия сбрасывает «почему», уровни и план, остальное оставляет', () => {
    const before = finished();
    const after = run([{ type: 'pickProfession', professionId: 'doc' }], before);
    expect(after.professionId).toBe('doc');
    expect(after.why).toBeUndefined();
    expect(after.levels).toEqual({});
    expect(after.plan).toBeUndefined();
    expect(after.consent).toBe(before.consent);
    expect(after.hero).toEqual(before.hero);
    expect(after.holland).toEqual(before.holland);
    expect(after.stage).toBe(before.stage);
    expect(after.feedback).toEqual(before.feedback);
    expect(after.settings).toEqual(before.settings);
  });
});

describe('setWhyText и setWhyFeedback', () => {
  it('до выбора профессии текст не принимается', () => {
    expectUnchanged(quizDone(), { type: 'setWhyText', text: 'потому что' });
  });

  it('пишет текст, затем фидбек', () => {
    const p = run(
      [
        { type: 'setWhyText', text: 'Люблю код' },
        { type: 'setWhyFeedback', feedback: 'Отлично' },
      ],
      withProfession(),
    );
    expect(p.why).toEqual({ text: 'Люблю код', feedback: 'Отлично' });
  });

  it('правка текста не стирает прошлый фидбек (как в прототипе)', () => {
    const p = run(
      [
        { type: 'setWhyText', text: 'Люблю код' },
        { type: 'setWhyFeedback', feedback: 'Отлично' },
        { type: 'setWhyText', text: 'Люблю код и людей' },
      ],
      withProfession(),
    );
    expect(p.why).toEqual({ text: 'Люблю код и людей', feedback: 'Отлично' });
  });

  it('тот же текст — без изменений', () => {
    const p = run([{ type: 'setWhyText', text: 'Люблю код' }], withProfession());
    expectUnchanged(p, { type: 'setWhyText', text: 'Люблю код' });
  });

  it('фидбек без текста не принимается', () => {
    expectUnchanged(withProfession(), { type: 'setWhyFeedback', feedback: 'Отлично' });
    const blank = run([{ type: 'setWhyText', text: '   ' }], withProfession());
    expectUnchanged(blank, { type: 'setWhyFeedback', feedback: 'Отлично' });
  });
});

describe('startLevel', () => {
  it('переводит на уровень и заводит пустое состояние', () => {
    const p = run([{ type: 'startLevel', level: 'level1' }], withProfession());
    expect(p.stage).toBe('level1');
    expect(p.levels.level1).toEqual({ stars: 0, score: 0, max: 0, done: false, answers: {} });
  });

  it('до выбора профессии начать уровень нельзя', () => {
    expectUnchanged(quizDone(), { type: 'startLevel', level: 'level1' });
  });

  it('неизвестный уровень не принимает', () => {
    expectUnchanged(withProfession(), { type: 'startLevel', level: 'level9' as LevelId });
  });

  it('повторный старт уже начатого уровня — без изменений', () => {
    const p = run([{ type: 'startLevel', level: 'level1' }], withProfession());
    expectUnchanged(p, { type: 'startLevel', level: 'level1' });
  });

  it('переигрывание сохраняет прошлый результат', () => {
    const p = run(
      [
        { type: 'startLevel', level: 'level1' },
        levelResult('level1', 2),
        { type: 'goToStage', stage: 'level2' },
        { type: 'startLevel', level: 'level1' },
      ],
      withProfession(),
    );
    expect(p.stage).toBe('level1');
    expect(p.levels.level1).toMatchObject({ stars: 2, done: true });
  });
});

describe('completeLevel', () => {
  const started = (level: LevelId = 'level1') =>
    run([{ type: 'startLevel', level }], withProfession());

  it('записывает звёзды, очки и ответы шагов', () => {
    const answers = { call1: 0, letter: [1, 2] };
    const p = run(
      [{ type: 'completeLevel', level: 'level1', stars: 3, score: 8, max: 9, answers }],
      started(),
    );
    expect(p.levels.level1).toEqual({ stars: 3, score: 8, max: 9, done: true, answers });
    expect(p.levels.level1?.answers).not.toBe(answers);
  });

  it('этап не меняет: «Дальше» — отдельное действие', () => {
    expect(run([levelResult('level1', 2)], started()).stage).toBe('level1');
  });

  it('уровень 5 до выбора профессии завершить нельзя', () => {
    expectUnchanged(quizDone(), levelResult('level5', 3));
    expectUnchanged(initialProgress(), levelResult('level5', 3));
  });

  it('не начатый уровень завершить нельзя', () => {
    expectUnchanged(withProfession(), levelResult('level2', 3));
  });

  it('звёзды только 1–3, очки конечные и в пределах 0..max', () => {
    const p = started();
    const bad: Partial<CompleteLevel>[] = [
      { stars: 0 as 1 },
      { stars: 4 as 1 },
      { score: 10, max: 9 },
      { score: -1 },
      { score: Number.NaN },
      { max: Number.POSITIVE_INFINITY },
      { answers: null as unknown as Record<string, unknown> },
      { level: 'level9' as LevelId },
    ];
    for (const patch of bad) {
      expectUnchanged(p, { ...levelResult('level1', 2), ...patch });
    }
  });

  it('после смены профессии старое завершение не проходит', () => {
    const p = run([{ type: 'pickProfession', professionId: 'doc' }], started());
    expectUnchanged(p, levelResult('level1', 3));
  });

  describe('переигрывание оставляет лучший результат', () => {
    const once = () => run([levelResult('level1', 2, 6)], started());

    it('меньше звёзд — остаётся прошлая попытка целиком', () => {
      expectUnchanged(once(), levelResult('level1', 1, 9));
    });

    it('больше звёзд — новая попытка', () => {
      const p = run([levelResult('level1', 3, 9)], once());
      expect(p.levels.level1).toMatchObject({ stars: 3, score: 9, answers: { s1: 3 } });
    });

    it('столько же звёзд и не меньше очков — новая попытка со свежими ответами', () => {
      const p = run(
        [
          {
            type: 'completeLevel',
            level: 'level1',
            stars: 2,
            score: 6,
            max: 9,
            answers: { s1: 'new' },
          },
        ],
        once(),
      );
      expect(p.levels.level1?.answers).toEqual({ s1: 'new' });
    });

    it('столько же звёзд, но меньше очков — остаётся прошлая', () => {
      expectUnchanged(once(), levelResult('level1', 2, 5));
    });
  });
});

describe('goToStage', () => {
  it('переходит на доступный этап', () => {
    expect(run([{ type: 'goToStage', stage: 'self' }], consented()).stage).toBe('self');
    expect(run([{ type: 'goToStage', stage: 'profession' }], quizDone()).stage).toBe('profession');
    expect(run([{ type: 'goToStage', stage: 'level5' }], withProfession()).stage).toBe('level5');
    expect(run([{ type: 'goToStage', stage: 'start' }], finished()).stage).toBe('start');
  });

  it('недоступные этапы — без изменений', () => {
    const cases: [Progress, StageId][] = [
      [initialProgress(), 'self'],
      [consented(), 'profession'],
      [quizDone(), 'level1'],
      [quizDone(), 'plan'],
      [withProfession(), 'final'],
    ];
    for (const [state, stage] of cases) expectUnchanged(state, { type: 'goToStage', stage });
  });

  it('тот же или неизвестный этап — без изменений', () => {
    expectUnchanged(initialProgress(), { type: 'goToStage', stage: 'start' });
    expectUnchanged(finished(), { type: 'goToStage', stage: 'nowhere' as StageId });
  });
});

describe('план карьеры', () => {
  it('цель и навыки, затем результат', () => {
    const p = run(
      [
        { type: 'setPlanDraft', goal: 'Тимлид', skills: ['Английский язык', 'Тайм-менеджмент'] },
        { type: 'setPlanResult', result: SAMPLE_PLAN },
      ],
      withProfession(),
    );
    expect(p.plan).toEqual({
      goal: 'Тимлид',
      skills: ['Английский язык', 'Тайм-менеджмент'],
      result: SAMPLE_PLAN,
    });
  });

  it('навыки без повторов', () => {
    const p = run(
      [{ type: 'setPlanDraft', goal: 'Тимлид', skills: ['A', 'B', 'A'] }],
      withProfession(),
    );
    expect(p.plan?.skills).toEqual(['A', 'B']);
  });

  it('больше четырёх навыков не принимает', () => {
    expectUnchanged(withProfession(), {
      type: 'setPlanDraft',
      goal: 'Тимлид',
      skills: ['A', 'B', 'C', 'D', 'E'],
    });
  });

  it('правка цели не стирает готовый план', () => {
    const p = run([{ type: 'setPlanDraft', goal: 'Архитектор ПО', skills: [] }], finished());
    expect(p.plan).toEqual({ goal: 'Архитектор ПО', skills: [], result: SAMPLE_PLAN });
  });

  it('до выбора профессии и без черновика — без изменений', () => {
    expectUnchanged(quizDone(), { type: 'setPlanDraft', goal: 'Тимлид', skills: [] });
    expectUnchanged(withProfession(), { type: 'setPlanResult', result: SAMPLE_PLAN });
  });
});

describe('setFeedback', () => {
  it('оценка и текст по отдельности и вместе', () => {
    const rated = run([{ type: 'setFeedback', rating: 4 }]);
    expect(rated.feedback).toEqual({ rating: 4, text: '' });
    const texted = run([{ type: 'setFeedback', text: 'Больше уровней' }], rated);
    expect(texted.feedback).toEqual({ rating: 4, text: 'Больше уровней' });
    const both = run([{ type: 'setFeedback', rating: 5, text: 'Супер' }], texted);
    expect(both.feedback).toEqual({ rating: 5, text: 'Супер' });
  });

  it('оценка вне 0–5 или те же значения — без изменений', () => {
    expectUnchanged(initialProgress(), { type: 'setFeedback', rating: 6 as Rating });
    expectUnchanged(initialProgress(), { type: 'setFeedback', rating: 0, text: '' });
    expectUnchanged(initialProgress(), { type: 'setFeedback' });
  });
});

describe('setSound', () => {
  it('выключает и включает звук', () => {
    const off = run([{ type: 'setSound', sound: false }]);
    expect(off.settings.sound).toBe(false);
    expect(run([{ type: 'setSound', sound: true }], off).settings.sound).toBe(true);
  });

  it('то же значение — без изменений', () => {
    expectUnchanged(initialProgress(), { type: 'setSound', sound: true });
  });
});

describe('restart', () => {
  it('возвращает пустой прогресс из любого состояния', () => {
    expect(run([{ type: 'restart' }], finished())).toEqual(initialProgress());
  });

  it('сохраняет настройку звука', () => {
    const p = run([{ type: 'setSound', sound: false }], finished());
    expect(run([{ type: 'restart' }], p)).toEqual({
      ...initialProgress(),
      settings: { sound: false },
    });
  });
});

describe('сквозное прохождение', () => {
  it('доходит до финала, ни разу не мутируя состояние', () => {
    const p = finished();
    expect(p.stage).toBe('final');
    expect(Object.values(p.levels).every((level) => level.done && level.stars === 2)).toBe(true);
  });
});
