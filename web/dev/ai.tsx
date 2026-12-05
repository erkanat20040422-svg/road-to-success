import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createHttpAiPort, failureCode, type AiFailure } from '@/ai/http';
import type { AiJsonRequest, AiTextRequest, AiType } from '@/ai/port';
import {
  advisorChatRequest,
  careerPlanRequest,
  hintRequest,
  hrReactionRequest,
  infoInterviewRequest,
  interviewEvalRequest,
  letterFeedbackRequest,
  pitchFeedbackRequest,
  profileNoteRequest,
  resumeReviewRequest,
  whyFeedbackRequest,
} from '@/ai/requests';
import type { RiasecKey } from '@/state/types';
import './ai.css';

// Dev-страница T-17, не игровой экран: подписи и примеры здесь, а не в src/data.
const text = {
  title: 'T-17 · клиент ИИ',
  lead: 'Запрос уходит через сетевой порт в POST /api/ask. Без ключа сервер отвечает 503, порт отдаёт заготовку (source: fallback). Неверная data → 400 invalid_data → тоже заготовка.',
  type: 'Тип',
  data: 'data (JSON, можно править)',
  timeout: 'Таймаут, мс',
  send: 'Отправить',
  cancel: 'Отменить',
  reset: 'Вернуть пример',
  all: 'Все 11 по очереди',
  waiting: 'Ждём ответ…',
  badJson: 'data — не JSON-объект',
  aborted: 'Отменено: промис отклонён AbortError',
  source: 'source',
  code: 'код сбоя',
  ms: 'мс',
  value: 'Ответ',
  table: { type: 'type', source: 'source', code: 'код', ms: 'мс' },
  levelFallback: (type: string) => `Заготовка уровня для ${type} (пишут T-18…T-22).`,
};

const holland: RiasecKey[] = ['R', 'I', 'R', 'S', 'E', 'C'];

type Example =
  | { kind: 'text'; build: () => AiTextRequest }
  | { kind: 'json'; build: () => AiJsonRequest<unknown> };

const examples: Record<AiType, Example> = {
  profile_note: { kind: 'text', build: () => profileNoteRequest(holland) },
  why_feedback: {
    kind: 'text',
    build: () =>
      whyFeedbackRequest({
        professionId: 'dev',
        why: 'Мне нравится разбираться, как устроены программы, и доводить задачу до результата.',
        hollandAnswers: holland,
      }),
  },
  letter_feedback: {
    kind: 'text',
    build: () =>
      letterFeedbackRequest({
        professionId: 'dev',
        letter: {
          subject: 'Стажировка в отделе разработки',
          greeting: 'Здравствуйте, Айгерим!',
          about: 'Меня зовут Данияр, я студент 3 курса…',
          purpose: 'Хочу узнать, есть ли у вас летняя стажировка…',
          signature: 'Данияр, daniyar.s@mail.kz',
        },
        fallback: () => text.levelFallback('letter_feedback'),
      }),
  },
  info_interview: {
    kind: 'text',
    build: () =>
      infoInterviewRequest({
        professionId: 'dev',
        questions: [
          'Как выглядит ваш обычный день?',
          'Что важно уметь новичку?',
          'Как вы пришли в профессию?',
        ],
        fallback: () => text.levelFallback('info_interview'),
      }),
  },
  resume_review: {
    kind: 'text',
    build: () =>
      resumeReviewRequest({
        professionId: 'dev',
        resume: [
          'Данияр Сапаров, daniyar.s@mail.kz',
          'Цель: стажировка backend-разработчиком',
          'Навыки: Go, SQL, Git',
          'Учебный проект: бот расписания на Go',
        ],
        fallback: () => text.levelFallback('resume_review'),
      }),
  },
  pitch_feedback: {
    kind: 'text',
    build: () =>
      pitchFeedbackRequest({
        professionId: 'dev',
        pitch:
          'Меня зовут Данияр, я учусь на программиста. Сделал бота расписания для группы на Go.',
        hollandAnswers: holland,
        fallback: () => text.levelFallback('pitch_feedback'),
      }),
  },
  hr_reaction: {
    kind: 'text',
    build: () =>
      hrReactionRequest({
        professionId: 'dev',
        questionIndex: 1,
        answer:
          'Сначала откачу обновление, потом найду причину и напишу тест, чтобы ошибка не вернулась.',
      }),
  },
  hint: {
    kind: 'text',
    build: () =>
      hintRequest({ step: 'interview', professionId: 'dev', questionIndex: 2, draft: '' }),
  },
  interview_eval: {
    kind: 'json',
    build: () =>
      interviewEvalRequest({
        professionId: 'dev',
        interviewAnswers: [
          'Я учусь на программиста и люблю разбираться, как устроены сервисы.',
          'Сначала откачу обновление, потому что пользователи важнее, затем найду причину.',
          'Выслушаю, поблагодарю за замечания и исправлю работу.',
        ],
      }),
  },
  career_plan: {
    kind: 'json',
    build: () =>
      careerPlanRequest({
        professionId: 'dev',
        goal: 'Стать middle-разработчиком в IT-компании',
        skills: ['SQL и базы данных', 'Алгоритмы', 'Английский язык'],
        hollandAnswers: holland,
      }),
  },
  advisor_chat: {
    kind: 'text',
    build: () =>
      advisorChatRequest({
        stage: 'level1',
        history: [
          { role: 'advisor', text: 'Привет! Я карьерный консультант.' },
          { role: 'player', text: 'Что написать в теме письма?' },
        ],
        professionId: 'dev',
        hollandAnswers: holland,
      }),
  },
};

