import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { uiScreens } from '@/data/uiScreens';
import { AdvisorPanel, type AdvisorPanelProps } from './AdvisorPanel';
import { GameShell } from './GameShell';
import { LayoutContext, type LayoutState } from './layoutContext';

const WIDE: LayoutState = { k: 4, narrow: false, sideOpen: true };
const NARROW: LayoutState = { k: 2, narrow: true, sideOpen: true };

function renderPanel(props: Partial<AdvisorPanelProps> = {}, layout: LayoutState = WIDE) {
  const onClose = vi.fn();
  const utils = render(
    <LayoutContext.Provider value={layout}>
      <AdvisorPanel onClose={onClose} {...props}>
        {props.children ?? <p>body-text</p>}
      </AdvisorPanel>
    </LayoutContext.Provider>,
  );
  return { ...utils, onClose };
}

const JSDOM_SIZE = { w: window.innerWidth, h: window.innerHeight };
function setViewport(w: number, h: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: h });
}

describe('AdvisorPanel', () => {
  afterEach(() => {
    setViewport(JSDOM_SIZE.w, JSDOM_SIZE.h);
  });

  it.each([
    ['колонка', WIDE, 'column'],
    ['окно поверх', NARROW, 'modal'],
  ] as const)('подпись «ИИ-советник» видна: %s', (_, layout, mode) => {
    const { container } = renderPanel({}, layout);
    expect(screen.getByText(uiScreens.advisor.name)).toBeVisible();
    expect(container.querySelector('.advisor')).toHaveAttribute('data-mode', mode);
  });

  it('подпись видна и пока советник думает, и с полем «Спросить»', () => {
    renderPanel({ thinking: true, ask: { onAsk: vi.fn() } });
    expect(screen.getByText(uiScreens.advisor.name)).toBeVisible();
  });

  it('аватар — спрайт советника с выбранной эмоцией', () => {
    const { container, rerender } = renderPanel({ mood: 'hint' });
    expect(container.querySelector('[data-asset="advisor-hint"]')).not.toBeNull();

    rerender(
      <LayoutContext.Provider value={WIDE}>
        <AdvisorPanel onClose={vi.fn()} mood="approve" />
      </LayoutContext.Provider>,
    );
    expect(container.querySelector('[data-asset="advisor-approve"]')).not.toBeNull();
  });

  it('«Понятно» и крестик закрывают', () => {
    const { onClose } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: uiScreens.advisor.ok }));
    fireEvent.click(screen.getByRole('button', { name: uiScreens.advisor.close }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('тело — aria-live="polite" с текстом из children', () => {
    renderPanel();
    const body = screen.getByText('body-text').parentElement;
    expect(body).toHaveAttribute('aria-live', 'polite');
  });

  it('thinking: три точки вместо текста, фраза для скринридера', () => {
    const { container } = renderPanel({ thinking: true });
    expect(screen.queryByText('body-text')).not.toBeInTheDocument();
    const dots = container.querySelector('.advisor__dots');
    expect(dots).toHaveAttribute('aria-hidden', 'true');
    expect(dots?.children).toHaveLength(3);
    expect(screen.getByText(uiScreens.advisor.thinking)).toHaveClass('visually-hidden');
    expect(container.querySelector('.advisor__thinking')).toHaveAttribute('data-motion', 'on');
  });

  it('thinking при reduced motion — без анимации', () => {
    const matchMedia = vi.fn((query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('matchMedia', matchMedia);
    try {
      const { container } = renderPanel({ thinking: true });
      expect(container.querySelector('.advisor__thinking')).toHaveAttribute('data-motion', 'off');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('ask: поле «Спросить» под телом', () => {
    const onAsk = vi.fn();
    renderPanel({ ask: { onAsk } });
    const input = screen.getByRole('textbox', { name: uiScreens.ask.label });
    fireEvent.change(input, { target: { value: 'Как лучше начать?' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAsk).toHaveBeenCalledExactlyOnceWith('Как лучше начать?');
  });

  it('без ask поля нет', () => {
    renderPanel();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('колонка: Esc закрывает и не всплывает дальше (пауза не откроется)', () => {
    const onWindowKey = vi.fn();
    const onParentKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    try {
      const onClose = vi.fn();
      render(
        <div onKeyDown={onParentKey}>
          <AdvisorPanel onClose={onClose}>
            <p>body-text</p>
          </AdvisorPanel>
        </div>,
      );
      fireEvent.keyDown(screen.getByRole('button', { name: uiScreens.advisor.ok }), {
        key: 'Escape',
      });
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onParentKey).not.toHaveBeenCalled();
      expect(onWindowKey).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', onWindowKey);
    }
  });

  it('Esc из поля «Спросить» тоже закрывает', () => {
    const { onClose } = renderPanel({ ask: { onAsk: vi.fn() } });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('другие клавиши не перехватывает', () => {
    const onParentKey = vi.fn();
    render(
      <div onKeyDown={onParentKey}>
        <AdvisorPanel onClose={vi.fn()} />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole('button', { name: uiScreens.advisor.ok }), {
      key: 'Enter',
    });
    expect(onParentKey).toHaveBeenCalledTimes(1);
  });

  it('узкий экран в GameShell: Esc закрывает один раз (обрабатывает GameShell)', () => {
    setViewport(800, 600);
    const close = vi.fn();
    render(
      <GameShell
        top={null}
        scene={null}
        dialog={null}
        answer={null}
        side={<AdvisorPanel onClose={close} />}
        sideOpen
        onSideClose={close}
        sideLabel={uiScreens.advisor.name}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: uiScreens.advisor.name });
    expect(dialog).toContainElement(screen.getByText(uiScreens.advisor.name));
    fireEvent.keyDown(screen.getByRole('button', { name: uiScreens.advisor.ok }), {
      key: 'Escape',
    });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('autoFocus: фокус на «Понятно», когда панель открыта', async () => {
    renderPanel({ autoFocus: true });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: uiScreens.advisor.ok })).toHaveFocus();
    });
  });

  it('autoFocus в узком GameShell перебивает фокус окна на первый элемент', async () => {
    setViewport(800, 600);
    render(
      <GameShell
        top={null}
        scene={null}
        dialog={null}
        answer={null}
        side={<AdvisorPanel onClose={vi.fn()} autoFocus />}
        sideOpen
        sideLabel={uiScreens.advisor.name}
      />,
    );
    await waitFor(() => {
      expect(screen.getByRole('button', { name: uiScreens.advisor.ok })).toHaveFocus();
    });
  });

  it('autoFocus при закрытой колонке фокус не трогает', async () => {
    renderPanel({ autoFocus: true }, { ...WIDE, sideOpen: false });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(screen.getByRole('button', { name: uiScreens.advisor.ok })).not.toHaveFocus();
  });
});
