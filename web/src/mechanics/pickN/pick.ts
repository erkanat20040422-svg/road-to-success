// «Выбери N из списка»: чистые функции выбора и счёта. Компонент — PickN.tsx.
import type { PickOption } from '@/data/clusters/types';
import type { Progress } from '@/state';

/** Варианты: список или функция прогресса (портфолио зависит от профессии игрока). */
export type PickOptions = readonly PickOption[] | ((progress: Progress) => readonly PickOption[]);

export function resolveOptions(options: PickOptions, progress: Progress): readonly PickOption[] {
  return typeof options === 'function' ? options(progress) : options;
}

/**
 * Клик по варианту: выбранный снимается, невыбранный добавляется в конец, пока выбрано меньше n.
 * Когда выбрано n, новый вариант не добавляется: сначала сними один из выбранных.
 */
export function togglePick(picked: readonly number[], index: number, n: number): readonly number[] {
  if (picked.includes(index)) return picked.filter((i) => i !== index);
  if (picked.length >= n) return picked;
  return [...picked, index];
}

/** Счёт: сколько выбранных вариантов удачные. */
export function pickScore(picked: readonly number[], options: readonly PickOption[]): number {
  return picked.filter((i) => options[i]?.good === true).length;
}
