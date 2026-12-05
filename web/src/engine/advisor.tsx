// Советник: состояние окна, реплики по очереди, «думает», подсказка «?», поле «Спросить».
// Состояние живёт в GameScreen; экраны, шаги и механики говорят через useAdvisor().
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useAiPort, type AiData } from '@/ai/port';
import { uiScreens } from '@/data/uiScreens';
import { HOLLAND_QUESTION_COUNT, type Progress } from '@/state';
import { AdvisorPanel } from '@/ui/AdvisorPanel';
import { ASK_MAX_CHARS } from '@/ui/AskField';
import { useLayout } from '@/ui/layoutContext';
import { PagedText } from '@/ui/PagedText';
import { chatFallback } from './hints';
import type { AdvisorApi, AdvisorLine } from './types';

/** Откуда текст в окне: подсказка «?», реплика движка или экрана, ответ на вопрос игрока. */
export type AdvisorSource = 'hint' | 'say' | 'chat';

export interface AdvisorState {
  open: boolean;
  /** Реплики (тексты уже без подстановок), листаются по одной. */
  lines: readonly AdvisorLine[];
  index: number;
  thinking: boolean;
  /** Окно открылось само и игрок не печатает: фокус на «Понятно». */
  focus: boolean;
  source: AdvisorSource;
}

export type AdvisorAction =
  | { type: 'say'; lines: readonly AdvisorLine[]; focus: boolean; source: AdvisorSource }
  | { type: 'think'; focus: boolean; source: AdvisorSource }
  | { type: 'next' }
  | { type: 'close' };

export const closedAdvisor: AdvisorState = {
  open: false,
  lines: [],
  index: 0,
  thinking: false,
  focus: false,
  source: 'say',
};

export function advisorReducer(state: AdvisorState, action: AdvisorAction): AdvisorState {
  switch (action.type) {
    case 'say':
      if (action.lines.length === 0) return state;
      return {
        open: true,
        lines: action.lines,
        index: 0,
        thinking: false,
        // Уже открытое окно фокус не перехватывает.
        focus: state.open ? state.focus : action.focus,
        source: action.source,
      };
    case 'think':
      return {
        ...state,
        open: true,
        thinking: true,
        focus: state.open ? state.focus : action.focus,
        source: action.source,
      };
    case 'next':
      if (state.index >= state.lines.length - 1) return state;
      return { ...state, index: state.index + 1 };
    case 'close':
      return state.open ? { ...state, open: false, thinking: false, focus: false } : state;
  }
}

/** Игрок печатает в поле: окно, открывшееся само, фокус не забирает. */
function isTyping(): boolean {
  const el = document.activeElement;
  return (
    el instanceof HTMLElement && (el.matches('input, textarea, select') || el.isContentEditable)
  );
}

export const AdvisorContext = createContext<AdvisorApi | null>(null);

/** Советник для экранов, шагов и механик. Только внутри GameScreen. */
export function useAdvisor(): AdvisorApi {
  const api = useContext(AdvisorContext);
  if (!api) throw new Error('useAdvisor: no GameScreen above in the tree');
  return api;
}

/** Реплика «Спросить» для advisor_chat (docs/api.md): роль и текст. */
export interface ChatLine {
  role: 'player' | 'advisor';
  text: string;
}

/** Сколько реплик чата держим и шлём (docs/api.md, advisor_chat). */
export const CHAT_HISTORY = 6;

/** `data` для advisor_chat по docs/api.md. T-17 может заменить своей функцией из ai/requests. */
export function advisorChatData(progress: Progress, history: readonly ChatLine[]): AiData {
  const data: Record<string, unknown> = {
    stage: progress.stage,
    history: history
      .slice(-CHAT_HISTORY)
      .map((line) => ({ role: line.role, text: line.text.slice(0, ASK_MAX_CHARS) })),
  };
  if (progress.professionId !== undefined) data.professionId = progress.professionId;
  if (progress.holland.answers.length === HOLLAND_QUESTION_COUNT) {
    data.hollandAnswers = [...progress.holland.answers];
  }
  const goal = progress.plan?.goal.trim();
  if (goal) data.goal = goal.slice(0, 1500);
  return data;
}

export interface AdvisorController {
  state: AdvisorState;
  api: AdvisorApi;
  /** «?»: подсказка к шагу или этапу; если она уже открыта — закрыть. */
  help: (hint: string) => void;
  /** Вопрос из поля «Спросить». */
  ask: (question: string) => void;
  chatBusy: boolean;
  /** Следующая реплика в окне. */
  next: () => void;
  /** «Начать заново»: закрыть окно и забыть чат. */
  reset: () => void;
}

