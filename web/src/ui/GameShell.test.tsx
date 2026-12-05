import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameShell, type GameShellProps } from './GameShell';
import { useLayout } from './layoutContext';

const JSDOM_SIZE = { w: window.innerWidth, h: window.innerHeight };

function setViewport(w: number, h: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: h });
}

function LayoutProbe() {
  const { k, narrow, sideOpen } = useLayout();
  return <output data-testid="probe">{JSON.stringify({ k, narrow, sideOpen })}</output>;
}

function probe(): unknown {
  return JSON.parse(screen.getByTestId('probe').textContent);
}

function Shell(props: Partial<GameShellProps>) {
  return (
    <GameShell
      top={<button type="button">top-button</button>}
      scene={<LayoutProbe />}
      dialog={<p>dialog-slot</p>}
      answer={<button type="button">opener</button>}
      side={
        <div>
          <button type="button">side-first</button>
          <button type="button">side-last</button>
        </div>
      }
      sideLabel="side-label"
      {...props}
    />
  );
}

function root(container: HTMLElement): HTMLElement {
  const el = container.querySelector<HTMLElement>('.gs-root');
  if (!el) throw new Error('.gs-root не найден');
  return el;
}

describe('GameShell', () => {
  afterEach(() => {
    setViewport(JSDOM_SIZE.w, JSDOM_SIZE.h);
  });

  it('рисует все слоты и ставит --u на свой корень и на <html>', () => {
    setViewport(1280, 720);
    const { container } = render(<Shell />);

    expect(screen.getByText('top-button')).toBeInTheDocument();
    expect(screen.getByText('dialog-slot')).toBeInTheDocument();
    expect(screen.getByText('opener')).toBeInTheDocument();
    expect(root(container).style.getPropertyValue('--u')).toBe('4px');
    expect(document.documentElement.style.getPropertyValue('--u')).toBe('4px');
  });

  it('пересчитывает масштаб на resize', async () => {
    setViewport(1280, 720);
    const { container } = render(<Shell />);

    setViewport(800, 600);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    await waitFor(() => {
      expect(root(container).style.getPropertyValue('--u')).toBe('2px');
    });
    expect(probe()).toEqual({ k: 2, narrow: true, sideOpen: false });
  });

  it('убирает --u с <html> при размонтировании', () => {
    setViewport(1280, 720);
    const { unmount } = render(<Shell />);
    unmount();
    expect(document.documentElement.style.getPropertyValue('--u')).toBe('');
  });

  it('useLayout отдаёт k, narrow и sideOpen', () => {
    setViewport(1024, 600);
    render(<Shell sideOpen />);
    expect(probe()).toEqual({ k: 3, narrow: false, sideOpen: true });
  });

  it('без слота side sideOpen не открывает ничего', () => {
    setViewport(1280, 720);
    const { container } = render(<Shell side={undefined} sideOpen />);
    expect(root(container).dataset.side).toBe('closed');
    expect(probe()).toMatchObject({ sideOpen: false });
  });

  describe('широкое окно', () => {
    it('колонка закрыта: скрыта от скринридера', () => {
      setViewport(1280, 720);
      const { container } = render(<Shell />);
      expect(root(container).dataset.side).toBe('closed');
      expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    });

    it('колонка открыта: справа, без модального окна', () => {
      setViewport(1280, 720);
      const { container } = render(<Shell sideOpen />);
      expect(root(container).dataset.side).toBe('column');
      expect(screen.getByRole('complementary', { name: 'side-label' })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('Esc колонку не закрывает', () => {
      setViewport(1280, 720);
      const onSideClose = vi.fn();
      render(<Shell sideOpen onSideClose={onSideClose} />);
      fireEvent.keyDown(screen.getByText('side-first'), { key: 'Escape' });
      expect(onSideClose).not.toHaveBeenCalled();
    });
  });

  describe('sideModal: советник окном и на широком экране (T-12)', () => {
    it('окно поверх сцены, колонки нет, зоны остаются 320', () => {
      setViewport(1280, 720);
      const { container } = render(<Shell sideOpen sideModal />);

      expect(root(container).dataset.side).toBe('modal');
      expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'side-label' })).toHaveAttribute(
        'aria-modal',
        'true',
      );
      expect(screen.getByText('side-first')).toHaveFocus();
      // useLayout: «советник окном» — ширина зон 320, а не 224.
      expect(probe()).toEqual({ k: 4, narrow: true, sideOpen: true });
    });

    it('Esc закрывает, как на узком экране', () => {
      setViewport(1280, 720);
      const onSideClose = vi.fn();
      render(<Shell sideOpen sideModal onSideClose={onSideClose} />);
      fireEvent.keyDown(screen.getByText('side-first'), { key: 'Escape' });
      expect(onSideClose).toHaveBeenCalledTimes(1);
    });

    it('без sideModal поведение прежнее: колонка', () => {
      setViewport(1280, 720);
      const { container, rerender } = render(<Shell sideOpen sideModal />);
      rerender(<Shell sideOpen sideModal={false} />);
      expect(root(container).dataset.side).toBe('column');
      expect(probe()).toEqual({ k: 4, narrow: false, sideOpen: true });
    });
  });

  describe('узкое окно (< 900 px)', () => {
    it('советник — модальное окно поверх, фокус внутри', () => {
      setViewport(800, 600);
      const { container } = render(<Shell sideOpen />);

      expect(root(container).dataset.side).toBe('modal');
      expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
      const dialog = screen.getByRole('dialog', { name: 'side-label' });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(screen.getByText('side-first')).toHaveFocus();
    });

    it('Esc и щелчок мимо окна закрывают', () => {
      setViewport(800, 600);
      const onSideClose = vi.fn();
      const { container } = render(<Shell sideOpen onSideClose={onSideClose} />);

      fireEvent.keyDown(screen.getByText('side-first'), { key: 'Escape' });
      expect(onSideClose).toHaveBeenCalledTimes(1);

      const backdrop = container.querySelector('.gs-backdrop');
      if (!backdrop) throw new Error('.gs-backdrop не найден');
      fireEvent.click(backdrop);
      expect(onSideClose).toHaveBeenCalledTimes(2);
    });

    it('Tab не выходит из окна', () => {
      setViewport(800, 600);
      render(<Shell sideOpen />);
      const first = screen.getByText('side-first');
      const last = screen.getByText('side-last');

      last.focus();
      fireEvent.keyDown(last, { key: 'Tab' });
      expect(first).toHaveFocus();

      fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
      expect(last).toHaveFocus();
    });

    it('после закрытия фокус возвращается туда, откуда открыли', () => {
      setViewport(800, 600);
      const { rerender } = render(<Shell />);
      const opener = screen.getByText('opener');
      opener.focus();

      rerender(<Shell sideOpen />);
      expect(screen.getByText('side-first')).toHaveFocus();

      rerender(<Shell sideOpen={false} />);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    });
  });

  describe('overlay', () => {
    function Overlay() {
      return (
        <div role="dialog" aria-modal="true" aria-label="overlay-label">
          <button type="button">overlay-first</button>
          <button type="button">overlay-last</button>
        </div>
      );
    }

    function inertOf(container: HTMLElement, selector: string): boolean | undefined {
      return container.querySelector<HTMLElement>(selector)?.inert;
    }

    it('поверх экрана, фон недоступен, фокус внутри', () => {
      setViewport(1280, 720);
      const { container } = render(<Shell sideOpen overlay={<Overlay />} />);

      const overlay = container.querySelector('.gs-screen > .gs-overlay');
      expect(overlay).not.toBeNull();
      expect(root(container).dataset.overlay).toBe('true');
      expect(inertOf(container, '.gs-top')).toBe(true);
      expect(inertOf(container, '.gs-main')).toBe(true);
      expect(inertOf(container, '.gs-side')).toBe(true);
      expect(screen.getByText('overlay-first')).toHaveFocus();
    });

    it('без overlay фон доступен, как раньше', () => {
      setViewport(1280, 720);
      const { container } = render(<Shell sideOpen />);
      expect(root(container).dataset.overlay).toBe('false');
      expect(container.querySelector('.gs-overlay')).toBeNull();
      expect(inertOf(container, '.gs-top')).toBe(false);
      expect(inertOf(container, '.gs-main')).toBe(false);
      expect(inertOf(container, '.gs-side')).toBe(false);
    });

    it('фокус, поставленный окном, не перебивается', () => {
      setViewport(1280, 720);
      function SelfFocus() {
        return (
          <div>
            <button type="button">overlay-first</button>
            <button
              type="button"
              ref={(el) => {
                el?.focus();
              }}
            >
              overlay-own
            </button>
          </div>
        );
      }
      render(<Shell overlay={<SelfFocus />} />);
      expect(screen.getByText('overlay-own')).toHaveFocus();
    });

    it('Tab не выходит из overlay', () => {
      setViewport(1280, 720);
      render(<Shell overlay={<Overlay />} />);
      const first = screen.getByText('overlay-first');
      const last = screen.getByText('overlay-last');

      last.focus();
      fireEvent.keyDown(last, { key: 'Tab' });
      expect(first).toHaveFocus();

      fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
      expect(last).toHaveFocus();
    });

    it('после закрытия фокус возвращается назад, фон снова доступен', () => {
      setViewport(1280, 720);
      const { container, rerender } = render(<Shell />);
      const topButton = screen.getByText('top-button');
      topButton.focus();

      rerender(<Shell overlay={<Overlay />} />);
      expect(screen.getByText('overlay-first')).toHaveFocus();

      rerender(<Shell overlay={undefined} />);
      expect(container.querySelector('.gs-overlay')).toBeNull();
      expect(inertOf(container, '.gs-top')).toBe(false);
      expect(inertOf(container, '.gs-main')).toBe(false);
      expect(topButton).toHaveFocus();
    });

    it('узкое окно: советник поверх тоже недоступен, после overlay остаётся модальным', () => {
      setViewport(800, 600);
      const { container, rerender } = render(<Shell sideOpen />);
      const sideFirst = screen.getByText('side-first');
      expect(sideFirst).toHaveFocus();

      rerender(<Shell sideOpen overlay={<Overlay />} />);
      expect(inertOf(container, '.gs-modal')).toBe(true);
      expect(screen.getByText('overlay-first')).toHaveFocus();

      rerender(<Shell sideOpen />);
      expect(inertOf(container, '.gs-modal')).toBe(false);
      expect(inertOf(container, '.gs-top')).toBe(true);
      expect(inertOf(container, '.gs-main')).toBe(true);
      expect(sideFirst).toHaveFocus();
    });
  });
});
