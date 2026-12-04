import { useId, useMemo, useRef } from 'react';
import { uiControls } from '@/data/uiControls';
import { AnswerPanel, panelPromptWidth } from './AnswerPanel';
import { SCREEN_W } from './layout';
import { useOptionGroup, type MoveFn } from './ChoicesGroup';
import type { ChoiceItem } from './Choices';
import {
  LINE_H,
  MarkRight,
  layoutText,
  measure,
  useZoneWidth,
  wrapText,
  type TextLine,
} from './text';
import './QuizGrid.css';

/** Столбцов в сетке теста. */
export const QUIZ_COLS = 2;
/** Сетка: рамка панели 1 + поле 1 с каждой стороны, между столбцами 2. */
export const QUIZ_GRID_CHROME = 6;
/** Отступы текста в ячейке: 1 слева и справа, 1 сверху и снизу. */
export const QUIZ_CELL_PAD = 2;
/** Поле тела панели сверху и снизу: 1 + 1. */
export const QUIZ_BODY_PAD = 2;
/** Место под ▶ и номер: ▶ 4, 1, «1.» 9, 2. */
export const QUIZ_PREFIX = 16;
/** Кнопка «Назад» в плашке: отступы 4 + 4 вокруг подписи. */
export const QUIZ_BACK_CHROME = 8;

/** Ширина строки текста в ячейке при ширине зоны: 107 при 224, 155 при 320. */
export function quizCellTextWidth(zoneWidth: number): number {
  return Math.floor((zoneWidth - QUIZ_GRID_CHROME) / QUIZ_COLS) - QUIZ_CELL_PAD;
}

/**
 * Висячий отступ: все строки ячейки начинаются после ▶ и номера, как в столбце Choices.
 * Только при полной ширине 320; при 224 так ячейки вырастают до 4 строк, поэтому там отступ
 * только у первой строки, остальные — с левого края ячейки.
 */
export function quizHanging(zoneWidth: number): boolean {
  return zoneWidth >= SCREEN_W;
}

/** Строки варианта в ячейке. */
export function quizCellLines(text: string, zoneWidth: number): TextLine[] {
  const width = quizCellTextWidth(zoneWidth);
  return quizHanging(zoneWidth)
    ? layoutText(text, width - QUIZ_PREFIX)
    : layoutText(text, width, QUIZ_PREFIX);
}

/** Ширина кнопки «Назад» в плашке. */
export function quizBackWidth(): number {
  return measure(uiControls.quiz.back) + QUIZ_BACK_CHROME;
}

/**
 * Высота панели теста по содержимому, логических px: плашка с вопросом, строки ячеек, поля.
 * Для тестов данных: больше 120 — панель прокручивается.
 */
export function quizPanelHeight(
  prompt: string,
  texts: readonly string[],
  zoneWidth: number,
  withBack: boolean,
): number {
  const plate = wrapText(prompt, panelPromptWidth(zoneWidth, withBack ? quizBackWidth() : 0));
  let rows = 0;
  for (let i = 0; i < texts.length; i += QUIZ_COLS) {
    const row = texts.slice(i, i + QUIZ_COLS).map((text) => quizCellLines(text, zoneWidth).length);
    rows += Math.max(...row) * LINE_H + QUIZ_CELL_PAD;
  }
  return plate.length * LINE_H + rows + QUIZ_BODY_PAD;
}

/** Стрелки по сетке 2 столбца: ← → в строке, ↑ ↓ между строками, у края стоим. */
export const moveInGrid: MoveFn = (index, key, count) => {
  const col = index % QUIZ_COLS;
  switch (key) {
    case 'ArrowLeft':
      return col > 0 ? index - 1 : index;
    case 'ArrowRight':
      return col < QUIZ_COLS - 1 && index + 1 < count ? index + 1 : index;
    case 'ArrowUp':
      return index - QUIZ_COLS >= 0 ? index - QUIZ_COLS : index;
    case 'ArrowDown':
      return index + QUIZ_COLS < count ? index + QUIZ_COLS : index;
  }
};

export interface QuizGridProps {
  /** Вопрос теста — в плашке панели и подпись группы. */
  prompt: string;
  /** 6 вариантов: сетка 2 столбца × 3 строки, слева направо, сверху вниз. */
  options: readonly ChoiceItem[];
  onChoose: (index: number) => void;
  /** Кнопка «Назад» к предыдущему вопросу. Без него кнопки нет. */
  onBack?: () => void;
  disabled?: boolean;
}

/** Тест Холланда: 6 вариантов сеткой 2×3 в AnswerPanel, клавиши 1–6, стрелки по сетке, Enter. */
export function QuizGrid({ prompt, options, onChoose, onBack, disabled = false }: QuizGridProps) {
  const zone = useZoneWidth();
  const promptId = useId();
  const texts = useMemo(() => options.map((option) => option.text), [options]);
  const cells = useMemo(() => texts.map((text) => quizCellLines(text, zone)), [texts, zone]);
  const groupRef = useRef<HTMLDivElement>(null);
  const group = useOptionGroup({
    groupRef,
    count: options.length,
    disabled,
    onChoose,
    move: moveInGrid,
    resetKey: texts.join('\n'),
  });

  const back = onBack ? (
    <button
      type="button"
      className="qg__back"
      aria-label={uiControls.quiz.backLabel}
      onClick={onBack}
    >
      {uiControls.quiz.back}
    </button>
  ) : undefined;
  const backWidth = onBack ? quizBackWidth() : 0;

  return (
    <AnswerPanel prompt={prompt} promptId={promptId} aside={back} asideWidth={backWidth}>
      <div
        ref={groupRef}
        className="qg"
        data-hanging={quizHanging(zone) ? '' : undefined}
        role="group"
        aria-labelledby={promptId}
        data-disabled={disabled ? '' : undefined}
        {...group.groupProps}
      >
        {options.map((_, i) => (
          <button key={i} type="button" className="qg__cell" {...group.optionProps(i)}>
            <span className="qg__prefix">
              <span className="qg__mark">{i === group.active && !disabled && <MarkRight />}</span>
              <span className="qg__num">{uiControls.choices.number(i + 1)}</span>
            </span>
            {(cells[i] ?? []).map((line, n) => (
              <span key={line.start} className={n === 0 ? 'qg__line qg__line--first' : 'qg__line'}>
                {line.text}
              </span>
            ))}
          </button>
        ))}
      </div>
    </AnswerPanel>
  );
}
