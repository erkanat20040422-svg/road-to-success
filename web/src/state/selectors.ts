import { HOLLAND_QUESTION_COUNT } from './guards';
import {
  LEVEL_IDS,
  STAGE_ORDER,
  type LevelId,
  type Progress,
  type StageId,
  type Stars,
} from './types';

export function currentStage(progress: Progress): StageId {
  return progress.stage;
}

export function isHollandComplete(progress: Progress): boolean {
  return progress.holland.answers.length === HOLLAND_QUESTION_COUNT;
}

/** Звёзды по всем пяти уровням; 0 — уровень не пройден. */
export function levelStars(progress: Progress): Record<LevelId, Stars> {
  const result: Partial<Record<LevelId, Stars>> = {};
  for (const id of LEVEL_IDS) {
    result[id] = progress.levels[id]?.stars ?? 0;
  }
  return result as Record<LevelId, Stars>;
}

/** Сумма звёзд за уровни, 0–15. */
export function totalStars(progress: Progress): number {
  return Object.values(levelStars(progress)).reduce<number>((sum, stars) => sum + stars, 0);
}

/** Этап пройден: всё, что на нём нужно сделать, сделано. Финал не завершается никогда. */
export function isStageComplete(progress: Progress, stage: StageId): boolean {
  switch (stage) {
    case 'start':
      return progress.consent;
    case 'self':
      return isHollandComplete(progress);
    case 'profession':
      return progress.professionId !== undefined && progress.why?.feedback !== undefined;
    case 'level1':
    case 'level2':
    case 'level3':
    case 'level4':
    case 'level5':
      return progress.levels[stage]?.done === true;
    case 'plan':
      return progress.plan?.result !== undefined;
    case 'final':
      return false;
  }
}

/**
 * На этап можно перейти, если есть данные, без которых он не работает.
 * Порядок уровней не навязывается: в MVP есть только уровни 1 и 5, а карта позволяет вернуться.
 */
export function canEnterStage(progress: Progress, stage: StageId): boolean {
  switch (stage) {
    case 'start':
      return true;
    case 'self':
      return progress.consent;
    case 'profession':
      return isHollandComplete(progress);
    case 'level1':
    case 'level2':
    case 'level3':
    case 'level4':
    case 'level5':
    case 'plan':
      return progress.professionId !== undefined;
    case 'final':
      return progress.plan?.result !== undefined;
  }
}

/** Первый по порядку незавершённый этап; когда пройдено всё — финал. */
export function nextIncompleteStage(progress: Progress): StageId {
  return STAGE_ORDER.find((stage) => !isStageComplete(progress, stage)) ?? 'final';
}
