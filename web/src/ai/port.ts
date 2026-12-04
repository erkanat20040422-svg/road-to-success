// Контракт между движком игры и ИИ (архитектор, волна 4).
// Движок (T-12) и экраны зовут ИИ только через AiPort и не знают про сеть.
// Сетевую реализацию делает T-17 (POST /api/ask, docs/api.md), здесь — офлайн-порт:
// всегда фолбэк. Он же нужен в тестах, на dev-страницах и пока сеть не подключена.
import { createContext, useContext } from 'react';

/** Типы с текстовым ответом `{ "text": "…" }`. */
export type AiTextType =
  | 'profile_note'
  | 'why_feedback'
  | 'letter_feedback'
  | 'info_interview'
  | 'resume_review'
  | 'pitch_feedback'
  | 'hr_reaction'
  | 'hint'
  | 'advisor_chat';

/** Типы с JSON-ответом `{ "json": {…} }`. */
export type AiJsonType = 'interview_eval' | 'career_plan';

export type AiType = AiTextType | AiJsonType;

/** Поле `data` запроса: что именно слать для каждого типа — docs/api.md. */
export type AiData = Readonly<Record<string, unknown>>;

/** Откуда ответ: от модели или заготовка (ИИ не настроен, лимит, таймаут, сеть, кривой ответ). */
export type AiSource = 'ai' | 'fallback';

export interface AiAnswer<T> {
  value: T;
  source: AiSource;
}

export interface AiTextRequest {
  type: AiTextType;
  data: AiData;
  /** Заготовка на любой сбой. Зовётся, только если ответа модели нет. */
  fallback: () => string;
  signal?: AbortSignal;
}

export interface AiJsonRequest<T> {
  type: AiJsonType;
  data: AiData;
  /** Проверка формы ответа модели; null — ответ негодный, берётся fallback. */
  parse: (raw: unknown) => T | null;
  fallback: () => T;
  signal?: AbortSignal;
}

/**
 * Порт к ИИ. Промисы не отклоняются: любой сбой превращается в fallback, игра идёт дальше.
 * Исключение — отмена через `signal`: тогда промис отклоняется AbortError, и ответ уже никому не нужен.
 */
export interface AiPort {
  text(request: AiTextRequest): Promise<AiAnswer<string>>;
  json<T>(request: AiJsonRequest<T>): Promise<AiAnswer<T>>;
}

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

/** Порт без сети: сразу отдаёт заготовку. */
export const offlineAiPort: AiPort = {
  text({ fallback, signal }) {
    if (signal?.aborted) return Promise.reject(abortError());
    return Promise.resolve({ value: fallback(), source: 'fallback' });
  },
  json<T>({ fallback, signal }: AiJsonRequest<T>) {
    if (signal?.aborted) return Promise.reject(abortError());
    return Promise.resolve<AiAnswer<T>>({ value: fallback(), source: 'fallback' });
  },
};

/** Какой порт видят компоненты. По умолчанию — офлайн; App подставляет сетевой из T-17. */
export const AiPortContext = createContext<AiPort>(offlineAiPort);

export function useAiPort(): AiPort {
  return useContext(AiPortContext);
}
