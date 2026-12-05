import { describe, expect, it } from 'vitest';
import professions from '../../../../shared/professions.json';
import {
  clusterContent,
  clusterOf,
  clusterVars,
  placeholders,
  professionsOf,
} from '@/logic/cluster';
import { RIASEC_KEYS } from '@/state/types';
import { choiceFits } from '@/ui/ChoicesLayout';
import { MAIN_W_WITH_SIDE } from '@/ui/layout';
import { hasGlyph, layoutText } from '@/ui/text';
import { CLUSTERS } from './index';
import {
  ACQUAINTANCES,
  FAIR_TIME_POINTS,
  TPL_VARS,
  type ClusterContent,
  type TplVar,
} from './types';

/** Текст советника при открытом советнике: зона 224 минус рамка и поля DialogBox (T-08). */
const FEEDBACK_WIDTH = MAIN_W_WITH_SIDE - 20;
const FEEDBACK_LINES = 3;

/** Раскрывает подстановки. После слияния T-12 то же делает tpl(). */
function fill(text: string, vars: Record<TplVar, string>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? vars[key as TplVar] : match,
  );
}

/** Все строки объекта: значения, без ключей. */
function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, out);
  else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

/** Тексты, которые станут вариантами ответа: вопросы стендов и работы портфолио. */
function choiceTexts(c: ClusterContent): string[] {
  return [
    ...c.fairStands.flatMap((s) => s.questions.map((q) => q.text)),
    ...c.portfolio.map((p) => p.text),
  ];
}

/** Тексты, которые говорит советник после выбора. */
function feedbackTexts(c: ClusterContent): string[] {
  return [
    ...c.vacancies.map((v) => v.why),
    ...c.fairStands.map((s) => s.why),
    ...c.fairStands.flatMap((s) => s.questions.map((q) => q.feedback)),
    ...c.portfolio.map((p) => p.feedback),
  ];
}

/** Подсказки графа знакомых (ур. 2): тот же лимит, что у фидбека. */
function hintTexts(c: ClusterContent): string[] {
  return [...Object.values(c.bridge.hints), c.bridge.middle.hint, c.bridge.specialist.hint];
}

const clusters = RIASEC_KEYS.map((key) => [key, CLUSTERS[key]] as const);

describe('профессии и кластеры', () => {
  it.each(professions.map((p) => [p.id, p.code[0]] as const))(
    'у профессии %s есть кластер %s',
    (id, first) => {
      expect(clusterOf(id)).toBe(first);
      expect(clusterContent(id).cluster).toBe(first);
    },
  );

  it('в каждом кластере есть хотя бы одна профессия', () => {
    for (const key of RIASEC_KEYS) expect(professionsOf(key).length).toBeGreaterThan(0);
  });

  it('организации у кластеров разные', () => {
    const names = clusters.map(([, c]) => c.company.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('имена людей в цепочках не повторяются', () => {
    const names = clusters.flatMap(([, c]) => [c.bridge.middle.name, c.bridge.specialist.name]);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe.each(clusters)('кластер %s', (key, c) => {
  const ids = professionsOf(key);

  it('ключ совпадает с полем cluster', () => {
    expect(c.cluster).toBe(key);
  });

  it('полный набор: 3 вакансии, 4 стенда (2 релевантных), 6 работ (3 удачные)', () => {
    expect(c.vacancies).toHaveLength(3);
    expect(c.fairStands).toHaveLength(4);
    expect(c.fairStands.filter((s) => s.relevant)).toHaveLength(2);
    expect(c.portfolio).toHaveLength(6);
    expect(c.portfolio.filter((p) => p.good)).toHaveLength(3);
  });

  it('вакансии из трёх разных источников: сайт, газета, телеграм', () => {
    expect(new Set(c.vacancies.map((v) => v.source))).toEqual(
      new Set(['site', 'paper', 'telegram']),
    );
  });

  it('стенды: 3 вопроса, из них 1–2 удачных; на оба релевантных хватает времени', () => {
    for (const stand of c.fairStands) {
      expect(stand.questions).toHaveLength(3);
      const good = stand.questions.filter((q) => q.good).length;
      expect(good).toBeGreaterThanOrEqual(1);
      expect(good).toBeLessThanOrEqual(2);
    }
    const relevantCost = c.fairStands.filter((s) => s.relevant).reduce((sum, s) => sum + s.cost, 0);
    expect(relevantCost).toBeLessThanOrEqual(FAIR_TIME_POINTS);
  });

  it('мост: у всех четырёх знакомых есть подсказка', () => {
    expect(Object.keys(c.bridge.hints).sort()).toEqual([...ACQUAINTANCES].sort());
    expect(ACQUAINTANCES).toContain(c.bridge.via);
  });

  it('подстановки только из списка, в названии организации их нет', () => {
    const used = collectStrings(c).flatMap(placeholders);
    for (const name of used) expect(TPL_VARS).toContain(name);
    expect(placeholders(c.company.name)).toEqual([]);
  });

  it('название организации в «ёлочках»', () => {
    expect(c.company.name).toMatch(/^«[^«»]+»$/);
  });

  it.each(ids)('все символы есть в шрифте (%s)', (id) => {
    const text = fill(collectStrings(c).join('\n'), clusterVars(id));
    const missing = [...new Set(Array.from(text))].filter((ch) => ch !== '\n' && !hasGlyph(ch));
    expect(missing).toEqual([]);
  });

  it.each(ids)('варианты ответа ≤ 2 строк при ширине 224 (%s)', (id) => {
    const vars = clusterVars(id);
    const tooLong = choiceTexts(c)
      .map((text) => fill(text, vars))
      .filter((text) => !choiceFits(text));
    expect(tooLong).toEqual([]);
  });

  it.each(ids)('фидбек и подсказки ≤ 3 строк при ширине 204 (%s)', (id) => {
    const vars = clusterVars(id);
    const tooLong = [...feedbackTexts(c), ...hintTexts(c)]
      .map((text) => fill(text, vars))
      .filter((text) => layoutText(text, FEEDBACK_WIDTH).length > FEEDBACK_LINES);
    expect(tooLong).toEqual([]);
  });

  it('без ₸, сумм, процентов; ссылки только enbek.kz и hh.kz', () => {
    const text = collectStrings(c).join('\n');
    expect(text).not.toMatch(/₸/);
    expect(text).not.toMatch(/\d[\d\s]*(тенге|тг|тыс|млн)/i);
    expect(text).not.toMatch(/%/);
    const domains = text.match(/[a-z0-9-]+\.(kz|ru|com|org|net|io|me)\b/gi) ?? [];
    for (const domain of domains) expect(['enbek.kz', 'hh.kz']).toContain(domain);
  });

  it('нет слов, где латиница смешана с кириллицей (опечатки раскладки)', () => {
    const text = collectStrings(c).join(' ');
    const mixed = text.match(/[а-яё]+[a-z]+[а-яё]*|[a-z]+[а-яё]+[a-z]*/gi) ?? [];
    expect(mixed).toEqual([]);
  });
});
