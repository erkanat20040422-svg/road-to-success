import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { uiScreens } from '@/data/uiScreens';
import { GameShell } from './GameShell';
import { PauseMenu, type PauseMenuProps } from './PauseMenu';

function renderMenu(props: Partial<PauseMenuProps> = {}) {
  const handlers = {
    onResume: vi.fn(),
    onToggleSound: vi.fn(),
    onMap: vi.fn(),
    onRestart: vi.fn(),
  };
  const utils = render(<PauseMenu sound {...handlers} {...props} />);
  return { ...utils, ...handlers };
}

const button = (name: string) => screen.getByRole('button', { name });
const active = (): HTMLElement => {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) throw new Error('нет фокуса');
  return el;
};

describe('PauseMenu', () => {
  it('модальное окно с заголовком, фокус на «Продолжить»', () => {
    renderMenu();
    const dialog = screen.getByRole('dialog', { name: uiScreens.pause.title });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(button(uiScreens.pause.resume)).toHaveFocus();
  });

  it('пункты по порядку и колбэки', () => {
    const { onResume, onToggleSound, onMap, onRestart } = renderMenu();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      uiScreens.pause.resume,
      uiScreens.pause.sound(true),
      uiScreens.pause.map,
      uiScreens.pause.restart,
    ]);
    fireEvent.click(button(uiScreens.pause.resume));
    fireEvent.click(button(uiScreens.pause.sound(true)));
    fireEvent.click(button(uiScreens.pause.map));
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onToggleSound).toHaveBeenCalledTimes(1);
    expect(onMap).toHaveBeenCalledTimes(1);
    expect(onRestart).not.toHaveBeenCalled();
  });

  it('без sound и onToggleSound пункта «Звук» нет (в игре звука нет)', () => {
    render(<PauseMenu onResume={vi.fn()} onMap={vi.fn()} onRestart={vi.fn()} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      uiScreens.pause.resume,
      uiScreens.pause.map,
      uiScreens.pause.restart,
    ]);
    fireEvent.keyDown(active(), { key: 'ArrowDown' });
    expect(button(uiScreens.pause.map)).toHaveFocus();
  });

  it('звук — переключатель с aria-pressed и подписью вкл/выкл', () => {
    const { rerender, ...handlers } = renderMenu();
    expect(button(uiScreens.pause.sound(true))).toHaveAttribute('aria-pressed', 'true');
    rerender(
      <PauseMenu
        sound={false}
        onResume={handlers.onResume}
        onToggleSound={handlers.onToggleSound}
        onMap={handlers.onMap}
        onRestart={handlers.onRestart}
      />,
    );
    expect(button(uiScreens.pause.sound(false))).toHaveAttribute('aria-pressed', 'false');
  });

  it('Esc — «Продолжить» и не всплывает', () => {
    const onParentKey = vi.fn();
    const onResume = vi.fn();
    render(
      <div onKeyDown={onParentKey}>
        <PauseMenu
          sound
          onResume={onResume}
          onToggleSound={vi.fn()}
          onMap={vi.fn()}
          onRestart={vi.fn()}
        />
      </div>,
    );
    fireEvent.keyDown(active(), { key: 'Escape' });
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onParentKey).not.toHaveBeenCalled();
  });

  it('стрелки и Tab ходят по пунктам по кругу, фокус не выходит из окна', () => {
    renderMenu();
    const resume = button(uiScreens.pause.resume);
    const restart = button(uiScreens.pause.restart);

    fireEvent.keyDown(resume, { key: 'ArrowDown' });
    expect(button(uiScreens.pause.sound(true))).toHaveFocus();
    fireEvent.keyDown(active(), { key: 'Tab' });
    expect(button(uiScreens.pause.map)).toHaveFocus();
    fireEvent.keyDown(active(), { key: 'ArrowRight' });
    expect(restart).toHaveFocus();
    fireEvent.keyDown(restart, { key: 'Tab' });
    expect(resume).toHaveFocus();
    fireEvent.keyDown(resume, { key: 'Tab', shiftKey: true });
    expect(restart).toHaveFocus();
    fireEvent.keyDown(restart, { key: 'ArrowUp' });
    expect(button(uiScreens.pause.map)).toHaveFocus();
  });

  it('«Начать заново»: сначала подтверждение, фокус на «Отмена»', () => {
    const { onRestart } = renderMenu();
    fireEvent.click(button(uiScreens.pause.restart));
    expect(onRestart).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAccessibleDescription(uiScreens.pause.confirmQuestion);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      uiScreens.pause.confirmYes,
      uiScreens.pause.confirmNo,
    ]);
    expect(button(uiScreens.pause.confirmNo)).toHaveFocus();

    fireEvent.click(button(uiScreens.pause.confirmYes));
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it('«Отмена» и Esc на шаге подтверждения возвращают в меню на «Начать заново»', () => {
    const { onResume, onRestart } = renderMenu();
    fireEvent.click(button(uiScreens.pause.restart));
    fireEvent.click(button(uiScreens.pause.confirmNo));
    expect(button(uiScreens.pause.restart)).toHaveFocus();

    fireEvent.click(button(uiScreens.pause.restart));
    fireEvent.keyDown(active(), { key: 'Escape' });
    expect(onResume).not.toHaveBeenCalled();
    expect(onRestart).not.toHaveBeenCalled();
    expect(button(uiScreens.pause.restart)).toHaveFocus();
  });

  it('на шаге подтверждения стрелки ходят между двумя кнопками', () => {
    renderMenu();
    fireEvent.click(button(uiScreens.pause.restart));
    fireEvent.keyDown(active(), { key: 'ArrowUp' });
    expect(button(uiScreens.pause.confirmYes)).toHaveFocus();
    fireEvent.keyDown(active(), { key: 'ArrowDown' });
    expect(button(uiScreens.pause.confirmNo)).toHaveFocus();
  });

  it('в overlay у GameShell: фокус на «Продолжить», после закрытия — назад на кнопку паузы', () => {
    const shell = (overlay?: ReactNode) => (
      <GameShell
        top={<button type="button">pause-opener</button>}
        scene={null}
        dialog={null}
        answer={null}
        overlay={overlay}
      />
    );
    const { rerender } = render(shell());
    const opener = button('pause-opener');
    opener.focus();

    const menu = (
      <PauseMenu
        sound
        onResume={vi.fn()}
        onToggleSound={vi.fn()}
        onMap={vi.fn()}
        onRestart={vi.fn()}
      />
    );
    rerender(shell(menu));
    expect(button(uiScreens.pause.resume)).toHaveFocus();

    rerender(shell());
    expect(opener).toHaveFocus();
  });
});
