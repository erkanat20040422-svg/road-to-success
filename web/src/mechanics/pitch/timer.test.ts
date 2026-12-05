import { describe, expect, it } from 'vitest';
import { clock, floorAt } from './timer';

describe('floorAt', () => {
  it('лифт едет равномерно от первого этажа к последнему', () => {
    expect(floorAt(0, 60, [1, 12])).toBe(1);
    expect(floorAt(30, 60, [1, 12])).toBe(6);
    expect(floorAt(59, 60, [1, 12])).toBe(11);
    expect(floorAt(60, 60, [1, 12])).toBe(12);
  });

  it('за пределами времени — крайние этажи', () => {
    expect(floorAt(-5, 60, [1, 12])).toBe(1);
    expect(floorAt(90, 60, [1, 12])).toBe(12);
    expect(floorAt(0, 0, [1, 12])).toBe(12);
  });
});

describe('clock', () => {
  it('м:сс', () => {
    expect(clock(60)).toBe('1:00');
    expect(clock(59)).toBe('0:59');
    expect(clock(9)).toBe('0:09');
    expect(clock(0)).toBe('0:00');
    expect(clock(-3)).toBe('0:00');
  });
});
