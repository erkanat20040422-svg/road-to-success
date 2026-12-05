// Запрос к ИИ из шага: ответ показывает советник в окне или собеседник в диалоге.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAiPort } from '@/ai/port';
import type { AdvisorApi, AiStepRequest } from './types';

export type AiAnswerState =
  | { status: 'idle' }
  /** Ждём ответ: советник «думает» или собеседник «…». */
  | { status: 'waiting'; byAdvisor: boolean; speaker?: string }
  /** Ответ пришёл. */
  | { status: 'done'; byAdvisor: boolean; speaker?: string; text: string };

/** Кто показывает ответ: true — окно советника. */
export function answeredByAdvisor(request: AiStepRequest): boolean {
  return (request.speaker ?? 'advisor') === 'advisor';
}

/**
 * `ask(request)` шлёт запрос через AiPort. Советник: окно открывается само и «думает»,
 * потом показывает ответ. Собеседник: состояние `waiting`, потом `done` — диалог рисует шаг.
 * Промис порта не отклоняется (сбой — заготовка), отмена при размонтировании — без ответа.
 */
export function useAiAnswer(advisor: AdvisorApi): {
  state: AiAnswerState;
  ask: (request: AiStepRequest, onAnswer: (text: string) => void) => void;
} {
  const port = useAiPort();
  const [state, setState] = useState<AiAnswerState>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );

  const ask = useCallback(
    (request: AiStepRequest, onAnswer: (text: string) => void) => {
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      const byAdvisor = answeredByAdvisor(request);
      const speaker = byAdvisor ? undefined : request.speaker;
      setState({ status: 'waiting', byAdvisor, speaker });
      if (byAdvisor) advisor.think({ auto: true });
      port
        .text({
          type: request.type,
          data: request.data,
          fallback: request.fallback,
          signal: abort.signal,
        })
        .then(
          ({ value }) => {
            if (abort.signal.aborted) return;
            setState({ status: 'done', byAdvisor, speaker, text: value });
            if (byAdvisor) advisor.say({ text: value, mood: request.mood }, { auto: true });
            onAnswer(value);
          },
          () => {
            // Отменён: шаг уже размонтирован, ответ никому не нужен.
          },
        );
    },
    [port, advisor],
  );

  return { state, ask };
}
