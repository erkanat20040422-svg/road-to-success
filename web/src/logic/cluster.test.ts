import { describe, expect, it } from 'vitest';
import { CLUSTERS } from '@/data/clusters';
import {
  clusterContent,
  clusterOf,
  clusterVars,
  companyName,
  lowerFirst,
  placeholders,
  professionsOf,
} from './cluster';

describe('clusterOf', () => {
  it('первая буква кода профессии', () => {
    expect(clusterOf('mech')).toBe('R');
    expect(clusterOf('doc')).toBe('I');
    expect(clusterOf('journ')).toBe('A');
    expect(clusterOf('hr')).toBe('S');
    expect(clusterOf('pm')).toBe('E');
    expect(clusterOf('log')).toBe('C');
  });

  it('неизвестная профессия — ошибка', () => {
    expect(() => clusterOf('astronaut')).toThrow(/astronaut/);
  });
});

describe('clusterContent', () => {
  it('контент кластера профессии', () => {
    expect(clusterContent('dev')).toBe(CLUSTERS.I);
    expect(clusterContent('acc')).toBe(CLUSTERS.C);
  });

  it('профессии одного кластера получают один контент', () => {
    expect(clusterContent('psy')).toBe(clusterContent('teach'));
  });
});

describe('professionsOf', () => {
  it('id профессий кластера в порядке professions.json', () => {
    expect(professionsOf('R')).toEqual(['mech', 'energy']);
    expect(professionsOf('I')).toEqual(['dev', 'data', 'doc']);
    expect(professionsOf('E')).toEqual(['pm', 'mkt']);
  });
});

describe('lowerFirst', () => {
  it('первая буква маленькая', () => {
    expect(lowerFirst('Инженер-механик')).toBe('инженер-механик');
    expect(lowerFirst('Программист (backend)')).toBe('программист (backend)');
    expect(lowerFirst('Журналист / контент-менеджер')).toBe('журналист / контент-менеджер');
  });

  it('аббревиатуру в начале не трогает', () => {
    expect(lowerFirst('HR-менеджер')).toBe('HR-менеджер');
    expect(lowerFirst('IT-специалист')).toBe('IT-специалист');
  });

  it('пустая строка и одна буква', () => {
    expect(lowerFirst('')).toBe('');
    expect(lowerFirst('Я')).toBe('я');
  });
});

describe('clusterVars', () => {
  it('значения подстановок для профессии', () => {
    expect(clusterVars('hr')).toEqual({
      profession: 'HR-менеджер',
      professionLower: 'HR-менеджер',
      company: CLUSTERS.S.company.name,
    });
    expect(clusterVars('doc')).toEqual({
      profession: 'Врач',
      professionLower: 'врач',
      company: CLUSTERS.I.company.name,
    });
  });
});

describe('companyName', () => {
  it('компания кластера; без профессии или с неизвестной — undefined', () => {
    expect(companyName('doc')).toBe(CLUSTERS.I.company.name);
    expect(companyName(undefined)).toBeUndefined();
    expect(companyName('nope')).toBeUndefined();
  });
});

describe('placeholders', () => {
  it('имена подстановок по порядку, с повторами и опечатками', () => {
    expect(placeholders('{company}, {profession} и {company}')).toEqual([
      'company',
      'profession',
      'company',
    ]);
    expect(placeholders('{Profession} {}')).toEqual(['Profession', '']);
    expect(placeholders('без подстановок')).toEqual([]);
  });
});
