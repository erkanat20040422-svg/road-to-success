// Схема прогресса игрока — docs/architecture.md, раздел «Схема данных».

export const RIASEC_KEYS = ['R', 'I', 'A', 'S', 'E', 'C'] as const;
export type RiasecKey = (typeof RIASEC_KEYS)[number];

/** Этапы игры в порядке прохождения. */
export const STAGE_ORDER = [
  'start',
  'self',
  'profession',
  'level1',
  'level2',
  'level3',
  'level4',
  'level5',
  'plan',
  'final',
] as const;
export type StageId = (typeof STAGE_ORDER)[number];

export const LEVEL_IDS = ['level1', 'level2', 'level3', 'level4', 'level5'] as const;
/** То же, что `LevelDef['id']` в архитектуре. */
export type LevelId = (typeof LEVEL_IDS)[number];

/** 0★ — уровень ещё не пройден; пройденный уровень всегда даёт 1–3★. */
export type Stars = 0 | 1 | 2 | 3;
export type EarnedStars = Exclude<Stars, 0>;
export type HeroLook = 0 | 1 | 2 | 3;
export type Rating = 0 | 1 | 2 | 3 | 4 | 5;

export interface LevelState {
  stars: Stars;
  score: number;
  max: number;
  done: boolean;
  /** Ответы по id шага. */
  answers: Record<string, unknown>;
}

export interface CareerPlan {
  steps: { period: string; title: string; actions: string[] }[];
  risks: string[];
  first_step: string;
}

export interface InterviewEval {
  scores: Record<string, number>;
  strengths: string[];
  improve: string[];
  verdict: string;
  src: 'ai' | 'rules';
}

/** Единственный источник правды о прогрессе, живёт в localStorage. */
export interface Progress {
  version: 1;
  consent: boolean;
  hero: { look: HeroLook };
  stage: StageId;
  holland: { answers: RiasecKey[] };
  professionId?: string;
  why?: { text: string; feedback?: string };
  levels: Partial<Record<LevelId, LevelState>>;
  plan?: { goal: string; skills: string[]; result?: CareerPlan };
  feedback: { rating: Rating; text: string };
  settings: { sound: boolean };
}
