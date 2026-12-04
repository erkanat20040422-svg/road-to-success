import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialProgress } from './reducer';
import {
  PROGRESS_KEY,
  SAVE_DELAY_MS,
  clearProgress,
  createProgressSaver,
  getStorage,
  isPristine,
  loadProgress,
  parseProgress,
} from './storage';
import { finished, quizDone, run, withProfession } from './testing';
import type { Progress } from './types';

/** Хранилище, у которого падает всё. */
const brokenStorage = {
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

/** Сохранённый прогресс как обычный объект, чтобы портить отдельные поля. */
const saved = (p: Progress = finished()) =>
  JSON.parse(JSON.stringify(p)) as Record<string, unknown>;

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('getStorage', () => {
  it('возвращает localStorage', () => {
    expect(getStorage()).toBe(window.localStorage);
  });

  it('если доступ к localStorage бросает — null', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(getStorage()).toBeNull();
  });
});

describe('loadProgress', () => {
  it('нет хранилища или ключа — пустой прогресс', () => {
    expect(loadProgress(null)).toEqual(initialProgress());
    expect(loadProgress(localStorage)).toEqual(initialProgress());
  });

  it('читает сохранённый прогресс', () => {
    const p = finished();
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
    expect(loadProgress(localStorage)).toEqual(p);
  });

  it('битый JSON — пустой прогресс', () => {
    localStorage.setItem(PROGRESS_KEY, '{"version":1,');
    expect(loadProgress(localStorage)).toEqual(initialProgress());
  });

  it('чужая версия — пустой прогресс', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...saved(), version: 2 }));
    expect(loadProgress(localStorage)).toEqual(initialProgress());
  });

  it('хранилище бросает при чтении — пустой прогресс', () => {
    expect(loadProgress(brokenStorage)).toEqual(initialProgress());
  });
});

describe('parseProgress', () => {
  it('отбрасывает лишние поля', () => {
    const p = withProfession();
    expect(parseProgress({ ...saved(p), extra: 1, hero: { look: 0, hat: true } })).toEqual(p);
  });

  it('недоступный сохранённый этап заменяет первым незавершённым', () => {
    expect(parseProgress({ ...saved(quizDone()), stage: 'final' })?.stage).toBe('profession');
  });

  it('прогресс без необязательных полей и с частичными «почему» и планом', () => {
    const p = run(
      [
        { type: 'setWhyText', text: 'Потому что' },
        { type: 'setPlanDraft', goal: 'Цель', skills: ['A'] },
      ],
      withProfession(),
    );
    expect(parseProgress(saved(p))).toEqual(p);
  });

  const okLevel = { stars: 1, score: 1, max: 1, done: true, answers: {} };
  const broken: [string, (raw: Record<string, unknown>) => unknown][] = [
    ['не объект', () => 'progress'],
    ['null', () => null],
    ['массив', () => []],
    ['нет версии', (raw) => ({ ...raw, version: undefined })],
    ['согласие не boolean', (raw) => ({ ...raw, consent: 'yes' })],
    ['герой не объект', (raw) => ({ ...raw, hero: 1 })],
    ['внешность вне 0–3', (raw) => ({ ...raw, hero: { look: 9 } })],
    ['неизвестный этап', (raw) => ({ ...raw, stage: 'boss' })],
    ['тест не объект', (raw) => ({ ...raw, holland: null })],
    ['ответы теста не массив', (raw) => ({ ...raw, holland: { answers: 'IIRASC' } })],
    ['лишние ответы теста', (raw) => ({ ...raw, holland: { answers: Array(7).fill('R') } })],
    ['чужой ключ в ответах', (raw) => ({ ...raw, holland: { answers: ['Z'] } })],
    ['неизвестная профессия', (raw) => ({ ...raw, professionId: 'astronaut' })],
    ['отзыв не объект', (raw) => ({ ...raw, feedback: 5 })],
    ['оценка вне 0–5', (raw) => ({ ...raw, feedback: { rating: 7, text: '' } })],
    ['текст отзыва не строка', (raw) => ({ ...raw, feedback: { rating: 1, text: 1 } })],
    ['настройки не объект', (raw) => ({ ...raw, settings: [] })],
    ['звук не boolean', (raw) => ({ ...raw, settings: { sound: 1 } })],
    ['уровни не объект', (raw) => ({ ...raw, levels: [] })],
    ['неизвестный уровень', (raw) => ({ ...raw, levels: { level9: okLevel } })],
    ['уровень не объект', (raw) => ({ ...raw, levels: { level1: true } })],
    ['звёзды уровня вне 0–3', (raw) => ({ ...raw, levels: { level1: { ...okLevel, stars: 5 } } })],
    ['очки не число', (raw) => ({ ...raw, levels: { level1: { ...okLevel, score: '1' } } })],
    ['максимум не число', (raw) => ({ ...raw, levels: { level1: { ...okLevel, max: null } } })],
    ['done не boolean', (raw) => ({ ...raw, levels: { level1: { ...okLevel, done: 1 } } })],
    [
      'ответы шагов не объект',
      (raw) => ({ ...raw, levels: { level1: { ...okLevel, answers: [] } } }),
    ],
    ['«почему» не объект', (raw) => ({ ...raw, why: 'текст' })],
    ['текст «почему» не строка', (raw) => ({ ...raw, why: { text: 1 } })],
    ['фидбек «почему» не строка', (raw) => ({ ...raw, why: { text: 'a', feedback: 2 } })],
    ['план не объект', (raw) => ({ ...raw, plan: 'план' })],
    ['цель не строка', (raw) => ({ ...raw, plan: { goal: 1, skills: [] } })],
    [
      'больше четырёх навыков',
      (raw) => ({ ...raw, plan: { goal: 'a', skills: ['1', '2', '3', '4', '5'] } }),
    ],
    [
      'результат плана не объект',
      (raw) => ({ ...raw, plan: { goal: 'a', skills: [], result: 'x' } }),
    ],
    [
      'шаги плана не массив',
      (raw) => ({
        ...raw,
        plan: { goal: 'a', skills: [], result: { steps: {}, risks: [], first_step: '' } },
      }),
    ],
    [
      'шаг плана без действий',
      (raw) => ({
        ...raw,
        plan: {
          goal: 'a',
          skills: [],
          result: { steps: [{ period: '0–1', title: 't' }], risks: [], first_step: '' },
        },
      }),
    ],
    [
      'шаг плана не объект',
      (raw) => ({
        ...raw,
        plan: { goal: 'a', skills: [], result: { steps: ['шаг'], risks: [], first_step: '' } },
      }),
    ],
  ];

  it.each(broken)('%s — null', (_name, corrupt) => {
    expect(parseProgress(corrupt(saved()))).toBeNull();
  });

  it('испорченный прогресс в хранилище — пустой прогресс', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...saved(), levels: { level1: true } }));
    expect(loadProgress(localStorage)).toEqual(initialProgress());
  });
});

