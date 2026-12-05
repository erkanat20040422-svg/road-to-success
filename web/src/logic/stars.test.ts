import { describe, expect, it } from 'vitest';
import { average, HR_RULE, RATIO_RULE, scoreRatio, starsFor } from './stars';

describe('starsFor · ratio [0.6, 0.85]', () => {
  it.each([
    [0, 20, 1],
    [11, 20, 1], // 0.55
    [12, 20, 2], // 0.6 — ровно порог
    [3, 5, 2], // 0.6 из деления, без погрешности float
    [16, 20, 2], // 0.8
    [17, 20, 3], // 0.85 — ровно порог
    [20, 20, 3],
    [9, 9, 3],
  ])('%i из %i → %i★', (score, max, stars) => {
    expect(starsFor(RATIO_RULE, { score, max })).toBe(stars);
  });

  it('пройденный уровень — всегда 1–3★', () => {
    expect(starsFor(RATIO_RULE, { score: -5, max: 10 })).toBe(1);
    expect(starsFor(RATIO_RULE, { score: 50, max: 10 })).toBe(3);
    expect(starsFor(RATIO_RULE, { score: Number.NaN, max: 10 })).toBe(3);
  });

  it('уровень без очков (max 0) — 3★', () => {
    expect(starsFor(RATIO_RULE, { score: 0, max: 0 })).toBe(3);
  });
});

describe('starsFor · hrAverage [3.2, 4.2]', () => {
  it.each([
    [[1, 1, 1], 1],
    [[3, 3, 3.5], 1], // 3.17
    [[3.2], 2], // ровно порог
    [[3, 3, 4, 3, 3], 2], // 3.2 из среднего
    [[4, 4, 4], 2],
    [[4.2], 3], // ровно порог
    [[4, 4, 5, 4, 4], 3], // 4.2 из среднего
    [[5, 5, 5, 5, 5], 3],
  ])('%j → %i★', (hrScores, stars) => {
    expect(starsFor(HR_RULE, { score: 0, max: 0, hrScores })).toBe(stars);
  });

  it('оценки вне 1..5 прижимаются, нечисловые отбрасываются', () => {
    expect(average([0, 9])).toBe(3);
    expect(average([Number.NaN, 4])).toBe(4);
    expect(average([])).toBeUndefined();
  });

  it('без оценок HR — доля очков на шкале 1..5', () => {
    expect(starsFor(HR_RULE, { score: 0, max: 10 })).toBe(1); // 1.0
    expect(starsFor(HR_RULE, { score: 55, max: 100 })).toBe(2); // 3.2
    expect(starsFor(HR_RULE, { score: 8, max: 10 })).toBe(3); // 4.2
  });
});

describe('scoreRatio', () => {
  it('0..1 и защита от мусора', () => {
    expect(scoreRatio(1, 4)).toBe(0.25);
    expect(scoreRatio(5, 4)).toBe(1);
    expect(scoreRatio(-1, 4)).toBe(0);
    expect(scoreRatio(1, 0)).toBe(1);
    expect(scoreRatio(1, Number.POSITIVE_INFINITY)).toBe(1);
  });
});
