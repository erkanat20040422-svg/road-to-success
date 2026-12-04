import { describe, expect, it } from 'vitest';
import { initialProgress, STAGE_ORDER, type Progress, type StageId } from '@/state';
import {
  consented,
  finished,
  levelResult,
  quizDone,
  run,
  SAMPLE_PLAN,
  withProfession,
} from '@/state/testing';
import {
  heroStation,
  isAvailable,
  ROUTE_STAGES,
  routeStations,
  soonRuns,
  type Station,
  type StationStatus,
} from './route';

const ALL: readonly StageId[] = STAGE_ORDER;
/** MVP: из уровней есть только 1 и 5. */
const MVP: readonly StageId[] = STAGE_ORDER.filter(
  (s) => s !== 'level2' && s !== 'level3' && s !== 'level4',
);

function statuses(stations: Station[]): Record<string, StationStatus> {
  return Object.fromEntries(stations.map((s) => [s.stage, s.status]));
}

/** Профессия выбрана и «почему» с отзывом — этап «Выбор профессии» пройден. */
function professionDone(): Progress {
  return run(
    [
      { type: 'setWhyText', text: 'Люблю разбираться в сложных задачах' },
      { type: 'setWhyFeedback', feedback: 'Хорошо' },
    ],
    withProfession(),
  );
}

describe('routeStations', () => {
  it('9 станций без «Старта», по порядку STAGE_ORDER', () => {
    const stations = routeStations(consented(), ALL);
    expect(stations.map((s) => s.stage)).toEqual(STAGE_ORDER.slice(1));
    expect(ROUTE_STAGES).toHaveLength(9);
  });

  it('новая игра (после «Старта»): «Познай себя» — следующая, остальное закрыто', () => {
    const stations = routeStations(consented(), ALL);
    expect(statuses(stations)).toEqual({
      self: 'current',
      profession: 'locked',
      level1: 'locked',
      level2: 'locked',
      level3: 'locked',
      level4: 'locked',
      level5: 'locked',
      plan: 'locked',
      final: 'locked',
    });
    expect(stations.every((s) => s.stars === 0)).toBe(true);
    expect(heroStation(stations)).toBe('self');
  });

  it('до согласия тоже одна следующая — первая станция', () => {
    expect(heroStation(routeStations(initialProgress(), ALL))).toBe('self');
  });

  it('середина: пройденные горят со звёздами, одна следующая', () => {
    const progress = run(
      [
        { type: 'startLevel', level: 'level1' },
        levelResult('level1', 3),
        { type: 'startLevel', level: 'level2' },
        levelResult('level2', 2),
      ],
      professionDone(),
    );
    const stations = routeStations(progress, ALL);
    expect(statuses(stations)).toEqual({
      self: 'done',
      profession: 'done',
      level1: 'done',
      level2: 'done',
      level3: 'current',
      level4: 'locked',
      level5: 'locked',
      plan: 'locked',
      final: 'locked',
    });
    expect(stations.map((s) => s.stars)).toEqual([0, 0, 3, 2, 0, 0, 0, 0, 0]);
    expect(stations.filter(isAvailable).map((s) => s.stage)).toEqual([
      'self',
      'profession',
      'level1',
      'level2',
      'level3',
    ]);
  });

  it('уровень начат, но не завершён — он и есть следующая станция', () => {
    const progress = run([{ type: 'startLevel', level: 'level1' }], professionDone());
    expect(statuses(routeStations(progress, ALL)).level1).toBe('current');
  });

  it('всё пройдено: все станции горят, следующая — финал', () => {
    const stations = routeStations(finished(), ALL);
    expect(stations.map((s) => s.status)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'done',
      'done',
      'done',
      'done',
      'current',
    ]);
    expect(stations.slice(2, 7).map((s) => s.stars)).toEqual([2, 2, 2, 2, 2]);
    expect(heroStation(stations)).toBe('final');
  });

  it('только уровни 1 и 5: 2–4 «скоро» и пропускаются при выборе следующей', () => {
    const afterLevel1 = run(
      [{ type: 'startLevel', level: 'level1' }, levelResult('level1', 2)],
      professionDone(),
    );
    const stations = routeStations(afterLevel1, MVP);
    expect(statuses(stations)).toEqual({
      self: 'done',
      profession: 'done',
      level1: 'done',
      level2: 'soon',
      level3: 'soon',
      level4: 'soon',
      level5: 'current',
      plan: 'locked',
      final: 'locked',
    });
    expect(stations.filter(isAvailable)).not.toContainEqual(
      expect.objectContaining({ status: 'soon' }),
    );
    expect(soonRuns(stations)).toEqual([[3, 5]]);
  });

  it('только уровни 1 и 5: после пятого следующая — план, затем финал', () => {
    const afterLevel5 = run(
      [
        { type: 'startLevel', level: 'level1' },
        levelResult('level1', 2),
        { type: 'startLevel', level: 'level5' },
        levelResult('level5', 1),
      ],
      professionDone(),
    );
    expect(statuses(routeStations(afterLevel5, MVP)).plan).toBe('current');

    const planned = run(
      [
        { type: 'setPlanDraft', goal: 'Цель', skills: [] },
        { type: 'setPlanResult', result: SAMPLE_PLAN },
      ],
      afterLevel5,
    );
    const stations = routeStations(planned, MVP);
    expect(statuses(stations).plan).toBe('done');
    expect(statuses(stations).final).toBe('current');
  });

  it('переигрывание пройденного: станция остаётся пройденной с лучшими звёздами', () => {
    const played = run(
      [{ type: 'startLevel', level: 'level1' }, levelResult('level1', 3)],
      professionDone(),
    );
    const replaying = run([{ type: 'startLevel', level: 'level1' }], played);
    const replayed = run([levelResult('level1', 1)], replaying);

    for (const progress of [replaying, replayed]) {
      const stations = routeStations(progress, ALL);
      expect(stations[2]).toEqual({ stage: 'level1', status: 'done', stars: 3 });
      expect(statuses(stations).level2).toBe('current');
    }
  });

  it('пройденный, но не реализованный этап — всё равно «скоро»', () => {
    const stations = routeStations(finished(), MVP);
    expect(stations.find((s) => s.stage === 'level3')).toEqual({
      stage: 'level3',
      status: 'soon',
      stars: 0,
    });
  });

  it('тест Холланда пройден — следующая «Выбор профессии»', () => {
    expect(heroStation(routeStations(quizDone(), ALL))).toBe('profession');
  });
});

describe('heroStation', () => {
  it('нет следующей — последняя пройденная', () => {
    const stations = routeStations(
      finished(),
      STAGE_ORDER.filter((s) => s !== 'final'),
    );
    expect(stations.some((s) => s.status === 'current')).toBe(false);
    expect(heroStation(stations)).toBe('plan');
  });

  it('ничего не доступно — undefined', () => {
    expect(heroStation(routeStations(consented(), []))).toBeUndefined();
  });
});

describe('soonRuns', () => {
  it('группирует подряд идущие «скоро»', () => {
    const stations = routeStations(
      consented(),
      STAGE_ORDER.filter((s) => !['profession', 'level2', 'level3', 'final'].includes(s)),
    );
    expect(soonRuns(stations)).toEqual([
      [1, 1],
      [3, 4],
      [8, 8],
    ]);
  });
});
