// Помощники только для тестов состояния.
import { initialProgress, progressReducer, type ProgressAction } from './reducer';
import type { CareerPlan, EarnedStars, LevelId, Progress, RiasecKey } from './types';

export const QUIZ_ANSWERS: RiasecKey[] = ['I', 'I', 'R', 'A', 'S', 'C'];

export const SAMPLE_PLAN: CareerPlan = {
  steps: [
    { period: '0–1 год', title: 'Старт', actions: ['Курс по основам', 'Учебный проект'] },
    { period: '1–3 года', title: 'Рост', actions: ['Стажировка'] },
  ],
  risks: ['Выгорание'],
  first_step: 'Записаться на курс',
};

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

/** Прогоняет действия через редьюсер, замораживая каждое состояние: так ловим мутации. */
export function run(actions: ProgressAction[], from: Progress = initialProgress()): Progress {
  return actions.reduce<Progress>(
    (state, action) => progressReducer(deepFreeze(state), action),
    from,
  );
}

export const consented = (): Progress => run([{ type: 'setConsent', consent: true }]);

export const quizDone = (): Progress =>
  run(
    QUIZ_ANSWERS.map((answer) => ({ type: 'answerHolland', answer })),
    consented(),
  );

export const withProfession = (professionId = 'dev'): Progress =>
  run([{ type: 'pickProfession', professionId }], quizDone());

export type CompleteLevel = Extract<ProgressAction, { type: 'completeLevel' }>;

export const levelResult = (
  level: LevelId,
  stars: EarnedStars,
  score = stars * 3,
  max = 9,
): CompleteLevel => ({ type: 'completeLevel', level, stars, score, max, answers: { s1: stars } });

/** Полностью пройденная игра, игрок на финале. */
export const finished = (): Progress =>
  run(
    [
      { type: 'setWhyText', text: 'Люблю разбираться в сложных задачах' },
      { type: 'setWhyFeedback', feedback: 'Хорошо аргументировано' },
      ...(['level1', 'level2', 'level3', 'level4', 'level5'] as const).flatMap(
        (level): ProgressAction[] => [{ type: 'startLevel', level }, levelResult(level, 2)],
      ),
      { type: 'setPlanDraft', goal: 'Стать senior-разработчиком', skills: ['Английский язык'] },
      { type: 'setPlanResult', result: SAMPLE_PLAN },
      { type: 'goToStage', stage: 'final' },
    ],
    withProfession(),
  );
