// Звёзды за уровень — docs/architecture.md, «Звёзды по уровням».
// Пройденный уровень всегда даёт 1–3★: 0★ значит «ещё не пройден» (решение в «Принятых решениях»).
import type { EarnedStars } from '@/state';

/**
 * ratio — доля очков score / max: ≥ t2 → 3★, ≥ t1 → 2★, иначе 1★.
 * hrAverage — средняя оценка HR 1..5 (уровень 5): те же пороги на среднем.
 */
export type StarRule =
  | { kind: 'ratio'; thresholds: readonly [number, number] }
  | { kind: 'hrAverage'; thresholds: readonly [number, number] };

/** Итог попытки: очки шагов и механик; для hrAverage — ещё оценки HR. */
export interface StarResult {
  score: number;
  max: number;
  /** Оценки HR 1..5 (уровень 5). Пусто — считаем по доле очков, переведённой в 1..5. */
  hrScores?: readonly number[];
}

/** Правило по умолчанию для уровней 1–4. */
export const RATIO_RULE: StarRule = { kind: 'ratio', thresholds: [0.6, 0.85] };
/** Правило уровня 5. */
export const HR_RULE: StarRule = { kind: 'hrAverage', thresholds: [3.2, 4.2] };

/** Погрешность сравнения с порогом: 0.6 * 5 / 5 не должно дать 0.5999…. */
const EPS = 1e-9;

function byThresholds(value: number, [t1, t2]: readonly [number, number]): EarnedStars {
  if (value + EPS >= t2) return 3;
  if (value + EPS >= t1) return 2;
  return 1;
}

/** Доля очков 0..1; max ≤ 0 (уровень без очков) — 1, игрок ничего не мог сделать неверно. */
export function scoreRatio(score: number, max: number): number {
  if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) return 1;
  return Math.min(1, Math.max(0, score / max));
}

/** Средняя оценка 1..5; оценки вне диапазона прижимаются к краю, нечисловые отбрасываются. */
export function average(scores: readonly number[]): number | undefined {
  const valid = scores.filter((s) => Number.isFinite(s)).map((s) => Math.min(5, Math.max(1, s)));
  if (valid.length === 0) return undefined;
  return valid.reduce((sum, s) => sum + s, 0) / valid.length;
}

/** Звёзды за пройденный уровень по правилу. Всегда 1–3. */
export function starsFor(rule: StarRule, result: StarResult): EarnedStars {
  switch (rule.kind) {
    case 'ratio':
      return byThresholds(scoreRatio(result.score, result.max), rule.thresholds);
    case 'hrAverage': {
      // Без оценок HR (не дошли до них) — доля очков, растянутая на шкалу 1..5.
      const avg = average(result.hrScores ?? []) ?? 1 + 4 * scoreRatio(result.score, result.max);
      return byThresholds(avg, rule.thresholds);
    }
  }
}
