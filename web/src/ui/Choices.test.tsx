import { fireEvent, render, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Choices } from './Choices';
import {
  CHOICE_CHECK_WIDTH,
  MAX_CHOICE_LINES,
  choiceFits,
  choiceLayout,
  choiceLines,
  columnTextWidth,
  fitsRow,
  rowButtonWidth,
} from './ChoicesLayout';
import { DialogBox } from './DialogBox';
import { LayoutContext, type LayoutState } from './layoutContext';
import { measure } from './text';

const SHORT = [{ text: 'Да' }, { text: 'Нет' }, { text: 'Не знаю' }];
const LONG = [
  { text: 'Здравствуйте! Меня зовут Алия, я студентка последнего курса.' },
  { text: 'Привет, есть работа?' },
  { text: 'Добрый день, соедините меня с отделом кадров, пожалуйста.' },
  { text: 'Алло. Кто это?' },
];
const PROMPT = 'Как начать звонок?';

function key(k: string, target: Element = document.body, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  fireEvent(target, event);
  return event;
}

function Shell({ sideOpen, children }: { sideOpen: boolean; children: ReactNode }) {
  const layout: LayoutState = { k: 2, narrow: false, sideOpen };
  return <LayoutContext.Provider value={layout}>{children}</LayoutContext.Provider>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

/** i-й элемент или ошибка: в тестах без «!» и приведений. */
function nth<T>(items: readonly T[], i: number): T {
  const item = items[i];
  if (item === undefined) throw new Error(`нет элемента ${String(i)}`);
  return item;
}

describe('раскладка вариантов', () => {
  it('короткие — ряд, длинные — столбец', () => {
    expect(choiceLayout(['Да', 'Нет'], 320)).toEqual({ mode: 'row' });
    expect(
      choiceLayout(
        LONG.map((o) => o.text),
        320,
      ).mode,
    ).toBe('column');
  });

  it('ряд, если кнопки с отступами влезают в ширину зоны', () => {
    const texts = ['Позвонить', 'Написать письмо', 'Прийти лично', 'Подождать'];
    const total = texts.reduce((sum, t) => sum + rowButtonWidth(t), 0) + 3 * 4 + 2 * 4;
    expect(total).toBeGreaterThan(224);
    expect(total).toBeLessThanOrEqual(320);
    expect(fitsRow(texts, 320)).toBe(true);
    expect(fitsRow(texts, 224)).toBe(false);
    expect(choiceLayout(texts, 224).mode).toBe('column');
  });

  it('перевод строки в варианте — всегда столбец', () => {
    expect(fitsRow(['Да\nнет'], 320)).toBe(false);
  });

  it('в столбце строки варианта не шире колонки текста', () => {
    const layout = choiceLayout(
      LONG.map((o) => o.text),
      224,
    );
    if (layout.mode !== 'column') throw new Error('ожидался столбец');
    for (const line of layout.lines.flat()) {
      expect(measure(line.text)).toBeLessThanOrEqual(columnTextWidth(224));
    }
  });

  it('choiceFits: до 2 строк при ширине 224 (≈ 70 символов)', () => {
    expect(CHOICE_CHECK_WIDTH).toBe(224);
    expect(MAX_CHOICE_LINES).toBe(2);
    const ok = 'Здравствуйте! Меня зовут Алия, я студентка и ищу стажировку у вас.';
    const tooLong =
      'Здравствуйте! Меня зовут Алия, я студентка последнего курса и ищу стажировку ' +
      'в вашей компании, могу ли я поговорить с руководителем отдела?';
    expect(ok.length).toBeGreaterThanOrEqual(65);
    expect(choiceFits(ok)).toBe(true);
    expect(choiceLines(tooLong, 224).length).toBeGreaterThan(2);
    expect(choiceFits(tooLong)).toBe(false);
  });
});

describe('Choices', () => {
  it('ряд: группа подписана вопросом, один таб-стоп, ▶ на первом', () => {
    const { getByRole, container } = render(
      <Choices prompt={PROMPT} options={SHORT} onChoose={vi.fn()} />,
    );
    const group = getByRole('group', { name: PROMPT });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.tabIndex)).toEqual([0, -1, -1]);
    expect(buttons[0]).toHaveAttribute('data-active');
    expect(container.querySelectorAll('.mark--right')).toHaveLength(1);
    expect(container.querySelector('.ap')).toBeNull();
  });

  it('столбец: AnswerPanel с вопросом в плашке, номера, группа подписана плашкой', () => {
    const { getByRole, container } = render(
      <Choices prompt={PROMPT} options={LONG} onChoose={vi.fn()} />,
    );
    expect(container.querySelector('.ap__prompt')).toHaveTextContent(PROMPT);
    const group = getByRole('group', { name: PROMPT });
    const buttons = within(group).getAllByRole('button');
    expect(buttons[0]).toHaveTextContent(/^1\./);
    expect(buttons[3]).toHaveTextContent(/^4\./);
  });

  it('клавиши 1–4 выбирают сразу', () => {
    const onChoose = vi.fn();
    render(<Choices prompt={PROMPT} options={LONG} onChoose={onChoose} />);
    expect(key('3').defaultPrevented).toBe(true);
    expect(onChoose).toHaveBeenLastCalledWith(2);
    key('1');
    expect(onChoose).toHaveBeenLastCalledWith(0);
    expect(key('5').defaultPrevented).toBe(false);
    expect(onChoose).toHaveBeenCalledTimes(2);
  });

  it('стрелки двигают ▶ по кругу, Enter и Пробел выбирают', () => {
    const onChoose = vi.fn();
    const { getAllByRole } = render(
      <Choices prompt={PROMPT} options={SHORT} onChoose={onChoose} />,
    );
    key('ArrowRight');
    expect(getAllByRole('button')[1]).toHaveAttribute('data-active');
    key('ArrowDown');
    key('ArrowDown');
    expect(getAllByRole('button')[0]).toHaveAttribute('data-active');
    key('ArrowLeft');
    expect(getAllByRole('button')[2]).toHaveAttribute('data-active');
    key('Enter');
    expect(onChoose).toHaveBeenLastCalledWith(2);
    key('ArrowUp');
    key(' ');
    expect(onChoose).toHaveBeenLastCalledWith(1);
  });

  it('стрелки переводят фокус, если он в группе (roving tabindex)', () => {
    const { getAllByRole } = render(<Choices prompt={PROMPT} options={SHORT} onChoose={vi.fn()} />);
    const buttons = getAllByRole('button');
    buttons[0]?.focus();
    key('ArrowRight', buttons[0]);
    expect(document.activeElement).toBe(buttons[1]);
    expect(buttons.map((b) => b.tabIndex)).toEqual([-1, 0, -1]);
  });

  it('Enter на кнопке в группе выбирает выделенный вариант один раз', () => {
    const onChoose = vi.fn();
    const { getAllByRole } = render(
      <Choices prompt={PROMPT} options={SHORT} onChoose={onChoose} />,
    );
    const first = getAllByRole('button')[0];
    if (!first) throw new Error('нет кнопок');
    first.focus();
    expect(key('Enter', first).defaultPrevented).toBe(true);
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith(0);
  });

  it('зажатая клавиша не выбирает повторно', () => {
    const onChoose = vi.fn();
    render(<Choices prompt={PROMPT} options={SHORT} onChoose={onChoose} />);
    key('2', document.body, { repeat: true });
    key('Enter', document.body, { repeat: true });
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('мышь: наведение двигает ▶, клик выбирает', () => {
    const onChoose = vi.fn();
    const { getAllByRole } = render(<Choices prompt={PROMPT} options={LONG} onChoose={onChoose} />);
    const buttons = getAllByRole('button');
    fireEvent.mouseEnter(nth(buttons, 2));
    expect(buttons[2]).toHaveAttribute('data-active');
    expect(buttons[0]).not.toHaveAttribute('data-active');
    fireEvent.click(nth(buttons, 2));
    expect(onChoose).toHaveBeenCalledWith(2);
  });

  it('disabled: ничего не выбирается, клавиши не съедаются, ▶ нет', () => {
    const onChoose = vi.fn();
    const { getAllByRole, container } = render(
      <Choices prompt={PROMPT} options={SHORT} onChoose={onChoose} disabled />,
    );
    expect(key('1').defaultPrevented).toBe(false);
    expect(key('Enter').defaultPrevented).toBe(false);
    key('ArrowRight');
    fireEvent.click(nth(getAllByRole('button'), 1));
    expect(onChoose).not.toHaveBeenCalled();
    expect(container.querySelector('.mark--right')).toBeNull();
    expect(getAllByRole('button')[0]).toHaveAttribute('aria-disabled', 'true');
  });

  it('новый набор вариантов — ▶ снова на первом', () => {
    const { getAllByRole, rerender } = render(
      <Choices prompt={PROMPT} options={SHORT} onChoose={vi.fn()} />,
    );
    key('ArrowRight');
    rerender(<Choices prompt={PROMPT} options={LONG} onChoose={vi.fn()} />);
    expect(getAllByRole('button')[0]).toHaveAttribute('data-active');
  });

  it('советник открыт: те же варианты уходят из ряда в столбец', () => {
    const options = ['Позвонить', 'Написать письмо', 'Прийти лично', 'Подождать'].map((text) => ({
      text,
    }));
    const { container, rerender } = render(
      <Shell sideOpen={false}>
        <Choices prompt={PROMPT} options={options} onChoose={vi.fn()} />
      </Shell>,
    );
    expect(container.querySelector('.ch--row')).not.toBeNull();
    rerender(
      <Shell sideOpen>
        <Choices prompt={PROMPT} options={options} onChoose={vi.fn()} />
      </Shell>,
    );
    expect(container.querySelector('.ch--column')).not.toBeNull();
  });

  it('пока DialogBox печатает, Enter достаётся ему, а не вариантам', () => {
    vi.useFakeTimers();
    const onChoose = vi.fn();
    render(
      <>
        <DialogBox text="Выбери, с чего начать звонок." />
        <Choices prompt={PROMPT} options={SHORT} onChoose={onChoose} />
      </>,
    );
    key('Enter');
    expect(onChoose).not.toHaveBeenCalled();
    key('Enter');
    expect(onChoose).toHaveBeenCalledWith(0);
    vi.useRealTimers();
  });

  it('вариант длиннее 2 строк при 224 — console.warn в dev', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const long = { text: 'очень '.repeat(30).trim() };
    render(<Choices prompt={PROMPT} options={[long, { text: 'Нет' }]} onChoose={vi.fn()} />);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
