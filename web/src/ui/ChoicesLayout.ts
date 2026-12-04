// Раскладка вариантов ответа: ряд кнопок в зоне 28 px или столбец в AnswerPanel.
// Чистые функции: их проверяют тесты Choices и тесты данных уровней (T-12, T-18).
import { MAIN_W_WITH_SIDE } from './layout';
import { layoutText, measure, type TextLine } from './text';

/** Больше строк вариант в столбце занимать не может: иначе 4 варианта не влезут в 120 px. */
export const MAX_CHOICE_LINES = 2;
/** Ширина зоны, на которой проверяются данные: самая узкая — советник открыт. */
export const CHOICE_CHECK_WIDTH = MAIN_W_WITH_SIDE;

/** Ряд: поля зоны по 4, между кнопками 4. */
export const ROW_PAD_X = 4;
export const ROW_GAP = 4;
/** Кнопка в ряду вокруг текста: рамка 1 + отступ 2 + ▶ 4 + 2 слева, отступ 5 + рамка 1 справа. */
export const ROW_BUTTON_CHROME = 15;

/** Столбец: рамка панели 1 + поле 1 с каждой стороны, внутри варианта отступы 1 и 2. */
export const COLUMN_CHROME = 7;
/** Перед текстом варианта в столбце: ▶ 4, 1, «1.» 9, 2. Строки текста выровнены по нему. */
export const COLUMN_PREFIX = 16;

/** Ширина кнопки в ряду. */
export function rowButtonWidth(text: string): number {
  return measure(text) + ROW_BUTTON_CHROME;
}

/** Все варианты помещаются одной строкой кнопок в зону шириной `zoneWidth`. */
export function fitsRow(texts: readonly string[], zoneWidth: number): boolean {
  if (texts.some((text) => text.includes('\n'))) return false;
  const buttons = texts.reduce((sum, text) => sum + rowButtonWidth(text), 0);
  const gaps = ROW_GAP * Math.max(0, texts.length - 1);
  return buttons + gaps + 2 * ROW_PAD_X <= zoneWidth;
}

/** Ширина строки текста варианта в столбце. */
export function columnTextWidth(zoneWidth: number): number {
  return zoneWidth - COLUMN_CHROME - COLUMN_PREFIX;
}

/** Строки варианта в столбце. */
export function choiceLines(text: string, zoneWidth: number): TextLine[] {
  return layoutText(text, columnTextWidth(zoneWidth));
}

/**
 * Вариант влезает в столбец не больше чем в 2 строки при ширине 224. Для тестов данных:
 * подставьте в шаблон самые длинные значения ({profession} и т. п.) и проверьте каждый вариант.
 */
export function choiceFits(text: string, zoneWidth: number = CHOICE_CHECK_WIDTH): boolean {
  return choiceLines(text, zoneWidth).length <= MAX_CHOICE_LINES;
}

export type ChoiceLayout =
  | { mode: 'row' }
  | {
      mode: 'column';
      /** Строки каждого варианта. */
      lines: TextLine[][];
    };

/** Ряд, если все варианты влезают одной строкой кнопок, иначе столбец в AnswerPanel. */
export function choiceLayout(texts: readonly string[], zoneWidth: number): ChoiceLayout {
  if (fitsRow(texts, zoneWidth)) return { mode: 'row' };
  return { mode: 'column', lines: texts.map((text) => choiceLines(text, zoneWidth)) };
}
