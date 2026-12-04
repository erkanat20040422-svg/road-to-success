import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TYPEWRITER_CPS, useTypewriter, type TypewriterOptions } from './useTypewriter';

/** Подменяет window.matchMedia: reduce — ответ на (prefers-reduced-motion: reduce). */
function mockReducedMotion(reduce: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn((query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

interface Props {
  text: string;
  options?: TypewriterOptions;
}

function setup(initialProps: Props) {
  return renderHook(({ text, options }: Props) => useTypewriter(text, options), { initialProps });
}

const TEXT = 'a'.repeat(100);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(window, 'matchMedia');
});

describe('useTypewriter', () => {
  it('по умолчанию 40 символов в секунду', () => {
    expect(TYPEWRITER_CPS).toBe(40);
    const { result } = setup({ text: TEXT });
    expect(result.current).toMatchObject({ shown: 0, done: false });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(result.current.shown).toBe(10);
    act(() => {
      vi.advanceTimersByTime(750);
    });
    expect(result.current.shown).toBe(40);
  });

  it('cps задаёт скорость', () => {
    const { result } = setup({ text: TEXT, options: { cps: 10 } });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.shown).toBe(10);
  });

  it('доходит до конца и останавливается', () => {
    const { result } = setup({ text: 'abc' });
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(result.current).toMatchObject({ shown: 3, done: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('skip показывает всё сразу', () => {
    const { result } = setup({ text: TEXT });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    act(() => {
      result.current.skip();
    });
    expect(result.current).toMatchObject({ shown: 100, done: true });
  });

  it('limit: печатает до границы, после её сдвига продолжает с того же места', () => {
    const { result, rerender } = setup({ text: TEXT, options: { limit: 10 } });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toMatchObject({ shown: 10, done: true });

    rerender({ text: TEXT, options: { limit: 30 } });
    expect(result.current).toMatchObject({ shown: 10, done: false });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(result.current.shown).toBe(20);
    act(() => {
      result.current.skip();
    });
    expect(result.current).toMatchObject({ shown: 30, done: true });

    // Граница ближе показанного: показанное остаётся.
    rerender({ text: TEXT, options: { limit: 5 } });
    expect(result.current).toMatchObject({ shown: 30, done: true });
  });

  it('новый текст печатается с нуля', () => {
    const { result, rerender } = setup({ text: TEXT });
    act(() => {
      result.current.skip();
    });
    rerender({ text: 'b'.repeat(50) });
    expect(result.current).toMatchObject({ shown: 0, done: false });
  });

  it('enabled: false — сразу целиком', () => {
    const { result } = setup({ text: TEXT, options: { enabled: false } });
    expect(result.current).toMatchObject({ shown: 100, done: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('prefers-reduced-motion — сразу целиком', () => {
    mockReducedMotion(true);
    const { result } = setup({ text: TEXT });
    expect(result.current).toMatchObject({ shown: 100, done: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('без reduced motion печатает', () => {
    mockReducedMotion(false);
    const { result } = setup({ text: TEXT });
    expect(result.current.done).toBe(false);
  });

  it('суррогатную пару показывает целиком', () => {
    const { result } = setup({ text: 'a😀b' });
    act(() => {
      vi.advanceTimersByTime(25);
    });
    expect(result.current.shown).toBe(1);
    act(() => {
      vi.advanceTimersByTime(25);
    });
    expect(result.current.shown).toBe(3);
  });
});
