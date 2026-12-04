import { MAIN_W_WITH_SIDE, SCREEN_W } from '@/ui/layout';
import { useLayout } from '@/ui/layoutContext';
import type { LayoutState } from '@/ui/layoutContext';

/** Ширина левых зон (сцена, диалог, ответы): 224 при открытой колонке советника, иначе 320. */
export function zoneWidth(layout: LayoutState): number {
  return layout.sideOpen && !layout.narrow ? MAIN_W_WITH_SIDE : SCREEN_W;
}

/** Ширина зон диалога и ответа сейчас, логических px. */
export function useZoneWidth(): number {
  return zoneWidth(useLayout());
}
