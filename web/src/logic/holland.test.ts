import { describe, expect, it } from 'vitest';
import professions from '../../../shared/professions.json';
import type { RiasecKey } from '@/state/types';
import { code, counts, HOLLAND_TYPES, matches } from './holland';

const answers = (s: string) => s.split('') as RiasecKey[];

describe('counts', () => {
  it('считает ответы каждого типа', () => {
    expect(counts(answers('RIRSEC'))).toEqual({ R: 2, I: 1, A: 0, S: 1, E: 1, C: 1 });
  });

  it('без ответов — нули', () => {
    expect(counts([])).toEqual({ R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 });
  });

  it('все ответы одного типа', () => {
    expect(counts(answers('CCCCCC'))).toEqual({ R: 0, I: 0, A: 0, S: 0, E: 0, C: 6 });
  });
});

describe('code', () => {
  it('две буквы с наибольшим числом ответов', () => {
    expect(code(answers('SSAEEE'))).toEqual(['E', 'S']);
  });

  it('при равенстве второго места — порядок RIASEC', () => {
    expect(code(answers('RIRSEC'))).toEqual(['R', 'I']);
    expect(code(answers('CCSSEA'))).toEqual(['S', 'C']);
  });

  it('при равенстве первого места — тоже порядок RIASEC', () => {
    expect(code(answers('CCEEAR'))).toEqual(['E', 'C']);
    expect(code(answers('RIASEC'))).toEqual(['R', 'I']);
  });

  it('все ответы одного типа: вторая буква — первая по RIASEC из оставшихся', () => {
    expect(code(answers('CCCCCC'))).toEqual(['C', 'R']);
    expect(code(answers('RRRRRR'))).toEqual(['R', 'I']);
  });

  it('без ответов — RI, как в прототипе', () => {
    expect(code([])).toEqual(['R', 'I']);
  });
});

describe('matches', () => {
  it('процент и порядок как в прототипе', () => {
    // R2 I1 A0 S1 E1 C1: лучший счёт 2×2 + 1 = 5
    const result = matches(answers('RIRSEC'), professions).map(
      (m) => `${m.profession.id} ${String(m.percent)}`,
    );
    expect(result).toEqual([
      'mech 100', // R, I: 2×2 + 1 = 5
      'energy 100', // R, C: 2×2 + 1
      'dev 80', // I, R: 2×1 + 2 = 4
      'data 60', // I, C: 2×1 + 1 = 3
      'doc 60',
      'psy 60',
      'hr 60',
      'pm 60',
      'acc 60',
      'log 60',
      'arch 40', // A, R: 0 + 2
      'teach 40', // S, A: 2×1 + 0
      'mkt 40',
      'design 20', // A, E: 0 + 1
      'journ 20',
    ]);
  });

  it('при равных процентах — порядок списка профессий', () => {
    const ids = matches(answers('RIASEC'), professions).map((m) => m.profession.id);
    expect(ids).toEqual(professions.map((p) => p.id));
  });

  it('без ответов — у всех 0, порядок списка', () => {
    const result = matches([], professions);
    expect(result.every((m) => m.percent === 0)).toBe(true);
    expect(result.map((m) => m.profession.id)).toEqual(professions.map((p) => p.id));
  });

  it('все ответы одного типа: 100 только у профессий с этой первой буквой', () => {
    const result = matches(answers('SSSSSS'), professions);
    // лучший счёт 2×6 + 0 = 12
    expect(result.slice(0, 3).map((m) => [m.profession.id, m.percent])).toEqual([
      ['psy', 100],
      ['teach', 100],
      ['hr', 100],
    ]);
    expect(result.find((m) => m.profession.id === 'doc')?.percent).toBe(50);
    expect(result.at(-1)?.percent).toBe(0);
  });

  it('не больше 100 и не меньше 0', () => {
    for (const a of ['RRRRRI', 'IIIRRR', 'AESAES', 'CCCCCE']) {
      for (const m of matches(answers(a), professions)) {
        expect(m.percent).toBeGreaterThanOrEqual(0);
        expect(m.percent).toBeLessThanOrEqual(100);
      }
    }
  });

  it('неизвестная буква в коде профессии считается как 0 ответов', () => {
    // X → 0, R вторая: 6 из 12
    expect(matches(answers('RRRRRR'), [{ code: ['X', 'R'] }])[0]?.percent).toBe(50);
  });
});

describe('HOLLAND_TYPES', () => {
  it('все 6 типов с названием и описанием', () => {
    expect(Object.keys(HOLLAND_TYPES)).toEqual(['R', 'I', 'A', 'S', 'E', 'C']);
    expect(HOLLAND_TYPES.R.name).toBe('Реалистический');
  });
});
