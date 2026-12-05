// Тест Холланда: баллы, код из двух букв и совпадение с профессиями.
// Перенос counts(), code(), matches() из reference/prototype.html, правила те же.
// Чистые функции: ответы теста — Progress.holland.answers, профессии — shared/professions.json.
import holland from '../../../shared/holland.json';
import { RIASEC_KEYS, type RiasecKey } from '@/state/types';

/** Сколько ответов каждого типа. */
export type HollandCounts = Record<RiasecKey, number>;

/** Код Холланда: два ведущих типа. */
export type HollandCode = readonly [RiasecKey, RiasecKey];

export interface HollandType {
  /** «Реалистический» */
  name: string;
  /** «практик: техника, работа руками, осязаемый результат» */
  desc: string;
}

/** Названия и описания типов из shared/holland.json. */
export const HOLLAND_TYPES: Readonly<Record<RiasecKey, HollandType>> = holland.types;

/** Профессия для подбора: нужен только её код (`code` в shared/professions.json). */
export interface HollandCoded {
  code: readonly string[];
}

export interface HollandMatch<P> {
  profession: P;
  /** Совпадение с интересами игрока, 0–100. */
  percent: number;
}

/** Баллы по типам в порядке R, I, A, S, E, C. */
export function counts(answers: readonly RiasecKey[]): HollandCounts {
  const result: HollandCounts = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  for (const key of answers) result[key] += 1;
  return result;
}

/** Две буквы с наибольшим числом ответов; при равенстве — в порядке RIASEC (как в прототипе). */
export function code(answers: readonly RiasecKey[]): HollandCode {
  const c = counts(answers);
  const [first = 'R', second = 'I'] = [...RIASEC_KEYS].sort(
    (a, b) => c[b] - c[a] || RIASEC_KEYS.indexOf(a) - RIASEC_KEYS.indexOf(b),
  );
  return [first, second];
}

function countOf(c: HollandCounts, key: string | undefined): number {
  return key !== undefined && key in c ? c[key as RiasecKey] : 0;
}

/**
 * Совпадение профессий с ответами, лучшие первыми (как в прототипе): первая буква кода профессии
 * весит 2, вторая 1, делим на лучший возможный счёт `2 × max + второй max`. При равных процентах
 * порядок как в списке профессий (сортировка устойчивая).
 */
export function matches<P extends HollandCoded>(
  answers: readonly RiasecKey[],
  professions: readonly P[],
): HollandMatch<P>[] {
  const c = counts(answers);
  const [top = 0, next = 0] = Object.values(c).sort((a, b) => b - a);
  const best = 2 * top + next || 1;
  return professions
    .map((profession) => {
      const score = 2 * countOf(c, profession.code[0]) + countOf(c, profession.code[1]);
      return { profession, percent: Math.min(100, Math.round((100 * score) / best)) };
    })
    .sort((a, b) => b.percent - a.percent);
}
