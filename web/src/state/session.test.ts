import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_KEY, getSessionId, newSessionId, readOrCreateSessionId } from './session';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const FIXED = '11111111-2222-4333-8444-555555555555';

const brokenStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
} as unknown as Storage;

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getSessionId', () => {
  it('стабилен между вызовами и лежит в localStorage', () => {
    const id = getSessionId();
    expect(id).toMatch(UUID_V4);
    expect(getSessionId()).toBe(id);
    expect(localStorage.getItem(SESSION_KEY)).toBe(id);
  });

  it('без хранилища id живёт во вкладке и не меняется', async () => {
    vi.resetModules();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const fresh = await import('./session');
    const id = fresh.getSessionId();
    expect(id).toMatch(UUID_V4);
    expect(fresh.getSessionId()).toBe(id);
  });
});

describe('readOrCreateSessionId', () => {
  it('берёт сохранённый id', () => {
    localStorage.setItem(SESSION_KEY, FIXED);
    expect(readOrCreateSessionId(localStorage)).toBe(FIXED);
  });

  it('мусор в ключе заменяет новым id', () => {
    localStorage.setItem(SESSION_KEY, 'not-a-uuid');
    const id = readOrCreateSessionId(localStorage, () => FIXED);
    expect(id).toBe(FIXED);
    expect(localStorage.getItem(SESSION_KEY)).toBe(FIXED);
  });

  it('без хранилища или при исключениях всё равно возвращает id', () => {
    expect(readOrCreateSessionId(null, () => FIXED)).toBe(FIXED);
    expect(readOrCreateSessionId(brokenStorage, () => FIXED)).toBe(FIXED);
  });
});

describe('newSessionId', () => {
  it('UUID v4 через randomUUID', () => {
    expect(newSessionId()).toMatch(UUID_V4);
    expect(newSessionId()).not.toBe(newSessionId());
  });

  it('без randomUUID (не https) — UUID v4 из getRandomValues', () => {
    const source = { getRandomValues: crypto.getRandomValues.bind(crypto) } as Pick<
      Crypto,
      'getRandomValues'
    >;
    expect(newSessionId(source)).toMatch(UUID_V4);

    const zeros = {
      getRandomValues: <T extends ArrayBufferView | null>(array: T) => array,
    } as Pick<Crypto, 'getRandomValues'>;
    expect(newSessionId(zeros)).toBe('00000000-0000-4000-8000-000000000000');
  });
});
