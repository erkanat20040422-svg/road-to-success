import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RotateHint } from './RotateHint';

const initial = { w: window.innerWidth, h: window.innerHeight };

function setViewport(w: number, h: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
}

const props = { title: 'Поверни', text: 'Так удобнее', dismiss: 'Играть так' };

function setTouch(touch: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: touch && query === '(pointer: coarse)',
  }));
}

describe('RotateHint', () => {
  beforeEach(() => {
    setTouch(true);
  });

  afterEach(() => {
    setViewport(initial.w, initial.h);
    vi.unstubAllGlobals();
  });

  it('телефон вертикально: подсказка, кнопка её закрывает', () => {
    setViewport(375, 812);
    render(<RotateHint {...props} />);
    expect(screen.getByRole('dialog', { name: 'Поверни' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Играть так' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ноутбук и телефон горизонтально: подсказки нет', () => {
    setViewport(1280, 720);
    const { unmount } = render(<RotateHint {...props} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();
    setViewport(812, 375);
    render(<RotateHint {...props} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('узкое окно на компьютере (мышь): подсказки нет', () => {
    setTouch(false);
    setViewport(375, 812);
    render(<RotateHint {...props} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
