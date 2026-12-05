// Сетевой AiPort: POST /api/ask (docs/api.md). Любой сбой — заготовка, промис не отклоняется;
// исключение — отмена через внешний signal (AbortError), как в контракте port.ts.
// Приватность: в консоль уходят только тип запроса и код сбоя, без текста игрока и ответа модели.
import { isRecord } from '@/state/guards';
import { getSessionId } from '@/state/session';
import type { AiAnswer, AiData, AiJsonRequest, AiPort, AiTextRequest, AiType } from './port';

export const ASK_ENDPOINT = '/api/ask';
/** Сервер ждёт провайдера 20 с, клиент — 25 с. */
export const ASK_TIMEOUT_MS = 25_000;

/**
 * Почему ответа модели нет. `http` — сервер ответил не 200 (`code` — поле `error` из тела, если есть);
 * `timeout` — свои 25 с; `network` — запрос не дошёл; `bad_body` — тело не JSON;
 * `no_answer` — нет поля `text` / `json` или текст пустой; `bad_shape` — `parse` вернул null.
 */
export type AiFailure =
  | { kind: 'http'; status: number; code?: string }
  | { kind: 'timeout' | 'network' | 'bad_body' | 'no_answer' | 'bad_shape' };

export interface AiFallbackEvent {
  type: AiType;
  failure: AiFailure;
}

export interface HttpAiPortOptions {
  /** Свой fetch (тесты). По умолчанию — глобальный. */
  fetch?: (input: string, init: RequestInit) => Promise<Response>;
  /** Таймаут запроса, мс. По умолчанию 25 000. */
  timeoutMs?: number;
  /** Источник X-Session-Id. По умолчанию — getSessionId() из state/session. */
  sessionId?: () => string;
  endpoint?: string;
  /** Куда сообщить о фолбэке. По умолчанию — console.warn с типом и кодом. */
  onFallback?: (event: AiFallbackEvent) => void;
}

/** Код сбоя одной строкой: `503 ai_unavailable`, `timeout`. Без текста игрока и модели. */
export function failureCode(failure: AiFailure): string {
  if (failure.kind !== 'http') return failure.kind;
  return failure.code ? `${String(failure.status)} ${failure.code}` : String(failure.status);
}

function logFallback({ type, failure }: AiFallbackEvent): void {
  console.warn(`[ai] ${type}: fallback (${failureCode(failure)})`);
}

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

/** Поле `error` из тела ошибки — только если похоже на код из docs/api.md, а не на произвольный текст. */
function errorCode(body: unknown): string | undefined {
  if (!isRecord(body) || typeof body.error !== 'string') return undefined;
  return /^[a-z_]{1,40}$/.test(body.error) ? body.error : undefined;
}

type Outcome = { ok: true; body: Record<string, unknown> } | { ok: false; failure: AiFailure };

export function createHttpAiPort(options: HttpAiPortOptions = {}): AiPort {
  const doFetch = options.fetch ?? ((input: string, init: RequestInit) => fetch(input, init));
  const timeoutMs = options.timeoutMs ?? ASK_TIMEOUT_MS;
  const sessionId = options.sessionId ?? getSessionId;
  const endpoint = options.endpoint ?? ASK_ENDPOINT;
  const onFallback = options.onFallback ?? logFallback;

  async function ask(type: AiType, data: AiData, external?: AbortSignal): Promise<Outcome> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const cancel = () => {
      controller.abort();
    };
    external?.addEventListener('abort', cancel);
    const lost = (): Outcome => ({
      ok: false,
      failure: { kind: timedOut ? 'timeout' : 'network' },
    });

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      try {
        headers['X-Session-Id'] = sessionId();
      } catch {
        // Без id работает только лимит на IP — запрос всё равно уходит.
      }

      let response: Response;
      try {
        response = await doFetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({ type, data }),
          signal: controller.signal,
          cache: 'no-store',
        });
      } catch {
        return lost();
      }

      let body: unknown;
      let parsed = true;
      try {
        body = await response.json();
      } catch {
        parsed = false;
      }
      if (controller.signal.aborted) return lost();
      if (!response.ok) {
        const code = parsed ? errorCode(body) : undefined;
        return {
          ok: false,
          failure: { kind: 'http', status: response.status, ...(code ? { code } : {}) },
        };
      }
      if (!parsed) return { ok: false, failure: { kind: 'bad_body' } };
      if (!isRecord(body)) return { ok: false, failure: { kind: 'no_answer' } };
      return { ok: true, body };
    } catch {
      // Неожиданная ошибка на клиенте (например, data не сериализуется) — тоже фолбэк.
      return lost();
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', cancel);
    }
  }

  function fallback<T>(type: AiType, failure: AiFailure, make: () => T): AiAnswer<T> {
    onFallback({ type, failure });
    return { value: make(), source: 'fallback' };
  }

  return {
    async text(request: AiTextRequest): Promise<AiAnswer<string>> {
      const { type, data, signal } = request;
      if (signal?.aborted) throw abortError();
      const outcome = await ask(type, data, signal);
      if (signal?.aborted) throw abortError();
      if (!outcome.ok) return fallback(type, outcome.failure, request.fallback);
      const text = typeof outcome.body.text === 'string' ? outcome.body.text.trim() : '';
      if (!text) return fallback(type, { kind: 'no_answer' }, request.fallback);
      return { value: text, source: 'ai' };
    },

    async json<T>(request: AiJsonRequest<T>): Promise<AiAnswer<T>> {
      const { type, data, signal } = request;
      if (signal?.aborted) throw abortError();
      const outcome = await ask(type, data, signal);
      if (signal?.aborted) throw abortError();
      if (!outcome.ok) return fallback(type, outcome.failure, request.fallback);
      if (!('json' in outcome.body)) return fallback(type, { kind: 'no_answer' }, request.fallback);
      let value: T | null;
      try {
        value = request.parse(outcome.body.json);
      } catch {
        value = null;
      }
      if (value === null) return fallback(type, { kind: 'bad_shape' }, request.fallback);
      return { value, source: 'ai' };
    },
  };
}
