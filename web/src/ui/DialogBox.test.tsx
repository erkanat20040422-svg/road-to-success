import { act, fireEvent, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uiControls } from '@/data/uiControls';
import { DialogBox, dialogTextWidth } from './DialogBox';
import { LayoutContext, type LayoutState } from './layoutContext';
import { measure, paginate, wrapText } from './text';

const LONG =
  'Привет! Сегодня ярмарка вакансий: подойди к стендам, где ищут стажёров, и объясни, ' +
  'чем ты полезен. Не знаешь, с чего начать разговор? Сначала представься и назови профессию, ' +
  'потом спроси, какие задачи у стажёров в первый месяц, и только после этого расскажи о своём ' +
  'опыте: учебные проекты, практика, волонтёрство. Не забудь взять контакты и поблагодарить ' +
  'за время: так тебя запомнят. Если растеряешься, нажми «?», и я подскажу.';

const wide: LayoutState = { k: 2, narrow: false, sideOpen: false };
const withSide: LayoutState = { k: 2, narrow: false, sideOpen: true };

function Shell({ layout, children }: { layout: LayoutState; children: ReactNode }) {
  return <LayoutContext.Provider value={layout}>{children}</LayoutContext.Provider>;
}

function pagesAt(zone: number): string[][] {
  return paginate(wrapText(LONG, dialogTextWidth(zone)), 3);
}

/** Видимые строки текущей страницы: без прозрачных, ещё не напечатанных символов. */
function visibleLines(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.pt__line')].map((line) => {
    const all = line.textContent;
    const rest = line.querySelector('.pt__rest')?.textContent ?? '';
    return all.slice(0, all.length - rest.length);
  });
}

function allLines(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.pt__line')].map((line) => line.textContent);
}

function key(k: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  fireEvent(document.body, event);
  return event;
}

