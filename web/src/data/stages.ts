// Названия этапов и уровней — единственное место (решение T-09 в docs/architecture.md).
// TopBar, карта маршрута, заставка и итог уровня берут их отсюда; LevelDef в T-12 тоже.
import type { LevelId, StageId } from '@/state';

export interface StageText {
  /** Полное название: TopBar и доступные имена. У уровня — без «Уровень N». */
  title: string;
  /** Короткая подпись на карте маршрута (у уровня — номер в плитке станции). */
  short: string;
}

export interface LevelText extends StageText {
  /** Номер уровня 1–5. */
  n: 1 | 2 | 3 | 4 | 5;
  /** Тема из ТЗ, для заставки уровня. */
  topic: string;
}

/** Уровни «Технологий трудоустройства» по ТЗ. */
export const levelTexts: Record<LevelId, LevelText> = {
  level1: { n: 1, title: 'Первый контакт', short: '1', topic: 'Деловой контакт с работодателем' },
  level2: {
    n: 2,
    title: 'Сеть связей',
    short: '2',
    topic: 'Нетворкинг и информационное интервью',
  },
  level3: {
    n: 3,
    title: 'Охота за вакансиями',
    short: '3',
    topic: 'Интернет, издания о работе, ярмарка вакансий',
  },
  level4: { n: 4, title: 'Резюме', short: '4', topic: 'Виды резюме' },
  level5: {
    n: 5,
    title: 'Большой день',
    short: '5',
    topic: 'Самопрезентация, портфолио, собеседование',
  },
};

/** Число уровней: «Уровень 3 из 5». */
export const LEVEL_TOTAL = 5;

/** Все этапы из таблицы «Структура игры» в ТЗ. */
export const stageTexts: Record<StageId, StageText> = {
  start: { title: 'Старт', short: 'Старт' },
  self: { title: 'Познай себя', short: 'Тест' },
  profession: { title: 'Выбор профессии', short: 'Проф.' },
  ...levelTexts,
  plan: { title: 'План карьеры', short: 'План' },
  final: { title: 'Финал', short: 'Финал' },
};

const LEVEL_SEPARATOR = ' · ';

/** «Уровень 2» */
export function levelLabel(level: LevelId): string {
  return `Уровень ${String(levelTexts[level].n)}`;
}

/** «Уровень 2 · Сеть связей» */
export function levelName(level: LevelId): string {
  return `${levelLabel(level)}${LEVEL_SEPARATOR}${levelTexts[level].title}`;
}

export function isLevelStage(stage: StageId): stage is LevelId {
  return Object.hasOwn(levelTexts, stage);
}

/** Полное имя этапа: у уровня «Уровень 2 · Сеть связей», у остальных — название. */
export function stageName(stage: StageId): string {
  return isLevelStage(stage) ? levelName(stage) : stageTexts[stage].title;
}
