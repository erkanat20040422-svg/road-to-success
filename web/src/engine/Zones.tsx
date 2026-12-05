// Zones: любой экран, шаг или механика заполняет зоны GameShell, где бы ни стоял в дереве.
//
//   <Zone name="scene"><Scene … /></Zone>
//   <Zone name="dialog"><DialogBox … /></Zone>
//
// Zone ничего не рисует на своём месте: её содержимое GameScreen ставит в зону GameShell.
// Поэтому содержимое получает контексты GameShell (useLayout, ширина зоны) и экрана игры
// (прогресс, ИИ, советник), но не контексты, объявленные между GameScreen и самой Zone:
// данные передавайте пропсами. Зону занимает одна заявка: с наибольшим приоритетом,
// при равном — поданная последней. Заполнение движка по умолчанию (`fallback`) уступает
// любой обычной Zone — так механика перекрывает сцену или диалог, которые рисует LevelRunner.
import { createContext, useContext, type ReactNode } from 'react';
import { useClaim, type ClaimsApi } from './claims';

export const ZONE_NAMES = ['scene', 'dialog', 'answer', 'side', 'overlay'] as const;
/**
 * scene 320×96 · dialog 320×44 · answer 320×28 (224 при открытой колонке советника) ·
 * side — вместо окна советника · overlay — окно поверх экрана 320×180 (заставка).
 */
export type ZoneName = (typeof ZONE_NAMES)[number];

/** Приоритет заявки: заполнение движка по умолчанию ниже обычного. */
export const ZONE_PRIORITY = { fallback: -1, normal: 0 } as const;

export type ZonesApi = Readonly<Record<ZoneName, ClaimsApi<ReactNode>>>;

export const ZonesContext = createContext<ZonesApi | null>(null);

export interface ZoneProps {
  name: ZoneName;
  /** Заполнение по умолчанию (движок): уступает обычной Zone. */
  fallback?: boolean;
  /** Пустая Zone тоже занимает зону: так её можно очистить. */
  children?: ReactNode;
}

/** Занять зону GameShell, пока компонент смонтирован. Только внутри GameScreen. */
export function Zone({ name, fallback = false, children = null }: ZoneProps): null {
  const zones = useContext(ZonesContext);
  const priority = fallback ? ZONE_PRIORITY.fallback : ZONE_PRIORITY.normal;
  useClaim(zones?.[name] ?? null, children, priority);
  if (!zones) throw new Error('Zone: no GameScreen above in the tree');
  return null;
}
