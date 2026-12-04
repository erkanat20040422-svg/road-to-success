// Геометрия карты маршрута в логических px. Чистые функции — их проверяет RouteMapLayout.test.ts.
import { LEVEL_IDS, type StageId } from '@/state';

/** Центр крайней станции от края карты: подпись «Финал» (29 px) влезает целиком. */
export const ROUTE_MARGIN = 14;

/**
 * Между двумя уровнями (номер в плитке, табличка звёзд 19 px) — шаг 1; рядом с подписью — 4/3.
 * При ширине 224 это ровно 21 и 28 px: таблички не слипаются, «План» и «Финал» не наезжают.
 */
const GAP_LEVELS = 1;
const GAP_LABEL = 4 / 3;

/** Скорость героя на карте: мс на логический px и не дольше этого на весь путь. */
export const WALK_MS_PER_PX = 6;
export const WALK_MAX_MS = 1800;

function isLevel(stage: StageId): boolean {
  return (LEVEL_IDS as readonly StageId[]).includes(stage);
}

/**
 * Центры станций по x (целые логические px) для карты шириной width.
 * Уровни стоят плотнее, этапы с подписью под плиткой — шире: при ширине 224 подписи не наезжают.
 */
export function stationXs(stages: readonly StageId[], width: number): number[] {
  if (stages.length === 0) return [];
  if (stages.length === 1) return [Math.round(width / 2)];
  const gaps = stages
    .slice(1)
    .map((stage, i) => (isLevel(stage) && isLevel(stages[i] ?? stage) ? GAP_LEVELS : GAP_LABEL));
  const total = gaps.reduce((sum, g) => sum + g, 0);
  const unit = (width - 2 * ROUTE_MARGIN) / total;
  let acc = 0;
  return [
    ROUTE_MARGIN,
    ...gaps.map((g) => {
      acc += g;
      return Math.round(ROUTE_MARGIN + acc * unit);
    }),
  ];
}

/** Длительность и число шагов (по 1 логическому px) перехода героя от x0 к x1. */
export function walkTiming(x0: number, x1: number): { ms: number; steps: number } {
  const distance = Math.abs(x1 - x0);
  return { ms: Math.min(WALK_MAX_MS, distance * WALK_MS_PER_PX), steps: Math.max(1, distance) };
}
