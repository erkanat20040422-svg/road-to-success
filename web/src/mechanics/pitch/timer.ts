// Таймер питча и табло лифта: чистые функции (T-19).

/** Этаж на табло: лифт равномерно едет от `from` до `to` за `seconds`. */
export function floorAt(
  elapsed: number,
  seconds: number,
  [from, to]: readonly [number, number],
): number {
  if (seconds <= 0) return to;
  const part = Math.min(1, Math.max(0, elapsed / seconds));
  return from + Math.floor((to - from) * part);
}

/** Оставшееся время «м:сс»: 60 → «1:00», 9 → «0:09». */
export function clock(left: number): string {
  const s = Math.max(0, Math.ceil(left));
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`;
}