/** Состояние советника и чат «Спросить» (история — последние 6 реплик, только в памяти). */
export function useAdvisorController(progress: Progress): AdvisorController {
  const port = useAiPort();
  const [state, dispatch] = useReducer(advisorReducer, closedAdvisor);
  const history = useRef<ChatLine[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const progressRef = useRef(progress);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );

  const say = useCallback<AdvisorApi['say']>((lines, options) => {
    const list: readonly AdvisorLine[] = 'text' in lines ? [lines] : lines;
    dispatch({
      type: 'say',
      lines: list,
      focus: options?.auto === true && !isTyping(),
      source: 'say',
    });
  }, []);
  const think = useCallback<AdvisorApi['think']>((options) => {
    dispatch({ type: 'think', focus: options?.auto === true && !isTyping(), source: 'say' });
  }, []);
  const close = useCallback(() => {
    dispatch({ type: 'close' });
  }, []);

  const api = useMemo<AdvisorApi>(
    () => ({ say, think, close, open: state.open }),
    [say, think, close, state.open],
  );

  const help = useCallback(
    (hint: string) => {
      if (state.open && state.source === 'hint' && !state.thinking) {
        dispatch({ type: 'close' });
        return;
      }
      dispatch({
        type: 'say',
        lines: [{ text: hint, mood: 'hint' }],
        focus: false,
        source: 'hint',
      });
    },
    [state.open, state.source, state.thinking],
  );

  const ask = useCallback(
    (question: string) => {
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      history.current = [...history.current, { role: 'player' as const, text: question }].slice(
        -CHAT_HISTORY,
      );
      const snapshot = progressRef.current;
      setChatBusy(true);
      dispatch({ type: 'think', focus: false, source: 'chat' });
      port
        .text({
          type: 'advisor_chat',
          data: advisorChatData(snapshot, history.current),
          fallback: () => chatFallback(snapshot.stage, question),
          signal: abort.signal,
        })
        .then(
          ({ value }) => {
            history.current = [...history.current, { role: 'advisor' as const, text: value }].slice(
              -CHAT_HISTORY,
            );
            dispatch({ type: 'say', lines: [{ text: value }], focus: false, source: 'chat' });
          },
          () => {
            // Отменён (новый вопрос, «Начать заново», уход со страницы): ответ никому не нужен.
          },
        )
        .finally(() => {
          if (controller.current === abort) {
            controller.current = null;
            setChatBusy(false);
          }
        });
    },
    [port],
  );

  const reset = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    history.current = [];
    setChatBusy(false);
    dispatch({ type: 'close' });
  }, []);

  const next = useCallback(() => {
    dispatch({ type: 'next' });
  }, []);

  return { state, api, help, ask, chatBusy, next, reset };
}

/** Окно советника для слота side: AdvisorPanel + PagedText + «Спросить». */
export function AdvisorSide({ controller }: { controller: AdvisorController }) {
  const { state, api, ask, chatBusy } = controller;
  const { sideOpen } = useLayout();
  const line = state.lines[state.index];
  const last = state.index >= state.lines.length - 1;
  const textRef = useRef<HTMLDivElement>(null);

  // Окно открылось само с несколькими фразами: фокус на ▼, чтобы Enter листал, а не закрывал.
  // На последней фразе фокус ставит AdvisorPanel — на «Понятно». Кадром позже, как в AdvisorPanel.
  const focusNext = state.focus && !last && sideOpen;
  useEffect(() => {
    if (!focusNext) return;
    const frame = requestAnimationFrame(() => {
      textRef.current?.querySelector<HTMLButtonElement>('.pt__next')?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [focusNext]);

  return (
    <AdvisorPanel
      mood={state.thinking ? 'normal' : (line?.mood ?? 'normal')}
      thinking={state.thinking}
      onClose={api.close}
      autoFocus={state.focus && last}
      ask={{ onAsk: ask, busy: chatBusy }}
    >
      {line && (
        <div ref={textRef} className="advisor-text">
          <PagedText text={line.text} onAdvance={last ? undefined : controller.next} />
        </div>
      )}
    </AdvisorPanel>
  );
}

/** Подпись окна советника для GameShell. */
export const ADVISOR_LABEL = uiScreens.advisor.name;
