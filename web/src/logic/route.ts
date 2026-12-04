// Карта маршрута: какие станции пройдены, какая следующая, какие закрыты или ещё не сделаны.
// Чистые функции без DOM; RouteMap только рисует результат.
import {
  isStageComplete,
  LEVEL_IDS,
  levelStars,
  STAGE_ORDER,
  type LevelId,
  type Progress,
  type StageId,
  type Stars,
} from '@/state';

/** Этапы на карте: все, кроме «Старта». */
export type RouteStageId = Exclude<StageId, 'start'>;

export const ROUTE_STAGES = STAGE_ORDER.filter((stage): stage is RouteStageId => stage !== 'start');

/**
 * done — пройдена, горит; current — следующая, туда идёт герой; locked — ещё закрыта;
 * soon — этапа ещё нет в игре (в MVP — уровни 2–4), его пропускают.
 */
export type StationStatus = 'done' | 'current' | 'locked' | 'soon';

export interface Station {
  stage: RouteStageId;
  status: StationStatus;
  /** Звёзды уровня (лучшая попытка); у этапов без звёзд и непройденных уровней — 0. */
  stars: Stars;
}

function isLevel(stage: StageId): stage is LevelId {
  return (LEVEL_IDS as readonly StageId[]).includes(stage);
}

/** Станцию можно выбрать: пройденную (переиграть) и одну следующую. */
export function isAvailable(station: Station): boolean {
  return station.status === 'done' || station.status === 'current';
}

/**
 * Статусы 9 станций по порядку STAGE_ORDER. Доступны пройденные и одна следующая —
 * первая незавершённая из реализованных. Этапы не из implemented — «скоро» и пропускаются.
 */
export function routeStations(progress: Progress, implemented: readonly StageId[]): Station[] {
  const ready = new Set<StageId>(implemented);
  const stars = levelStars(progress);
  let currentFound = false;

  return ROUTE_STAGES.map((stage): Station => {
    if (!ready.has(stage)) return { stage, status: 'soon', stars: 0 };
    if (isStageComplete(progress, stage)) {
      return { stage, status: 'done', stars: isLevel(stage) ? stars[stage] : 0 };
    }
    if (currentFound) return { stage, status: 'locked', stars: 0 };
    currentFound = true;
    return { stage, status: 'current', stars: 0 };
  });
}

/** Станция, у которой стоит герой: следующая, а если её нет — последняя пройденная. */
export function heroStation(stations: readonly Station[]): RouteStageId | undefined {
  const current = stations.find((s) => s.status === 'current');
  if (current) return current.stage;
  const done = stations.filter((s) => s.status === 'done');
  return done.at(-1)?.stage;
}

/** Подряд идущие станции «скоро» [первый, последний индекс]: подпись «скоро» одна на группу. */
export function soonRuns(stations: readonly Station[]): [number, number][] {
  const runs: [number, number][] = [];
  stations.forEach((station, i) => {
    if (station.status !== 'soon') return;
    const last = runs.at(-1);
    if (last?.[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  });
  return runs;
}
