import { useCallback, useEffect, useState } from 'react';
import { usePrefersReducedMotion } from '@/ui/SceneSprite';

/** Скорость печати по умолчанию, символов в секунду. */
export const TYPEWRITER_CPS = 40;

export interface TypewriterOptions {
  /** Символов в секунду. */
  cps?: number;
  /** false — текст сразу целиком. При prefers-reduced-motion тоже сразу. */
  enabled?: boolean;
  /**
   * До какого символа печатать (по умолчанию весь текст). Листание страниц: печать идёт до конца
   * страницы, на следующей продолжается с того же места. Уменьшение не прячет уже показанное.
   */
  limit?: number;
}

export interface Typewriter {
  /** Сколько символов текста показано (индекс UTF-16, не режет суррогатные пары). */
  shown: number;
  /** Показано всё до limit. */
  done: boolean;
  /** Показать всё до limit сразу. */
  skip: () => void;
}

interface State {
  text: string;
  count: number;
}

/** Следующая граница символа: суррогатную пару показываем целиком. */
function nextBoundary(text: string, count: number): number {
  const code = text.charCodeAt(count);
  return code >= 0xd800 && code <= 0xdbff ? count + 2 : count + 1;
}

/**
 * Печать по буквам. Смена `text` начинает печать заново. Нераскрытые символы компонент рисует
 * прозрачными на своих местах, поэтому раскладка не прыгает.
 */
export function useTypewriter(text: string, options: TypewriterOptions = {}): Typewriter {
  const { cps = TYPEWRITER_CPS, enabled = true } = options;
  const target = Math.max(0, Math.min(options.limit ?? text.length, text.length));
  const reducedMotion = usePrefersReducedMotion();
  const instant = !enabled || reducedMotion;

  const [state, setState] = useState<State>({ text, count: 0 });
  // Новый текст — с нуля (сброс во время рендера, без лишнего кадра со старым счётом).
  if (state.text !== text) setState({ text, count: 0 });
  const count = state.text === text ? state.count : 0;

  const shown = instant ? Math.max(count, target) : count;
  const done = shown >= target;

  useEffect(() => {
    if (instant || done) return;
    const id = window.setInterval(
      () => {
        setState((prev) =>
          prev.text !== text || prev.count >= target
            ? prev
            : { text, count: Math.min(target, nextBoundary(text, prev.count)) },
        );
      },
      1000 / Math.max(1, cps),
    );
    return () => {
      window.clearInterval(id);
    };
  }, [text, target, cps, instant, done]);

  const skip = useCallback(() => {
    setState((prev) => ({
      text,
      count: Math.max(prev.text === text ? prev.count : 0, target),
    }));
  }, [text, target]);

  return { shown, done, skip };
}
