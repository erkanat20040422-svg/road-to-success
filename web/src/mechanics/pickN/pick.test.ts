import { describe, expect, it } from 'vitest';
import type { PickOption } from '@/data/clusters/types';
import { readyForLevels } from '@/engine/testing';
import { pickScore, resolveOptions, togglePick } from './pick';

const options: PickOption[] = [
  { text: 'а', good: true, feedback: '' },
  { text: 'б', good: false, feedback: '' },
  { text: 'в', good: true, feedback: '' },
  { text: 'г', good: false, feedback: '' },
];

describe('togglePick', () => {
  it('добавляет в порядке выбора, пока выбрано меньше n', () => {
    let picked = togglePick([], 2, 2);
    picked = togglePick(picked, 0, 2);
    expect(picked).toEqual([2, 0]);
  });

  it('повторный клик снимает выбор', () => {
    expect(togglePick([2, 0], 2, 2)).toEqual([0]);
  });

  it('когда выбрано n, новый вариант не добавляется', () => {
    const full = [2, 0];
    expect(togglePick(full, 1, 2)).toBe(full);
  });
});

describe('pickScore', () => {
  it('считает удачные среди выбранных', () => {
    expect(pickScore([0, 1, 2], options)).toBe(2);
    expect(pickScore([1, 3], options)).toBe(0);
    expect(pickScore([], options)).toBe(0);
  });

  it('индекс вне списка не считается', () => {
    expect(pickScore([0, 9], options)).toBe(1);
  });
});

describe('resolveOptions', () => {
  it('список — как есть, функция — от прогресса', () => {
    const progress = readyForLevels('mech');
    expect(resolveOptions(options, progress)).toBe(options);
    expect(resolveOptions((p) => (p.professionId === 'mech' ? options : []), progress)).toBe(
      options,
    );
  });
});
