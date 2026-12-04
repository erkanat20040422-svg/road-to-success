// Проверки значений во время выполнения: для действий редьюсера и для данных из localStorage.
import holland from '../../../shared/holland.json';
import professions from '../../../shared/professions.json';
import {
  LEVEL_IDS,
  RIASEC_KEYS,
  STAGE_ORDER,
  type EarnedStars,
  type HeroLook,
  type LevelId,
  type Rating,
  type RiasecKey,
  type StageId,
  type Stars,
} from './types';

/** Сколько вопросов в тесте Холланда. */
export const HOLLAND_QUESTION_COUNT = holland.questions.length;
/** Сколько навыков можно выбрать в плане карьеры. */
export const MAX_PLAN_SKILLS = 4;

const professionIds: ReadonlySet<string> = new Set(professions.map((p) => p.id));

export function isKnownProfession(value: unknown): value is string {
  return typeof value === 'string' && professionIds.has(value);
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

export const isRiasecKey = (value: unknown): value is RiasecKey => isOneOf(RIASEC_KEYS, value);
export const isStageId = (value: unknown): value is StageId => isOneOf(STAGE_ORDER, value);
export const isLevelId = (value: unknown): value is LevelId => isOneOf(LEVEL_IDS, value);

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export const isStars = (value: unknown): value is Stars => isIntInRange(value, 0, 3);
export const isEarnedStars = (value: unknown): value is EarnedStars => isIntInRange(value, 1, 3);
export const isHeroLook = (value: unknown): value is HeroLook => isIntInRange(value, 0, 3);
export const isRating = (value: unknown): value is Rating => isIntInRange(value, 0, 5);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
