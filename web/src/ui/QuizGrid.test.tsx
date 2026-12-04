import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import holland from '../../../shared/holland.json';
import { uiControls } from '@/data/uiControls';
import { ANSWER_PANEL_MAX_H } from './AnswerPanel';
import {
  QuizGrid,
  moveInGrid,
  quizCellLines,
  quizCellTextWidth,
  quizHanging,
  quizPanelHeight,
} from './QuizGrid';
import { measure } from './text';

const questions = holland.questions.map((q) => ({
  prompt: q.text,
  texts: Object.values(q.options),
}));
const first = questions[0];
if (!first) throw new Error('в holland.json нет вопросов');
const OPTIONS = first.texts.map((text) => ({ text }));

function key(k: string, target: Element = document.body) {
  const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
  fireEvent(target, event);
  return event;
}

function activeIndex(container: HTMLElement): number {
  const cells = [...container.querySelectorAll('.qg__cell')];
  return cells.findIndex((cell) => cell.hasAttribute('data-active'));
}

/** i-й элемент или ошибка: в тестах без «!» и приведений. */
function nth<T>(items: readonly T[], i: number): T {
  const item = items[i];
  if (item === undefined) throw new Error(`нет элемента ${String(i)}`);
  return item;
}

describe('стрелки по сетке 2×3', () => {
  it('← → в строке, ↑ ↓ между строками, у края стоим', () => {
    expect(moveInGrid(0, 'ArrowRight', 6)).toBe(1);
    expect(moveInGrid(1, 'ArrowRight', 6)).toBe(1);
    expect(moveInGrid(1, 'ArrowLeft', 6)).toBe(0);
    expect(moveInGrid(0, 'ArrowLeft', 6)).toBe(0);
    expect(moveInGrid(0, 'ArrowDown', 6)).toBe(2);
    expect(moveInGrid(4, 'ArrowDown', 6)).toBe(4);
    expect(moveInGrid(3, 'ArrowUp', 6)).toBe(1);
    expect(moveInGrid(1, 'ArrowUp', 6)).toBe(1);
  });
});

describe('тексты теста Холланда', () => {
  it('самый длинный вариант — 52 символа', () => {
    const longest = Math.max(...questions.flatMap((q) => q.texts.map((t) => t.length)));
    expect(longest).toBe(52);
  });

  it.each([224, 320])('при ширине %i строки ячеек не шире колонки', (zone) => {
    const indent = quizHanging(zone) ? 16 : 0;
    for (const text of questions.flatMap((q) => q.texts)) {
      for (const line of quizCellLines(text, zone)) {
        expect(measure(line.text)).toBeLessThanOrEqual(quizCellTextWidth(zone) - indent);
      }
    }
  });

  it('висячий отступ только при полной ширине', () => {
    expect(quizHanging(320)).toBe(true);
    expect(quizHanging(224)).toBe(false);
  });

  it('при 224 и при 320 каждый вариант — не больше 3 строк', () => {
    for (const text of questions.flatMap((q) => q.texts)) {
      expect(quizCellLines(text, 224).length).toBeLessThanOrEqual(3);
      expect(quizCellLines(text, 320).length).toBeLessThanOrEqual(3);
    }
  });

  it('при 320 каждый вопрос с «Назад» влезает в панель 120 px', () => {
    for (const q of questions) {
      expect(quizPanelHeight(q.prompt, q.texts, 320, true)).toBeLessThanOrEqual(ANSWER_PANEL_MAX_H);
    }
  });
});

describe('QuizGrid', () => {
  it('6 вариантов с номерами, вопрос в плашке, группа подписана вопросом', () => {
    const { getByRole, container } = render(
      <QuizGrid prompt={first.prompt} options={OPTIONS} onChoose={vi.fn()} />,
    );
    expect(container.querySelector('.ap__prompt')).toHaveTextContent(first.prompt);
    const cells = within(getByRole('group', { name: first.prompt })).getAllByRole('button');
    expect(cells).toHaveLength(6);
    expect(cells[5]).toHaveTextContent(/^6\./);
    expect(cells.map((c) => c.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);
  });

  it('клавиши 1–6 выбирают сразу', () => {
    const onChoose = vi.fn();
    render(<QuizGrid prompt={first.prompt} options={OPTIONS} onChoose={onChoose} />);
    key('6');
    expect(onChoose).toHaveBeenLastCalledWith(5);
    key('2');
    expect(onChoose).toHaveBeenLastCalledWith(1);
    expect(key('7').defaultPrevented).toBe(false);
  });

  it('стрелки по сетке и Enter', () => {
    const onChoose = vi.fn();
    const { container } = render(
      <QuizGrid prompt={first.prompt} options={OPTIONS} onChoose={onChoose} />,
    );
    key('ArrowRight');
    key('ArrowDown');
    expect(activeIndex(container)).toBe(3);
    key('ArrowDown');
    key('ArrowDown');
    expect(activeIndex(container)).toBe(5);
    key('ArrowLeft');
    key('ArrowUp');
    expect(activeIndex(container)).toBe(2);
    key('Enter');
    expect(onChoose).toHaveBeenCalledWith(2);
  });

  it('«Назад» — только с onBack, Enter на ней нажимает её, а не вариант', () => {
    const onBack = vi.fn();
    const onChoose = vi.fn();
    const { queryByRole, getByRole, rerender } = render(
      <QuizGrid prompt={first.prompt} options={OPTIONS} onChoose={onChoose} />,
    );
    expect(queryByRole('button', { name: uiControls.quiz.backLabel })).toBeNull();

    rerender(
      <QuizGrid prompt={first.prompt} options={OPTIONS} onChoose={onChoose} onBack={onBack} />,
    );
    const back = getByRole('button', { name: uiControls.quiz.backLabel });
    expect(back).toHaveTextContent(uiControls.quiz.back);
    fireEvent.click(back);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(key('Enter', back).defaultPrevented).toBe(false);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('disabled: клавиши и клики не выбирают', () => {
    const onChoose = vi.fn();
    const { getAllByRole } = render(
      <QuizGrid prompt={first.prompt} options={OPTIONS} onChoose={onChoose} disabled />,
    );
    key('1');
    fireEvent.click(nth(getAllByRole('button'), 0));
    expect(onChoose).not.toHaveBeenCalled();
  });
});
