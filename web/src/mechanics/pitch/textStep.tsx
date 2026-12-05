// Общее у механик с ответом своими словами (питч и собеседование, T-19): сцена с кнопкой
// «Подсказка», поле ввода, которое сообщает черновик, и запрос подсказки к ИИ с черновиком.
//
// Почему своя кнопка, а не «?» в TopBar: «?» движка показывает готовый текст (useAdvisorHint),
// запроса к ИИ с черновиком у него нет, а движок в T-19 не трогаем (вопрос в тикете T-19).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAiPort } from '@/ai/port';
import { withHero } from '@/engine/level';
import type { AdvisorApi, AiStepRequest, SceneDef } from '@/engine/types';
import type { HeroLook } from '@/state';
import { Scene } from '@/ui/Scene';
import { TextInput, type TextInputProps } from '@/ui/TextInput';
import './textStep.css';

/** Окно «[aria-modal]» открыто (пауза, советник окном): таймер стоит, как и хоткеи. */
export function modalOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}

export interface HintSceneProps {
  scene: SceneDef;
  look: HeroLook;
  /** Подпись кнопки подсказки. */
  hint: string;
  /** Кнопка недоступна: ответ уже отправлен или подсказка в пути. */
  hintDisabled: boolean;
  onHint: () => void;
  /** Поверх сцены: табло лифта и т. п. */
  children?: ReactNode;
}

/** Сцена части (герой — по выбору игрока) и кнопка «Подсказка» в правом верхнем углу. */
export function HintScene({ scene, look, hint, hintDisabled, onHint, children }: HintSceneProps) {
  const { bg, actors } = withHero(scene, look);
  return (
    <div className="mx-scene">
      <Scene bg={bg} actors={actors} />
      {children}
      <button
        type="button"
        className="pixel-btn mx-hint"
        aria-disabled={hintDisabled || undefined}
        onClick={() => {
          if (!hintDisabled) onHint();
        }}
      >
        {hint}
      </button>
    </div>
  );
}

export interface DraftFieldProps extends TextInputProps {
  /** Текст в поле после каждой правки — для подсказки и отправки по таймеру. */
  onDraft: (text: string) => void;
}

/**
 * TextInput, который сообщает черновик (change всплывает до обёртки) и получает фокус, если он
 * ни у кого (как поле шага `input` в движке).
 */
export function DraftField({ onDraft, ...input }: DraftFieldProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      ref.current?.querySelector<HTMLElement>('textarea')?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="mx-field"
      onChange={(event) => {
        const target = event.target;
        if (target instanceof HTMLTextAreaElement) onDraft(target.value);
      }}
    >
      <TextInput {...input} />
    </div>
  );
}

/**
 * Подсказка по кнопке: советник «думает», потом показывает ответ ИИ или заготовку запроса.
 * `cancel()` — ответ уже не нужен (игрок отправил ответ): запрос отменяется, окно закрывается.
 */
export function useHint(advisor: AdvisorApi): {
  ask: (request: AiStepRequest) => void;
  cancel: () => void;
  busy: boolean;
} {
  const port = useAiPort();
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );

  const cancel = useCallback(() => {
    const abort = pending.current;
    if (!abort) return;
    pending.current = null;
    abort.abort();
    setBusy(false);
    advisor.close();
  }, [advisor]);

  const ask = useCallback(
    (request: AiStepRequest) => {
      pending.current?.abort();
      const abort = new AbortController();
      pending.current = abort;
      setBusy(true);
      advisor.think();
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
            pending.current = null;
            setBusy(false);
            advisor.say({ text: value, mood: request.mood ?? 'hint' });
          },
          () => {
            // Отменён: игрок уже отправил ответ или ушёл с шага.
          },
        );
    },
    [port, advisor],
  );

  return { ask, cancel, busy };
}
