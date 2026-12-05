// Что экраны сообщают каркасу игры: заголовок TopBar, подсказку «?», советника окном.
// Значения — заявками (claims.ts): побеждает последняя смонтированная.
import { createContext, useContext } from 'react';
import { useClaim, type ClaimsApi } from './claims';

/** Левая часть TopBar и звёзды. */
export interface TopBarInfo {
  title: string;
  /** На уровне: «Уровень N из 5». */
  level?: { current: number; total: number };
  /** Звёзды текущей попытки (0–3); нет — звёзд нет. */
  stars?: number;
}

export function sameTopBar(a: TopBarInfo, b: TopBarInfo): boolean {
  return (
    a.title === b.title &&
    a.stars === b.stars &&
    a.level?.current === b.level?.current &&
    a.level?.total === b.level?.total
  );
}

export interface ChromeApi {
  top: ClaimsApi<TopBarInfo>;
  hint: ClaimsApi<string>;
  window: ClaimsApi<boolean>;
}

export const ChromeContext = createContext<ChromeApi | null>(null);

/**
 * Заголовок, номер уровня и звёзды в TopBar, пока компонент смонтирован. priority -1 — запасной
 * (StageRouter ставит название этапа, экран этапа или уровень его перекрывают).
 */
export function useTopBar(info: TopBarInfo, priority = 0): void {
  useClaim(useContext(ChromeContext)?.top ?? null, info, priority);
}

/**
 * Подсказка «?» к текущему шагу (текст уже без подстановок). undefined — подсказки нет,
 * «?» покажет подсказку этапа. Вложенная (механика) перекрывает внешнюю (шаг).
 */
export function useAdvisorHint(text: string | undefined): void {
  useClaim(useContext(ChromeContext)?.hint ?? null, text ?? '', 0, text !== undefined);
}

/**
 * Советник окном поверх сцены и на широком экране (тест Холланда): зоны остаются 320.
 * Действует, пока компонент смонтирован.
 */
export function useAdvisorWindow(enabled = true): void {
  useClaim(useContext(ChromeContext)?.window ?? null, true, 0, enabled);
}
