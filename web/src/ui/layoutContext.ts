import { createContext, useContext } from 'react';
import { MIN_SCALE } from './layout';

export interface LayoutState {
  /** Масштаб: CSS px в одном логическом пикселе (то же, что --u). */
  k: number;
  /** Окно уже 900 CSS px: советник открывается окном поверх сцены. */
  narrow: boolean;
  /** Слот side открыт (колонкой или окном — смотри narrow). */
  sideOpen: boolean;
}

const fallback: LayoutState = { k: MIN_SCALE, narrow: false, sideOpen: false };

export const LayoutContext = createContext<LayoutState>(fallback);

/**
 * Режим экрана для компонентов внутри GameShell. Вне GameShell (например, в тесте одного
 * компонента) возвращает k = 2, широкий экран, советник закрыт.
 */
export function useLayout(): LayoutState {
  return useContext(LayoutContext);
}
