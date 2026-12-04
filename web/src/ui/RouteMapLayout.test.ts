import { describe, expect, it } from 'vitest';
import { ROUTE_STAGES } from '@/logic/route';
import { ROUTE_MARGIN, stationXs, walkTiming, WALK_MAX_MS } from './RouteMapLayout';

describe('stationXs', () => {
  it.each([320, 224])('ширина %i: целые x, по возрастанию, крайние на отступе', (width) => {
    const xs = stationXs(ROUTE_STAGES, width);
    expect(xs).toHaveLength(9);
    expect(xs.every(Number.isInteger)).toBe(true);
    expect(xs[0]).toBe(ROUTE_MARGIN);
    expect(xs.at(-1)).toBe(width - ROUTE_MARGIN);
    for (let i = 1; i < xs.length; i += 1) expect(xs[i]).toBeGreaterThan(xs[i - 1] ?? 0);
  });

  it('при 224 уровни через 21 px (табличка звёзд 19), этапы с подписью — через 28', () => {
    const xs = stationXs(ROUTE_STAGES, 224);
    expect(xs).toEqual([14, 42, 70, 91, 112, 133, 154, 182, 210]);
    const gaps = xs.slice(1).map((x, i) => x - (xs[i] ?? 0));
    // self→profession, profession→level1, 4 промежутка между уровнями, level5→plan, plan→final
    expect(gaps).toEqual([28, 28, 21, 21, 21, 21, 28, 28]);
  });

  it('пусто и одна станция', () => {
    expect(stationXs([], 320)).toEqual([]);
    expect(stationXs(['level1'], 320)).toEqual([160]);
  });
});

describe('walkTiming', () => {
  it('шаг — 1 логический px, длительность с потолком', () => {
    expect(walkTiming(16, 66)).toEqual({ ms: 300, steps: 50 });
    expect(walkTiming(66, 16)).toEqual({ ms: 300, steps: 50 });
    expect(walkTiming(0, 1000).ms).toBe(WALK_MAX_MS);
    expect(walkTiming(5, 5).steps).toBe(1);
  });
});