function textArea(container: HTMLElement): HTMLElement {
  const el = container.querySelector<HTMLElement>('.pt');
  if (!el) throw new Error('нет .pt');
  return el;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DialogBox', () => {
  it('длинная реплика — 3+ страницы по 3 строки, строки не шире 300', () => {
    const pages = pagesAt(320);
    expect(LONG.length).toBeGreaterThanOrEqual(400);
    expect(pages.length).toBeGreaterThanOrEqual(3);
    for (const line of pages.flat()) expect(measure(line)).toBeLessThanOrEqual(300);
  });

  it('печатает по буквам, недопечатанное стоит на месте прозрачным', () => {
    const { container } = render(<DialogBox speaker="Мира, HR" text={LONG} />);
    const pages = pagesAt(320);
    expect(allLines(container)).toEqual(pages[0]);
    expect(visibleLines(container).join('')).toBe('');
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(visibleLines(container)[0]).toBe(LONG.slice(0, 10));
    expect(allLines(container)).toEqual(pages[0]);
  });

  it('клик, Пробел и Enter во время печати показывают страницу целиком', () => {
    const pages = pagesAt(320);
    for (const action of ['click', ' ', 'Enter']) {
      const { container, unmount } = render(<DialogBox text={LONG} />);
      if (action === 'click') fireEvent.click(textArea(container));
      else expect(key(action).defaultPrevented).toBe(true);
      expect(visibleLines(container)).toEqual(pages[0]);
      unmount();
    }
  });

  it('▼ листает: клик, Пробел, Enter и кнопка «Дальше»', () => {
    const pages = pagesAt(320);
    const { container, getByRole } = render(<DialogBox text={LONG} />);
    const next = getByRole('button', { name: uiControls.dialog.next });
    expect(next).not.toHaveAttribute('data-ready');

    fireEvent.click(textArea(container));
    expect(next).toHaveAttribute('data-ready');
    key(' ');
    expect(allLines(container)).toEqual(pages[1]);
    expect(next).not.toHaveAttribute('data-ready');

    key('Enter');
    expect(visibleLines(container)).toEqual(pages[1]);
    fireEvent.click(next);
    expect(allLines(container)).toEqual(pages[2]);
  });

  it('onAdvance — только на последней странице и только когда она допечатана', () => {
    const onAdvance = vi.fn();
    const pages = pagesAt(320);
    const { container } = render(<DialogBox text={LONG} onAdvance={onAdvance} />);
    for (let i = 0; i < pages.length - 1; i += 1) {
      key('Enter');
      key('Enter');
    }
    expect(allLines(container)).toEqual(pages.at(-1));
    expect(onAdvance).not.toHaveBeenCalled();
    key('Enter');
    expect(onAdvance).not.toHaveBeenCalled();
    key('Enter');
    expect(onAdvance).toHaveBeenCalledTimes(1);
  });

  it('без onAdvance на последней странице ▼ нет и Enter не съедается', () => {
    const { container, queryByRole } = render(<DialogBox text="Коротко." />);
    expect(queryByRole('button', { name: uiControls.dialog.next })).toBeNull();
    fireEvent.click(textArea(container));
    expect(key('Enter').defaultPrevented).toBe(false);
  });

  it('с onAdvance на единственной странице ▼ есть', () => {
    const { getByRole } = render(<DialogBox text="Коротко." onAdvance={vi.fn()} />);
    expect(getByRole('button', { name: uiControls.dialog.next })).toBeInTheDocument();
  });

  it('зажатая клавиша только допечатывает, но не листает', () => {
    const pages = pagesAt(320);
    const { container } = render(<DialogBox text={LONG} />);
    key(' ', { repeat: true });
    expect(visibleLines(container)).toEqual(pages[0]);
    expect(key(' ', { repeat: true }).defaultPrevented).toBe(false);
    expect(allLines(container)).toEqual(pages[0]);
  });

  it('onTyped — один раз, когда показана последняя страница', () => {
    const onTyped = vi.fn();
    const pages = pagesAt(320);
    render(<DialogBox text={LONG} onTyped={onTyped} />);
    for (let i = 0; i < pages.length - 1; i += 1) {
      key('Enter');
      key('Enter');
    }
    expect(onTyped).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(onTyped).toHaveBeenCalledTimes(1);
    key('Enter');
    expect(onTyped).toHaveBeenCalledTimes(1);
  });

  it('typing: false — страница сразу целиком, onTyped для короткого текста сразу', () => {
    const onTyped = vi.fn();
    const { container } = render(
      <DialogBox text="Выбери, с чего начать письмо." typing={false} onTyped={onTyped} />,
    );
    expect(visibleLines(container)).toEqual(['Выбери, с чего начать письмо.']);
    expect(onTyped).toHaveBeenCalledTimes(1);
  });

  it('полный текст сразу в aria-live, печать скрыта от скринридера', () => {
    const { container } = render(<DialogBox speaker="Мира, HR" text={LONG} />);
    const live = container.querySelector('[aria-live="polite"]');
    expect(live).toHaveTextContent(uiControls.dialog.said('Мира, HR', LONG));
    expect(container.querySelector('.pt__page')).toHaveAttribute('aria-hidden', 'true');
  });

  it('плашка с именем — только у реплики', () => {
    const { container, rerender } = render(<DialogBox speaker="Мира, HR" text="Здравствуйте!" />);
    expect(container.querySelector('.dlg__name')).toHaveTextContent('Мира, HR');
    rerender(<DialogBox text="Выбери ответ." />);
    expect(container.querySelector('.dlg__name')).toBeNull();
  });

  it('советник открыт: строки до 204 px, показанное остаётся показанным', () => {
    const { container, rerender } = render(
      <Shell layout={wide}>
        <DialogBox text={LONG} />
      </Shell>,
    );
    fireEvent.click(textArea(container));
    const shownChars = visibleLines(container).join(' ').length;

    rerender(
      <Shell layout={withSide}>
        <DialogBox text={LONG} />
      </Shell>,
    );
    const narrow = pagesAt(224);
    expect(allLines(container)).toEqual(narrow[0]);
    for (const line of allLines(container)) expect(measure(line)).toBeLessThanOrEqual(204);
    // Первая узкая страница целиком из уже показанного: печать не начинается заново.
    expect(visibleLines(container)).toEqual(narrow[0]);
    expect((narrow[0] ?? []).join(' ').length).toBeLessThanOrEqual(shownChars);
  });

  it('новый текст печатается с первой страницы', () => {
    const { container, rerender } = render(<DialogBox text={LONG} />);
    key('Enter');
    key('Enter');
    rerender(<DialogBox text="Новая реплика." />);
    expect(allLines(container)).toEqual(['Новая реплика.']);
    expect(visibleLines(container)).toEqual(['']);
  });
});
