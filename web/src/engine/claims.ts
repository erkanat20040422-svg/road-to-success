// «Заявки» компонентов на общее место: зону экрана, подсказку «?», заголовок TopBar.
// Побеждает заявка с наибольшим приоритетом, при равном — поданная последней.
// Чистые функции + два хука; состояние держит GameScreen.
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

export interface Claim<T> {
  id: string;
  priority: number;
  /** Порядок подачи: при равном приоритете побеждает больший. */
  order: number;
  value: T;
}

/** Победившая заявка или undefined. */
export function topClaim<T>(claims: readonly Claim<T>[]): Claim<T> | undefined {
  let best: Claim<T> | undefined;
  for (const claim of claims) {
    if (
      !best ||
      claim.priority > best.priority ||
      (claim.priority === best.priority && claim.order > best.order)
    ) {
      best = claim;
    }
  }
  return best;
}

export type Equal<T> = (a: T, b: T) => boolean;

/** Подать или обновить заявку. Та же заявка с тем же значением — тот же массив (без рендера). */
export function putClaim<T>(
  claims: readonly Claim<T>[],
  next: Omit<Claim<T>, 'order'>,
  order: number,
  equal: Equal<T> = Object.is,
): readonly Claim<T>[] {
  const at = claims.findIndex((c) => c.id === next.id);
  if (at < 0) return [...claims, { ...next, order }];
  const prev = claims[at];
  if (prev?.priority === next.priority && equal(prev.value, next.value)) return claims;
  return claims.map((c, i) =>
    i === at ? { ...c, priority: next.priority, value: next.value } : c,
  );
}

export function dropClaim<T>(claims: readonly Claim<T>[], id: string): readonly Claim<T>[] {
  return claims.some((c) => c.id === id) ? claims.filter((c) => c.id !== id) : claims;
}

export interface ClaimsApi<T> {
  put: (id: string, priority: number, value: T) => void;
  drop: (id: string) => void;
}

/** Список заявок в состоянии компонента и стабильные put/drop. */
export function useClaimList<T>(equal?: Equal<T>): [readonly Claim<T>[], ClaimsApi<T>] {
  const [claims, setClaims] = useState<readonly Claim<T>[]>([]);
  const counter = useRef(0);
  const equalRef = useRef(equal);
  useLayoutEffect(() => {
    equalRef.current = equal;
  });

  const put = useCallback((id: string, priority: number, value: T) => {
    counter.current += 1;
    const order = counter.current;
    setClaims((prev) => putClaim(prev, { id, priority, value }, order, equalRef.current));
  }, []);
  const drop = useCallback((id: string) => {
    setClaims((prev) => dropClaim(prev, id));
  }, []);
  const api = useMemo(() => ({ put, drop }), [put, drop]);
  return [claims, api];
}

/**
 * Подаёт заявку, пока компонент смонтирован; значение обновляется на каждом рендере.
 * `enabled: false` — заявки нет.
 */
export function useClaim<T>(
  api: ClaimsApi<T> | null,
  value: T,
  priority = 0,
  enabled = true,
): void {
  const id = useId();
  // Значение — на каждом рендере (оно может быть новым объектом); равные отсекает equal.
  useLayoutEffect(() => {
    if (!api || !enabled) return;
    api.put(id, priority, value);
  });
  useLayoutEffect(() => {
    if (!api || !enabled) return;
    return () => {
      api.drop(id);
    };
  }, [api, id, enabled]);
}
