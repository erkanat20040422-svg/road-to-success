// Помощники тестов движка с DOM: без анимаций, чтение диалога, варианты, прогресс.
// Только для тестов (тянет Testing Library и vitest), dev-страницы берут engine/testing.ts.
import { fireEvent, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { vi } from 'vitest';
import { useProgress, type Progress } from '@/state';

/** Как у игрока с prefers-reduced-motion: текст печатается сразу, onTyped — сразу. */
export function stubReducedMotion(): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

/** Сообщает прогресс после каждого рендера: `seen.mock.lastCall`. */
export function ProgressProbe({ onProgress }: { onProgress: (p: Progress) => void }) {
  const { progress } = useProgress();
  useEffect(() => {
    onProgress(progress);
  });
  return null;
}

/** Спай для ProgressProbe и чтение последнего прогресса. */
export function progressSpy() {
  const seen = vi.fn<(p: Progress) => void>();
  const now = (): Progress => {
    const last = seen.mock.lastCall?.[0];
    if (!last) throw new Error('no progress yet');
    return last;
  };
  return { seen, now };
}

/** Enter мимо полей и кнопок: «дальше» в диалоге. */
export function enter(): void {
  fireEvent.keyDown(document.body, { key: 'Enter' });
}

/** Текст в зоне диалога целиком: «Имя: реплика» (скрытая строка для экранного диктора). */
export function dialogSays(): string {
  return document.querySelector('.gs-dialog .pt > .visually-hidden')?.textContent ?? '';
}

const squash = (text: string) => text.replace(/\s+/g, '');

/** Вариант ответа по тексту: в имени кнопки ещё номер («1.») и переносы строк. */
export function option(text: string, scope: Pick<typeof screen, 'getByRole'> = screen) {
  return scope.getByRole('button', { name: (name) => squash(name).endsWith(squash(text)) });
}
