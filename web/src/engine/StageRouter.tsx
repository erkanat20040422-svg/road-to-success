// StageRouter — экран этапа progress.stage или карта. Этапы — из реестра stages/registry.ts,
// уровни — LevelRunner по реестру data/levels. Нет экрана — заглушка (dev) или карта (прод).
import { useMemo } from 'react';
import { LEVELS, type LevelRegistry } from '@/data/levels';
import { isLevelStage, stageName } from '@/data/stages';
import { uiGame } from '@/data/uiGame';
import { companyName } from '@/logic/cluster';
import type { RouteStageId } from '@/logic/route';
import { STAGES, implementedStages, type StageRegistry } from '@/stages/registry';
import { StageStub } from '@/stages/StageStub';
import { isStageComplete, STAGE_ORDER, useProgress, type Progress, type StageId } from '@/state';
import { useTopBar } from './chrome';
import { LevelRunner } from './LevelRunner';
import { MapScreen } from './MapScreen';
import { ZONE_PRIORITY } from './Zones';

/** Что на экране: этап progress.stage или карта (from — откуда идёт герой). */
export type GameView = { kind: 'stage' } | { kind: 'map'; from?: RouteStageId };

function routeFrom(stage: StageId): RouteStageId | undefined {
  return stage === 'start' ? undefined : stage;
}

/**
 * Вход в игру: экран этапа progress.stage. Если он уже пройден (игрок закрыл вкладку на карте
 * или на итоге уровня) — карта, как после этапа. Финал не проходится: всегда экран.
 */
export function initialView(progress: Progress): GameView {
  const { stage } = progress;
  return isStageComplete(progress, stage)
    ? { kind: 'map', from: routeFrom(stage) }
    : { kind: 'stage' };
}

export interface StageRouterProps {
  view: GameView;
  onView: (view: GameView) => void;
  /** Реестры и сборка — для тестов; по умолчанию игровые. */
  stages?: StageRegistry;
  levels?: LevelRegistry;
  /** dev-сборка: этапы без экрана — заглушки. */
  dev?: boolean;
  /** Значение {company}; по умолчанию — компания кластера профессии игрока (T-23). */
  company?: string;
}

export function StageRouter({
  view,
  onView,
  stages = STAGES,
  levels = LEVELS,
  dev = import.meta.env.DEV,
  company: companyProp,
}: StageRouterProps) {
  const { progress, dispatch } = useProgress();
  const company = companyProp ?? companyName(progress.professionId);
  const playable = useMemo<readonly StageId[]>(
    () => (dev ? STAGE_ORDER : implementedStages(stages, levels)),
    [dev, stages, levels],
  );
  const { stage } = progress;
  const onMap = view.kind === 'map' || !playable.includes(stage);
  // Запасной заголовок: экран этапа или уровень ставят свой.
  useTopBar({ title: onMap ? uiGame.map.title : stageName(stage) }, ZONE_PRIORITY.fallback);

  if (onMap) {
    return (
      <MapScreen
        from={view.kind === 'map' ? view.from : undefined}
        playable={playable}
        onGo={(target) => {
          dispatch({ type: 'goToStage', stage: target });
          onView({ kind: 'stage' });
        }}
      />
    );
  }

  const done = () => {
    onView({ kind: 'map', from: routeFrom(stage) });
  };
  if (isLevelStage(stage)) {
    const def = levels[stage];
    if (def) return <LevelRunner key={stage} def={def} company={company} onDone={done} />;
  } else {
    const Screen = stages[stage];
    if (Screen) return <Screen key={stage} stage={stage} onDone={done} />;
  }
  return <StageStub key={stage} stage={stage} onDone={done} />;
}
