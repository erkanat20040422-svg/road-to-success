import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASK_TIMEOUT_MS, createHttpAiPort, failureCode, type AiFallbackEvent } from './http';
import type { AiJsonRequest, AiTextRequest } from './port';
import { careerPlanRequest, hrReactionRequest } from './requests';

const SID = '3f0c9a4e-8d1b-4c2a-9e7f-1a2b3c4d5e6f';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type FetchArgs = [input: string, init: RequestInit];

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function fakeFetch(respond: () => Response | Promise<Response>) {
  return vi.fn<(...args: FetchArgs) => Promise<Response>>(() => Promise.resolve(respond()));
}

/** fetch, который не отвечает, пока его не отменят. */
function hangingFetch() {
  return vi.fn(
    (_input: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      }),
  );
}

function setup(
  fetchImpl: (input: string, init: RequestInit) => Promise<Response>,
  timeoutMs?: number,
) {
  const events: AiFallbackEvent[] = [];
  const port = createHttpAiPort({
    fetch: fetchImpl,
    sessionId: () => SID,
    onFallback: (e) => events.push(e),
    ...(timeoutMs !== undefined ? { timeoutMs } : {}),
  });
  return { port, events };
}

const textRequest = (signal?: AbortSignal): AiTextRequest => ({
  type: 'hint',
  data: { step: 'why', professionId: 'dev' },
  fallback: () => 'заготовка',
  ...(signal ? { signal } : {}),
});

const jsonRequest = (
  parse: (raw: unknown) => { n: number } | null = (raw) =>
    typeof raw === 'object' && raw !== null && 'n' in raw && typeof raw.n === 'number'
      ? { n: raw.n }
      : null,
): AiJsonRequest<{ n: number }> => ({
  type: 'interview_eval',
  data: { professionId: 'dev', interviewAnswers: ['a', 'b', 'c'] },
  parse,
  fallback: () => ({ n: -1 }),
});

