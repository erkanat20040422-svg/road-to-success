import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressProvider } from './ProgressProvider';
import { initialProgress } from './reducer';
import { getSessionId, SESSION_KEY } from './session';
import { PROGRESS_KEY, SAVE_DELAY_MS } from './storage';
import { finished, quizDone } from './testing';
import { useProgress } from './useProgress';

const stored = () => {
  const raw = localStorage.getItem(PROGRESS_KEY);
  return raw === null ? null : (JSON.parse(raw) as unknown);
};

function setup(storage?: Storage | null) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ProgressProvider storage={storage}>{children}</ProgressProvider>
  );
  return renderHook(() => useProgress(), { wrapper });
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useProgress', () => {
  it('вне провайдера бросает понятную ошибку', () => {
    // React в dev-режиме ещё и пробрасывает ошибку в window и console: глушим, чтобы не шуметь в выводе.
    const silence = (event: ErrorEvent) => {
      event.preventDefault();
    };
    window.addEventListener('error', silence);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useProgress())).toThrow(/ProgressProvider/);
    window.removeEventListener('error', silence);
  });
});

describe('ProgressProvider', () => {
  it('без сохранения начинает с пустого прогресса', () => {
    const { result } = setup();
    expect(result.current.progress).toEqual(initialProgress());
  });

  it('продолжает с сохранённого прогресса', () => {
    const p = finished();
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
    function Stage() {
      return <p>{useProgress().progress.stage}</p>;
    }
    render(
      <ProgressProvider>
        <Stage />
      </ProgressProvider>,
    );
    expect(screen.getByText('final')).toBeInTheDocument();
  });

  it('изменения сохраняются с задержкой', () => {
    const { result } = setup();
    act(() => {
      result.current.dispatch({ type: 'setConsent', consent: true });
    });
    expect(result.current.progress.consent).toBe(true);
    expect(stored()).toBeNull();
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS);
    });
    expect(stored()).toEqual(result.current.progress);
  });

  it('dispatch стабилен, недопустимое действие не меняет объект прогресса', () => {
    const { result } = setup();
    const { progress, dispatch } = result.current;
    act(() => {
      dispatch({ type: 'goToStage', stage: 'final' });
    });
    expect(result.current.progress).toBe(progress);
    expect(result.current.dispatch).toBe(dispatch);
  });

  it('«Начать заново» стирает ключ, но не id сессии', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(quizDone()));
    const sid = getSessionId();
    const { result } = setup();
    act(() => {
      result.current.dispatch({ type: 'restart' });
    });
    expect(result.current.progress).toEqual(initialProgress());
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS);
    });
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(localStorage.getItem(SESSION_KEY)).toBe(sid);
    expect(getSessionId()).toBe(sid);
  });

  it('уход со страницы записывает отложенное сразу', () => {
    const { result } = setup();
    act(() => {
      result.current.dispatch({ type: 'setSound', sound: false });
    });
    window.dispatchEvent(new Event('pagehide'));
    expect(stored()).toMatchObject({ settings: { sound: false } });
  });

  it('размонтирование записывает отложенное', () => {
    const { result, unmount } = setup();
    act(() => {
      result.current.dispatch({ type: 'setSound', sound: false });
    });
    unmount();
    expect(stored()).toMatchObject({ settings: { sound: false } });
  });

  it('работает без хранилища и со сломанным хранилищем', () => {
    const broken = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    } as unknown as Storage;

    for (const storage of [null, broken]) {
      const { result, unmount } = setup(storage);
      act(() => {
        result.current.dispatch({ type: 'setConsent', consent: true });
      });
      act(() => {
        vi.advanceTimersByTime(SAVE_DELAY_MS);
      });
      expect(result.current.progress.consent).toBe(true);
      expect(() => {
        unmount();
      }).not.toThrow();
    }
    expect(stored()).toBeNull();
  });
});
