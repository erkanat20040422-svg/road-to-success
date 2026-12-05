// Реестр экранов этапов: StageId → компонент. Экраны добавляют T-13 (старт), T-14 (тест),
// T-15 (профессия), T-24 (план), T-25 (финал): компонент в stages/ и строка здесь.
// Уровни сюда не пишутся — их играет LevelRunner по реестру data/levels.
import type { ComponentType } from 'react';
import { LEVELS } from '@/data/levels';
import { LEVEL_IDS, STAGE_ORDER, type StageId } from '@/state';
import { FinalScreen } from './final/FinalScreen';
import { PlanScreen } from './plan/PlanScreen';
import { ProfessionScreen } from './profession/ProfessionScreen';
import { SelfScreen } from './self/SelfScreen';
import { StartScreen } from './start/StartScreen';

/** Что получает экран этапа. Тексты, советник и зоны — как у механик (engine). */
export interface StageProps {
  stage: StageId;
  /** Этап пройден (данные уже в прогрессе): движок покажет карту. */
  onDone: () => void;
}

export type StageRegistry = Readonly<Partial<Record<StageId, ComponentType<StageProps>>>>;

export const STAGES: StageRegistry = {
  start: StartScreen,
  self: SelfScreen,
  profession: ProfessionScreen,
  plan: PlanScreen,
  final: FinalScreen,
};

/** Этапы, которые есть в игре: экраны из STAGES и уровни из LEVELS. Для карты (routeStations). */
export function implementedStages(
  stages: StageRegistry = STAGES,
  levels: Readonly<Partial<Record<StageId, unknown>>> = LEVELS,
): StageId[] {
  return STAGE_ORDER.filter((stage) =>
    (LEVEL_IDS as readonly StageId[]).includes(stage)
      ? levels[stage] !== undefined
      : stages[stage] !== undefined,
  );
}

export const IMPLEMENTED: readonly StageId[] = implementedStages();

/**
 * Этапы, в которые можно войти: в dev-сборке — все (у кого нет экрана — заглушка, чтобы пройти
 * игру насквозь), в проде — только сделанные.
 */
export function playableStages(dev: boolean = import.meta.env.DEV): readonly StageId[] {
  return dev ? STAGE_ORDER : IMPLEMENTED;
}
