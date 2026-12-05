// Помощники для тестов и dev-страниц движка: хранилище с готовым прогрессом и ИИ с задержкой.
// В игру не импортируются.
import type { AiAnswer, AiPort, AiJsonRequest, AiTextRequest } from '@/ai/port';
import {
  initialProgress,
  PROGRESS_KEY,
  progressReducer,
  RIASEC_KEYS,
  type HeroLook,
  type Progress,
  type ProgressAction,
} from '@/state';

/** Storage в памяти (как localStorage, но без браузера). */
export function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => {
      data.clear();
    },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

/** Прогресс после действий (по умолчанию — с пустого). */
export function progressAfter(
  actions: readonly ProgressAction[],
  from: Progress = initialProgress(),
): Progress {
  return actions.reduce(progressReducer, from);
}

/** Игрок прошёл старт, тест и выбрал профессию: уровни открыты. */
export function readyForLevels(professionId = 'mech', look: HeroLook = 0): Progress {
  return progressAfter([
    { type: 'setConsent', consent: true },
    { type: 'setHeroLook', look },
    ...RIASEC_KEYS.map((answer): ProgressAction => ({ type: 'answerHolland', answer })),
    { type: 'pickProfession', professionId },
  ]);
}

/** Как readyForLevels, и этап «Выбор профессии» пройден: на карте следующая — уровень 1. */
export function levelsOpen(professionId = 'mech', look: HeroLook = 0): Progress {
  return progressAfter(
    [
      { type: 'setWhyText', text: 'why' },
      { type: 'setWhyFeedback', feedback: 'feedback' },
    ],
    readyForLevels(professionId, look),
  );
}

/** Хранилище, из которого ProgressProvider прочитает этот прогресс. */
export function storageWith(progress: Progress): Storage {
  return memoryStorage({ [PROGRESS_KEY]: JSON.stringify(progress) });
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });
}

/**
 * Порт-заглушка с задержкой: через `ms` отдаёт `answer(type)` как ответ модели, а без него —
 * заготовку. Отмена — AbortError, как в контракте AiPort.
 */
export function delayedAiPort(ms: number, answer?: (type: string) => string | undefined): AiPort {
  return {
    async text(request: AiTextRequest): Promise<AiAnswer<string>> {
      await wait(ms, request.signal);
      const value = answer?.(request.type);
      return value === undefined
        ? { value: request.fallback(), source: 'fallback' }
        : { value, source: 'ai' };
    },
    async json<T>(request: AiJsonRequest<T>): Promise<AiAnswer<T>> {
      await wait(ms, request.signal);
      return { value: request.fallback(), source: 'fallback' };
    },
  };
}
