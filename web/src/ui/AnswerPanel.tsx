import type { ReactNode } from 'react';
import { useZoneWidth, wrapText } from './text';
import './AnswerPanel.css';

/** Наибольшая высота панели: над ней видно не меньше 48 из 96 px сцены. */
export const ANSWER_PANEL_MAX_H = 120;
/** Поля плашки с вопросом: рамка 1 + отступ 4 с каждой стороны. */
export const PANEL_PROMPT_PAD_X = 5;

/** Ширина строки вопроса в плашке; `asideWidth` — место под кнопку справа («Назад»). */
export function panelPromptWidth(zoneWidth: number, asideWidth = 0): number {
  return zoneWidth - 2 * PANEL_PROMPT_PAD_X - asideWidth;
}

export interface AnswerPanelProps {
  /** Вопрос или инструкция — в плашке сверху, чтобы игрок видел, на что отвечает. */
  prompt: string;
  /** id плашки: им подписывают группу вариантов или поле ввода (aria-labelledby). */
  promptId?: string;
  /** Кнопка справа в плашке (например, «Назад») и её ширина в логических px. */
  aside?: ReactNode;
  asideWidth?: number;
  /** Свёрнуто: обычная полоса зоны ответа 28 px, плашки не видно (но id у неё есть). */
  collapsed?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Раскрытая зона ответа для того, что не влезает в 28 px: растёт из зоны ответа вверх поверх
 * диалога и низа сцены, высота по содержимому, но не больше 120 логических px. Если содержимое
 * выше, тело панели прокручивается. Ставится в слот `answer` у GameShell.
 */
export function AnswerPanel({
  prompt,
  promptId,
  aside,
  asideWidth = 0,
  collapsed = false,
  className,
  children,
}: AnswerPanelProps) {
  const zone = useZoneWidth();
  const lines = wrapText(prompt, panelPromptWidth(zone, asideWidth));
  const classes = ['ap', collapsed ? 'ap--collapsed' : '', className ?? ''].filter(Boolean);

  return (
    <div className={classes.join(' ')}>
      <div className="ap__head frame--plate">
        <p className="ap__prompt" id={promptId}>
          {lines.map((line, i) => (
            <span key={i} className="ap__line">
              {line}
            </span>
          ))}
        </p>
        {aside}
      </div>
      <div className="ap__body">{children}</div>
    </div>
  );
}
