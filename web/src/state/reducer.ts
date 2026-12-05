import {
  MAX_PLAN_SKILLS,
  HOLLAND_QUESTION_COUNT,
  isEarnedStars,
  isHeroLook,
  isKnownProfession,
  isLevelId,
  isRating,
  isRecord,
  isRiasecKey,
  isStageId,
} from './guards';
import { canEnterStage, isHollandComplete } from './selectors';
import type {
  CareerPlan,
  EarnedStars,
  HeroLook,
  LevelId,
  LevelState,
  Progress,
  Rating,
  RiasecKey,
  StageId,
} from './types';

export type ProgressAction =
  | { type: 'setConsent'; consent: boolean }
  | { type: 'setHeroLook'; look: HeroLook }
  | { type: 'answerHolland'; answer: RiasecKey }
  | { type: 'hollandBack' }
  | { type: 'resetHolland' }
  | { type: 'pickProfession'; professionId: string }
  | { type: 'setWhyText'; text: string }
  | { type: 'setWhyFeedback'; feedback: string }
  | { type: 'startLevel'; level: LevelId }
  | {
      type: 'completeLevel';
      level: LevelId;
      stars: EarnedStars;
      score: number;
      max: number;
      answers: Record<string, unknown>;
    }
  | { type: 'goToStage'; stage: StageId }
  | { type: 'setPlanDraft'; goal: string; skills: string[] }
  | { type: 'setPlanResult'; result: CareerPlan }
  | { type: 'setFeedback'; rating?: Rating; text?: string }
  | { type: 'setSound'; sound: boolean }
  | { type: 'restart' };

export function initialProgress(): Progress {
  return {
    version: 1,
    consent: false,
    hero: { look: 0 },
    stage: 'start',
    holland: { answers: [] },
    levels: {},
    feedback: { rating: 0, text: '' },
    settings: { sound: true },
  };
}

function emptyLevel(): LevelState {
  return { stars: 0, score: 0, max: 0, done: false, answers: {} };
}

/** Новая попытка лучше: больше звёзд, а при равных — не меньше очков (тогда берём свежие ответы). */
function isBetterAttempt(next: LevelState, prev: LevelState): boolean {
  if (!prev.done) return true;
  if (next.stars !== prev.stars) return next.stars > prev.stars;
  return next.score >= prev.score;
}

function completeLevel(
  state: Progress,
  action: Extract<ProgressAction, { type: 'completeLevel' }>,
): Progress {
  const { level, stars, score, max, answers } = action;
  const prev = isLevelId(level) ? state.levels[level] : undefined;
  const valid =
    prev !== undefined &&
    state.professionId !== undefined &&
    isEarnedStars(stars) &&
    Number.isFinite(score) &&
    Number.isFinite(max) &&
    score >= 0 &&
    score <= max &&
    isRecord(answers);
  if (!valid) return state;

  const next: LevelState = { stars, score, max, done: true, answers: { ...answers } };
  if (!isBetterAttempt(next, prev)) return state;
  return { ...state, levels: { ...state.levels, [level]: next } };
}

/**
 * Чистый редьюсер прогресса. Недопустимое действие возвращает тот же объект состояния.
 */
export function progressReducer(state: Progress, action: ProgressAction): Progress {
  switch (action.type) {
    case 'setConsent':
      if (state.consent === action.consent) return state;
      return { ...state, consent: action.consent };

    case 'setHeroLook':
      if (!isHeroLook(action.look) || state.hero.look === action.look) return state;
      return { ...state, hero: { ...state.hero, look: action.look } };

    case 'answerHolland': {
      const { answers } = state.holland;
      if (
        !state.consent ||
        !isRiasecKey(action.answer) ||
        answers.length >= HOLLAND_QUESTION_COUNT
      ) {
        return state;
      }
      return { ...state, holland: { answers: [...answers, action.answer] } };
    }

    case 'hollandBack':
      if (state.holland.answers.length === 0) return state;
      return { ...state, holland: { answers: state.holland.answers.slice(0, -1) } };

    // «Пройти тест заново» (`restartQuiz` прототипа): ответы теста и всё, что от них зависит, —
    // профессия, выбранная по профилю, а с ней «почему», уровни и план (как у pickProfession).
    case 'resetHolland':
      if (state.holland.answers.length === 0 && state.professionId === undefined) return state;
      return {
        ...state,
        holland: { answers: [] },
        professionId: undefined,
        why: undefined,
        levels: {},
        plan: undefined,
      };

    // Как `pick` в прототипе: другая профессия сбрасывает всё, что от неё зависит.
    case 'pickProfession':
      if (
        !isHollandComplete(state) ||
        !isKnownProfession(action.professionId) ||
        state.professionId === action.professionId
      ) {
        return state;
      }
      return {
        ...state,
        professionId: action.professionId,
        why: undefined,
        levels: {},
        plan: undefined,
      };

    case 'setWhyText':
      if (state.professionId === undefined || state.why?.text === action.text) return state;
      return { ...state, why: { ...state.why, text: action.text } };

    case 'setWhyFeedback':
      if (state.why === undefined || state.why.text.trim() === '') return state;
      return { ...state, why: { text: state.why.text, feedback: action.feedback } };

    case 'startLevel': {
      const { level } = action;
      if (!isLevelId(level) || !canEnterStage(state, level)) return state;
      // При переигрывании прошлый результат остаётся, пока новая попытка его не превзойдёт.
      const levels = state.levels[level]
        ? state.levels
        : { ...state.levels, [level]: emptyLevel() };
      if (state.stage === level && levels === state.levels) return state;
      return { ...state, stage: level, levels };
    }

    case 'completeLevel':
      return completeLevel(state, action);

    case 'goToStage':
      if (
        !isStageId(action.stage) ||
        state.stage === action.stage ||
        !canEnterStage(state, action.stage)
      ) {
        return state;
      }
      return { ...state, stage: action.stage };

    case 'setPlanDraft': {
      const skills = [...new Set(action.skills)];
      if (state.professionId === undefined || skills.length > MAX_PLAN_SKILLS) return state;
      return { ...state, plan: { ...state.plan, goal: action.goal, skills } };
    }

    case 'setPlanResult':
      if (state.plan === undefined) return state;
      return { ...state, plan: { ...state.plan, result: action.result } };

    case 'setFeedback': {
      if (action.rating !== undefined && !isRating(action.rating)) return state;
      const rating = action.rating ?? state.feedback.rating;
      const text = action.text ?? state.feedback.text;
      if (rating === state.feedback.rating && text === state.feedback.text) return state;
      return { ...state, feedback: { rating, text } };
    }

    case 'setSound':
      if (state.settings.sound === action.sound) return state;
      return { ...state, settings: { ...state.settings, sound: action.sound } };

    // Звук — настройка устройства, а не ответ игрока, поэтому переживает «Начать заново».
    case 'restart':
      return { ...initialProgress(), settings: { ...state.settings } };
  }
}
