import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameShell } from './GameShell';
import { LEVEL_INTRO_MS, LevelIntro } from './LevelIntro';

describe('LevelIntro', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('модальное окно с именем «Уровень 2 · Сеть связей», номер, название и тема', () => {
    render(<LevelIntro level="level2" onDone={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Уровень 2 · Сеть связей' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
    expect(screen.getByText('Уровень 2')).toHaveClass('title', 'title--lg');
    expect(screen.getByText('Сеть связей')).toBeInTheDocument();
    expect(screen.getByText('Нетворкинг и информационное интервью')).toBeInTheDocument();
  });

  it('уходит сама через 2,5 с, один раз', () => {
    const onDone = vi.fn();
    render(<LevelIntro level="level1" onDone={onDone} />);
    expect(LEVEL_INTRO_MS).toBe(2500);

    act(() => {
      vi.advanceTimersByTime(LEVEL_INTRO_MS - 1);
    });
    expect(onDone).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(LEVEL_INTRO_MS * 2);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['клик', (el: HTMLElement) => fireEvent.click(el)],
    ['Enter', (el: HTMLElement) => fireEvent.keyDown(el, { key: 'Enter' })],
    ['Пробел', (el: HTMLElement) => fireEvent.keyDown(el, { key: ' ' })],
    ['Esc', (el: HTMLElement) => fireEvent.keyDown(el, { key: 'Escape' })],
  ])('%s — раньше времени, и таймер потом не срабатывает', (_, act0) => {
    const onDone = vi.fn();
    render(<LevelIntro level="level5" onDone={onDone} />);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    act0(screen.getByRole('dialog'));
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(LEVEL_INTRO_MS);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('Enter не всплывает к хоткеям игры', () => {
    const onParentKey = vi.fn();
    render(
      <div onKeyDown={onParentKey}>
        <LevelIntro level="level3" onDone={vi.fn()} />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter' });
    expect(onParentKey).not.toHaveBeenCalled();
  });

  it('другие клавиши заставку не закрывают', () => {
    const onDone = vi.fn();
    render(<LevelIntro level="level3" onDone={onDone} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'a' });
    expect(onDone).not.toHaveBeenCalled();
  });

  it('размонтирование до таймера — onDone не вызывается', () => {
    const onDone = vi.fn();
    const { unmount } = render(<LevelIntro level="level4" onDone={onDone} />);
    unmount();
    act(() => {
      vi.advanceTimersByTime(LEVEL_INTRO_MS);
    });
    expect(onDone).not.toHaveBeenCalled();
  });

  it('reduced motion — без анимации появления', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('reduce'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    render(<LevelIntro level="level4" onDone={vi.fn()} />);
    expect(screen.getByRole('dialog')).toHaveAttribute('data-motion', 'off');
  });

  it('в overlay у GameShell фокус остаётся на заставке', () => {
    render(
      <GameShell
        top={<button type="button">top</button>}
        scene={null}
        dialog={null}
        answer={null}
        overlay={<LevelIntro level="level1" onDone={vi.fn()} />}
      />,
    );
    expect(screen.getByRole('dialog')).toHaveFocus();
  });
});