const TYPES = Object.keys(examples) as AiType[];

const exampleData = (type: AiType) => JSON.stringify(examples[type].build().data, null, 2);

interface Result {
  type: AiType;
  source: 'ai' | 'fallback' | 'aborted';
  code: string;
  ms: number;
  value: string;
}

async function run(
  type: AiType,
  data: Record<string, unknown>,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<Result> {
  let failure: AiFailure | undefined;
  const port = createHttpAiPort({
    timeoutMs,
    onFallback: (event) => {
      failure = event.failure;
      console.warn(`[ai] ${event.type}: fallback (${failureCode(event.failure)})`);
    },
  });
  const example = examples[type];
  const started = performance.now();
  try {
    const answer =
      example.kind === 'text'
        ? await port.text({ ...example.build(), data, signal })
        : await port.json({ ...example.build(), data, signal });
    return {
      type,
      source: answer.source,
      code: failure ? failureCode(failure) : '—',
      ms: Math.round(performance.now() - started),
      value:
        typeof answer.value === 'string' ? answer.value : JSON.stringify(answer.value, null, 2),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { type, source: 'aborted', code: 'AbortError', ms: 0, value: text.aborted };
    }
    throw error;
  }
}

function parseData(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function AiDevPage() {
  const [type, setType] = useState<AiType>('why_feedback');
  const [data, setData] = useState(() => exampleData('why_feedback'));
  const [timeoutMs, setTimeoutMs] = useState(25_000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [table, setTable] = useState<Result[]>([]);
  const controller = useRef<AbortController | null>(null);

  const pick = (next: AiType) => {
    setType(next);
    setData(exampleData(next));
    setError('');
  };

  const start = () => {
    controller.current = new AbortController();
    setBusy(true);
    return controller.current.signal;
  };

  const send = async () => {
    const parsed = parseData(data);
    if (!parsed) {
      setError(text.badJson);
      return;
    }
    setError('');
    setResult(null);
    const signal = start();
    try {
      setResult(await run(type, parsed, timeoutMs, signal));
    } finally {
      setBusy(false);
    }
  };

  const sendAll = async () => {
    setTable([]);
    const signal = start();
    try {
      for (const t of TYPES) {
        const row = await run(t, examples[t].build().data, timeoutMs, signal);
        setTable((rows) => [...rows, row]);
        if (row.source === 'aborted') break;
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="ai-dev">
      <h1>{text.title}</h1>
      <p>{text.lead}</p>

      <div className="ai-dev__row">
        <label>
          {text.type}{' '}
          <select
            value={type}
            onChange={(e) => {
              pick(e.target.value as AiType);
            }}
            data-testid="type"
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t} ({examples[t].kind})
              </option>
            ))}
          </select>
        </label>
        <label>
          {text.timeout}{' '}
          <input
            type="number"
            min={100}
            step={100}
            value={timeoutMs}
            onChange={(e) => {
              setTimeoutMs(Number(e.target.value) || 25_000);
            }}
          />
        </label>
      </div>

      <label className="ai-dev__data">
        {text.data}
        <textarea
          value={data}
          rows={14}
          spellCheck={false}
          onChange={(e) => {
            setData(e.target.value);
          }}
          data-testid="data"
        />
      </label>
      {error && <p className="ai-dev__error">{error}</p>}

      <div className="ai-dev__row">
        <button type="button" disabled={busy} onClick={() => void send()}>
          {text.send}
        </button>
        <button type="button" disabled={!busy} onClick={() => controller.current?.abort()}>
          {text.cancel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            pick(type);
          }}
        >
          {text.reset}
        </button>
        <button type="button" disabled={busy} onClick={() => void sendAll()}>
          {text.all}
        </button>
        {busy && <span>{text.waiting}</span>}
      </div>

      {result && (
        <section className="ai-dev__result" data-testid="result">
          <p>
            <b>{result.type}</b> · {text.source}: <b data-source={result.source}>{result.source}</b>{' '}
            · {text.code}: {result.code} · {result.ms} {text.ms}
          </p>
          <h2>{text.value}</h2>
          <pre>{result.value}</pre>
        </section>
      )}

      {table.length > 0 && (
        <table className="ai-dev__table" data-testid="table">
          <thead>
            <tr>
              <th>{text.table.type}</th>
              <th>{text.table.source}</th>
              <th>{text.table.code}</th>
              <th>{text.table.ms}</th>
            </tr>
          </thead>
          <tbody>
            {table.map((row) => (
              <tr key={row.type}>
                <td>{row.type}</td>
                <td data-source={row.source}>{row.source}</td>
                <td>{row.code}</td>
                <td>{row.ms}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('нет #root');
createRoot(rootElement).render(
  <StrictMode>
    <AiDevPage />
  </StrictMode>,
);