describe('createHttpAiPort: запрос', () => {
  it('POST /api/ask, JSON {type, data}, Content-Type и X-Session-Id', async () => {
    const fetchMock = fakeFetch(() => json({ text: 'ok' }));
    const { port } = setup(fetchMock);
    await port.text(textRequest());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [input, init] = fetchMock.mock.calls[0] ?? ['', {}];
    expect(input).toBe('/api/ask');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Session-Id': SID });
    expect(JSON.parse(typeof init.body === 'string' ? init.body : '')).toEqual({
      type: 'hint',
      data: { step: 'why', professionId: 'dev' },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('по умолчанию — глобальный fetch и id сессии из state/session', async () => {
    const fetchMock = fakeFetch(() => json({ text: 'ok' }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      await createHttpAiPort({ onFallback: () => undefined }).text(textRequest());
      const headers = fetchMock.mock.calls[0]?.[1].headers as Record<string, string>;
      expect(headers['X-Session-Id']).toMatch(UUID_RE);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('id сессии не получился — запрос уходит без заголовка', async () => {
    const fetchMock = fakeFetch(() => json({ text: 'ok' }));
    const port = createHttpAiPort({
      fetch: fetchMock,
      sessionId: () => {
        throw new Error('no storage');
      },
    });
    await expect(port.text(textRequest())).resolves.toEqual({ value: 'ok', source: 'ai' });
    expect(fetchMock.mock.calls[0]?.[1].headers).toEqual({ 'Content-Type': 'application/json' });
  });
});

describe('createHttpAiPort: ответ 200', () => {
  it('text → source: ai, пробелы по краям убраны', async () => {
    const { port, events } = setup(fakeFetch(() => json({ text: '  Ответ модели \n' })));
    await expect(port.text(textRequest())).resolves.toEqual({
      value: 'Ответ модели',
      source: 'ai',
    });
    expect(events).toEqual([]);
  });

  it('json → parse → source: ai', async () => {
    const parse = vi.fn((raw: unknown) => (raw && typeof raw === 'object' ? { n: 5 } : null));
    const { port } = setup(fakeFetch(() => json({ json: { n: 5, extra: 1 } })));
    await expect(port.json(jsonRequest(parse))).resolves.toEqual({ value: { n: 5 }, source: 'ai' });
    expect(parse).toHaveBeenCalledWith({ n: 5, extra: 1 });
  });

  it('с настоящими запросами T-17: hr_reaction и career_plan', async () => {
    const plan = {
      steps: [1, 2, 3].map((i) => ({ period: `p${String(i)}`, title: 't', actions: ['a'] })),
      risks: [],
      first_step: 'f',
    };
    const { port } = setup(fakeFetch(() => json({ json: plan })));
    const answer = await port.json(
      careerPlanRequest({ professionId: 'dev', goal: 'g', skills: ['Алгоритмы'] }),
    );
    expect(answer).toEqual({ value: plan, source: 'ai' });

    const hr = setup(fakeFetch(() => json({ text: 'Отлично.' })));
    const reaction = await hr.port.text(
      hrReactionRequest({ professionId: 'dev', questionIndex: 0, answer: 'да' }),
    );
    expect(reaction).toEqual({ value: 'Отлично.', source: 'ai' });
  });
});

describe('createHttpAiPort: любой сбой → фолбэк', () => {
  it.each([
    [400, 'bad_request'],
    [400, 'unknown_type'],
    [400, 'invalid_data'],
    [405, 'method_not_allowed'],
    [413, 'too_large'],
    [415, 'unsupported_media_type'],
    [429, 'rate_limited'],
    [500, 'internal'],
    [502, 'provider_error'],
    [502, 'bad_model_output'],
    [503, 'ai_unavailable'],
    [504, 'timeout'],
  ])('%i %s', async (status, error) => {
    const body = error === 'invalid_data' ? { error, field: 'data.why' } : { error };
    const headers: Record<string, string> = status === 429 ? { 'Retry-After': '90' } : {};

    const text = setup(fakeFetch(() => json(body, status, headers)));
    await expect(text.port.text(textRequest())).resolves.toEqual({
      value: 'заготовка',
      source: 'fallback',
    });
    expect(text.events).toEqual([{ type: 'hint', failure: { kind: 'http', status, code: error } }]);

    const parse = vi.fn(() => ({ n: 1 }));
    const json_ = setup(fakeFetch(() => json(body, status, headers)));
    await expect(json_.port.json(jsonRequest(parse))).resolves.toEqual({
      value: { n: -1 },
      source: 'fallback',
    });
    expect(parse).not.toHaveBeenCalled();
  });

  it('не-200 с телом не из docs/api.md — код не берётся', async () => {
    const { port, events } = setup(
      fakeFetch(() => new Response('<html>Bad Gateway</html>', { status: 502 })),
    );
    await expect(port.text(textRequest())).resolves.toMatchObject({ source: 'fallback' });
    expect(events[0]?.failure).toEqual({ kind: 'http', status: 502 });

    const odd = setup(fakeFetch(() => json({ error: 'Ключ sk-… не подошёл' }, 502)));
    await odd.port.text(textRequest());
    expect(odd.events[0]?.failure).toEqual({ kind: 'http', status: 502 });
  });

  it('сеть: fetch отклонён', async () => {
    const { port, events } = setup(vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(port.text(textRequest())).resolves.toEqual({
      value: 'заготовка',
      source: 'fallback',
    });
    expect(events[0]?.failure).toEqual({ kind: 'network' });
  });

  it('200, но тело не JSON', async () => {
    const { port, events } = setup(
      fakeFetch(() => new Response('{"text": "обрыв', { status: 200 })),
    );
    await expect(port.text(textRequest())).resolves.toMatchObject({ source: 'fallback' });
    expect(events[0]?.failure).toEqual({ kind: 'bad_body' });
  });

  it.each([
    ['нет поля text', {}],
    ['пустой text', { text: '' }],
    ['text из пробелов', { text: '  \n ' }],
    ['text не строка', { text: 42 }],
    ['пришёл json вместо text', { json: { a: 1 } }],
    ['тело — массив', ['text']],
    ['тело — null', null],
  ])('text: %s', async (_, body) => {
    const { port, events } = setup(fakeFetch(() => json(body)));
    await expect(port.text(textRequest())).resolves.toEqual({
      value: 'заготовка',
      source: 'fallback',
    });
    expect(events[0]?.failure).toEqual({ kind: 'no_answer' });
  });

  it('json: нет поля json', async () => {
    const { port, events } = setup(fakeFetch(() => json({ text: '{"n": 1}' })));
    await expect(port.json(jsonRequest())).resolves.toEqual({
      value: { n: -1 },
      source: 'fallback',
    });
    expect(events[0]?.failure).toEqual({ kind: 'no_answer' });
  });

  it('json: parse вернул null', async () => {
    const { port, events } = setup(fakeFetch(() => json({ json: { n: 'пять' } })));
    await expect(port.json(jsonRequest())).resolves.toEqual({
      value: { n: -1 },
      source: 'fallback',
    });
    expect(events[0]?.failure).toEqual({ kind: 'bad_shape' });
  });

  it('json: parse бросил — тоже фолбэк', async () => {
    const { port, events } = setup(fakeFetch(() => json({ json: {} })));
    const answer = await port.json(
      jsonRequest(() => {
        throw new Error('oops');
      }),
    );
    expect(answer.source).toBe('fallback');
    expect(events[0]?.failure).toEqual({ kind: 'bad_shape' });
  });

  it('fallback зовётся, только если ответа модели нет', async () => {
    const fallback = vi.fn(() => 'заготовка');
    const { port } = setup(fakeFetch(() => json({ text: 'ответ' })));
    await port.text({ ...textRequest(), fallback });
    expect(fallback).not.toHaveBeenCalled();
  });
});

describe('createHttpAiPort: таймаут и отмена', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it(`таймаут ${String(ASK_TIMEOUT_MS / 1000)} с → фолбэк`, async () => {
    const fetchMock = hangingFetch();
    const { port, events } = setup(fetchMock);
    let settled = false;
    const promise = port.text(textRequest()).finally(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(ASK_TIMEOUT_MS - 1);
    expect(settled).toBe(false);
    expect(fetchMock.mock.calls[0]?.[1].signal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toEqual({ value: 'заготовка', source: 'fallback' });
    expect(events[0]?.failure).toEqual({ kind: 'timeout' });
  });

  it('таймаут, пока читается тело ответа', async () => {
    const { port, events } = setup(
      vi.fn((_input: string, init: RequestInit) => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            init.signal?.addEventListener('abort', () => {
              controller.error(new DOMException('Aborted', 'AbortError'));
            });
          },
        });
        return Promise.resolve(new Response(body, { status: 200 }));
      }),
    );
    const promise = port.text(textRequest());
    await vi.advanceTimersByTimeAsync(ASK_TIMEOUT_MS);
    await expect(promise).resolves.toMatchObject({ source: 'fallback' });
    expect(events[0]?.failure).toEqual({ kind: 'timeout' });
  });

  it('свой таймаут из опций', async () => {
    const { port, events } = setup(hangingFetch(), 1000);
    const promise = port.json(jsonRequest());
    await vi.advanceTimersByTimeAsync(1000);
    await expect(promise).resolves.toEqual({ value: { n: -1 }, source: 'fallback' });
    expect(events[0]?.failure).toEqual({ kind: 'timeout' });
  });

  it('после ответа таймер снят', async () => {
    const { port } = setup(fakeFetch(() => json({ text: 'ok' })));
    await port.text(textRequest());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('внешняя отмена во время запроса → AbortError, без фолбэка', async () => {
    const fetchMock = hangingFetch();
    const fallback = vi.fn(() => 'заготовка');
    const { port, events } = setup(fetchMock);
    const controller = new AbortController();
    const promise = port.text({ ...textRequest(controller.signal), fallback });

    await vi.advanceTimersByTimeAsync(1000);
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock.mock.calls[0]?.[1].signal?.aborted).toBe(true);
    expect(fallback).not.toHaveBeenCalled();
    expect(events).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('отменён до вызова → AbortError, fetch не зовётся', async () => {
    const fetchMock = hangingFetch();
    const { port } = setup(fetchMock);
    const controller = new AbortController();
    controller.abort();
    await expect(port.text(textRequest(controller.signal))).rejects.toMatchObject({
      name: 'AbortError',
    });
    await expect(port.json({ ...jsonRequest(), signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('отмена, когда ответ уже пришёл, но промис ещё не отдан → AbortError', async () => {
    const controller = new AbortController();
    const { port } = setup(
      vi.fn(() => {
        controller.abort();
        return Promise.resolve(json({ text: 'поздно' }));
      }),
    );
    await expect(port.text(textRequest(controller.signal))).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

describe('приватность: в консоли только тип и код', () => {
  const SECRET_PLAYER = 'Секрет игрока 12345';
  const SECRET_MODEL = 'Секрет модели 67890';
  const methods = ['log', 'info', 'warn', 'error', 'debug'] as const;

  function consoleOutput(spies: readonly { mock: { calls: unknown[][] } }[]): string {
    return spies
      .flatMap((s) => s.mock.calls.flat())
      .map(String)
      .join('\n');
  }

  it('по умолчанию — console.warn с типом и кодом, без текста игрока и модели', async () => {
    const spies = methods.map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    try {
      const responses = [
        () => json({ error: 'ai_unavailable' }, 503),
        () => json({ error: 'invalid_data', field: 'data.answer' }, 400),
        () => json({ text: '' }),
        () => new Response(SECRET_MODEL, { status: 200 }),
        () => new Response(`<p>${SECRET_MODEL}</p>`, { status: 502 }),
      ];
      for (const respond of responses) {
        const port = createHttpAiPort({ fetch: fakeFetch(respond), sessionId: () => SID });
        await port.text(
          hrReactionRequest({ professionId: 'dev', questionIndex: 1, answer: SECRET_PLAYER }),
        );
      }
      const jsonPort = createHttpAiPort({
        fetch: fakeFetch(() => json({ json: { verdict: SECRET_MODEL } })),
        sessionId: () => SID,
      });
      await jsonPort.json({ ...jsonRequest(), data: { answers: [SECRET_PLAYER] } });

      const output = consoleOutput(spies);
      expect(output).not.toContain(SECRET_PLAYER);
      expect(output).not.toContain(SECRET_MODEL);
      expect(output).not.toContain(SID);
      expect(spies[2]?.mock.calls.map((c) => c.join(' '))).toEqual([
        '[ai] hr_reaction: fallback (503 ai_unavailable)',
        '[ai] hr_reaction: fallback (400 invalid_data)',
        '[ai] hr_reaction: fallback (no_answer)',
        '[ai] hr_reaction: fallback (bad_body)',
        '[ai] hr_reaction: fallback (502)',
        '[ai] interview_eval: fallback (bad_shape)',
      ]);
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });

  it('удачный ответ ничего не пишет в консоль', async () => {
    const spies = methods.map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    try {
      const port = createHttpAiPort({
        fetch: fakeFetch(() => json({ text: SECRET_MODEL })),
        sessionId: () => SID,
      });
      await port.text(textRequest());
      expect(consoleOutput(spies)).toBe('');
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });

  it('failureCode', () => {
    expect(failureCode({ kind: 'http', status: 429, code: 'rate_limited' })).toBe(
      '429 rate_limited',
    );
    expect(failureCode({ kind: 'http', status: 502 })).toBe('502');
    expect(failureCode({ kind: 'timeout' })).toBe('timeout');
  });
});