describe('clearProgress', () => {
  it('удаляет ключ', () => {
    localStorage.setItem(PROGRESS_KEY, '{}');
    localStorage.setItem('other', 'keep');
    clearProgress(localStorage);
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(localStorage.getItem('other')).toBe('keep');
  });

  it('не падает без хранилища и при исключении', () => {
    expect(() => {
      clearProgress(null);
      clearProgress(brokenStorage);
    }).not.toThrow();
  });
});

describe('isPristine', () => {
  it('true только для нетронутого прогресса', () => {
    expect(isPristine(initialProgress())).toBe(true);
    expect(isPristine(run([{ type: 'setSound', sound: false }]))).toBe(false);
    expect(
      isPristine(
        run([
          { type: 'setConsent', consent: true },
          { type: 'setConsent', consent: false },
        ]),
      ),
    ).toBe(true);
  });
});

describe('createProgressSaver', () => {
  const stored = () => {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('пишет с задержкой, а не сразу', () => {
    const saver = createProgressSaver(localStorage);
    const p = quizDone();
    saver.save(p);
    expect(stored()).toBeNull();
    vi.advanceTimersByTime(SAVE_DELAY_MS - 1);
    expect(stored()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(stored()).toEqual(p);
  });

  it('частые изменения дают одну запись последнего состояния', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const saver = createProgressSaver(localStorage);
    const a = quizDone();
    const b = withProfession();
    saver.save(a);
    vi.advanceTimersByTime(100);
    saver.save(b);
    vi.advanceTimersByTime(SAVE_DELAY_MS);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(stored()).toEqual(b);
  });

  it('flush пишет сразу, cancel отменяет', () => {
    const saver = createProgressSaver(localStorage);
    saver.save(quizDone());
    saver.flush();
    expect(stored()).toEqual(quizDone());

    saver.save(withProfession());
    saver.cancel();
    vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
    expect(stored()).toEqual(quizDone());

    saver.flush();
    expect(stored()).toEqual(quizDone());
  });

  it('исключение при записи не роняет игру, следующие записи пробуются снова', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    const saver = createProgressSaver(localStorage);
    saver.save(quizDone());
    expect(() => vi.advanceTimersByTime(SAVE_DELAY_MS)).not.toThrow();
    expect(stored()).toBeNull();

    saver.save(withProfession());
    vi.advanceTimersByTime(SAVE_DELAY_MS);
    expect(setItem).toHaveBeenCalledTimes(2);
    expect(stored()).toEqual(withProfession());
  });

  it('пустой прогресс сразу стирает ключ и отменяет отложенную запись', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(finished()));
    const saver = createProgressSaver(localStorage);
    saver.save(withProfession());
    saver.save(initialProgress());
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    vi.advanceTimersByTime(SAVE_DELAY_MS);
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
  });

  it('без хранилища и со сломанным хранилищем не падает', () => {
    for (const storage of [null, brokenStorage]) {
      const saver = createProgressSaver(storage);
      saver.save(quizDone());
      expect(() => vi.advanceTimersByTime(SAVE_DELAY_MS)).not.toThrow();
      expect(() => {
        saver.save(initialProgress());
      }).not.toThrow();
    }
  });
});
