import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/index.css';
import holland from '../../shared/holland.json';
import type { AssetId } from '@/assets/registry';
import { Choices, type ChoiceItem } from '@/ui/Choices';
import { DialogBox } from '@/ui/DialogBox';
import { GameShell } from '@/ui/GameShell';
import { PagedText } from '@/ui/PagedText';
import { QuizGrid } from '@/ui/QuizGrid';
import { Scene, type SceneActor } from '@/ui/Scene';
import { TextInput } from '@/ui/TextInput';
import { TopBar } from '@/ui/TopBar';
import { glyphWidths, measure } from '@/ui/text';
import './dialog.css';

// Dev-страница T-08, не игровой экран: подписи и примеры реплик здесь, а не в src/data.

const CASES = ['long', 'instruction', 'short', 'longChoices', 'quiz', 'input'] as const;
type CaseId = (typeof CASES)[number];

interface DemoCase {
  label: string;
  speaker?: string;
  text: string;
  bg: AssetId;
  actors: SceneActor[];
  answer: 'none' | 'choices' | 'quiz' | 'input';
  prompt?: string;
  options?: ChoiceItem[];
}

const hero: SceneActor = { who: 'hero', sprite: 'hero-1', x: 0.25 };

const LONG_TEXT =
  'Привет! Сегодня ярмарка вакансий: подойди к стендам, где ищут стажёров, и объясни, ' +
  'чем ты полезен. Не знаешь, с чего начать разговор? Сначала представься и назови профессию, ' +
  'потом спроси, какие задачи у стажёров в первый месяц, и только после этого расскажи о своём ' +
  'опыте: учебные проекты, практика, волонтёрство. Не забудь взять контакты и поблагодарить ' +
  'за время: так тебя запомнят. Если растеряешься, нажми «?», и я подскажу.';

const ADVISOR_TEXT =
  'Я ИИ-советник. Здесь текст листается так же, как в диалоге: строки и число строк считаются ' +
  'по размеру колонки. Щёлкни по тексту, чтобы листать.';

const quizQuestions = holland.questions.map((q) => ({
  prompt: q.text,
  options: Object.values(q.options).map((text) => ({ text })),
}));

const demo: Record<CaseId, DemoCase> = {
  long: {
    label: 'длинная реплика (3+ страницы, ▼ на последней)',
    speaker: 'Мира, HR',
    text: LONG_TEXT,
    bg: 'bg-job-fair',
    actors: [hero, { who: 'hr', sprite: 'npc-hr', x: 0.75 }],
    answer: 'none',
  },
  instruction: {
    label: 'инструкция без говорящего',
    text: 'Собери письмо из блоков. Выбери, с чего начать.',
    bg: 'bg-desk-phone',
    actors: [hero],
    answer: 'choices',
    prompt: 'С чего начать письмо?',
    options: [{ text: 'Тема' }, { text: 'Обращение' }, { text: 'Подпись' }],
  },
  short: {
    label: 'короткие варианты (ряд)',
    speaker: 'Секретарь',
    text: 'Компания «Вектор», слушаю вас.',
    bg: 'bg-desk-phone',
    actors: [hero, { who: 'secretary', sprite: 'npc-secretary', x: 0.75 }],
    answer: 'choices',
    prompt: 'Что ответить секретарю?',
    options: [
      { text: 'Здравствуйте!' },
      { text: 'Алло, кто это?' },
      { text: 'Привет!' },
      { text: 'Молчать' },
    ],
  },
  longChoices: {
    label: 'длинные варианты (столбец)',
    speaker: 'Секретарь',
    text: 'Компания «Вектор», слушаю вас. Чем могу помочь?',
    bg: 'bg-desk-phone',
    actors: [hero, { who: 'secretary', sprite: 'npc-secretary', x: 0.75 }],
    answer: 'choices',
    prompt: 'Как представиться и назвать цель звонка?',
    options: [
      { text: 'Здравствуйте! Меня зовут Алия, я выпускница, звоню по поводу стажировки.' },
      { text: 'Привет, есть работа?' },
      { text: 'Добрый день! Подскажите, кто у вас отвечает за набор стажёров?' },
      { text: 'Мне нужен ваш директор, соедините, пожалуйста.' },
    ],
  },
  quiz: {
    label: 'тест Холланда (QuizGrid)',
    speaker: 'ИИ-советник',
    text: 'Выбери вариант, который тебе ближе. Правильных ответов нет.',
    bg: 'bg-room-diary',
    actors: [hero],
    answer: 'quiz',
  },
  input: {
    label: 'ввод (питч: 5 слов, 1500 символов)',
    speaker: 'HR',
    text: 'Лифт поехал. У тебя минута: расскажи о себе так, чтобы я захотела продолжить разговор.',
    bg: 'bg-elevator',
    actors: [hero, { who: 'hr', sprite: 'npc-hr', x: 0.75 }],
    answer: 'input',
    prompt: 'Питч в лифте: расскажи о себе за 60 секунд.',
  },
};

const ui = {
  title: 'T-08 · диалог и ответы',
  topTitle: 'Большой день',
  panel: 'dev',
  cases: 'Случай',
  side: 'советник открыт (зоны 224)',
  narrow: 'узкий режим (iframe 800×600)',
  typing: 'печать по буквам',
  question: 'Вопрос теста',
  events: 'События',
  glyphs: 'Ширины глифов (DOM = таблица)',
  checking: 'проверяю…',
  advisor: 'ИИ-советник',
  understood: 'Понятно',
  placeholder: 'Меня зовут… Я учусь на… Хочу…',
  tooShort: 'Напиши хотя бы одно-два предложения.',
  none: '—',
};

interface Settings {
  caseId: CaseId;
  side: boolean;
  narrow: boolean;
  typing: boolean;
  q: number;
  embed: boolean;
}

function isCaseId(value: string | null): value is CaseId {
  return CASES.some((id) => id === value);
}

function readSettings(): Settings {
  const p = new URLSearchParams(window.location.search);
  const caseParam = p.get('case');
  const q = Number(p.get('q') ?? '1');
  return {
    caseId: isCaseId(caseParam) ? caseParam : 'long',
    side: p.get('side') === '1',
    narrow: p.get('narrow') === '1',
    typing: p.get('typing') !== '0',
    q: Number.isInteger(q) && q >= 1 && q <= quizQuestions.length ? q : 1,
    embed: p.get('embed') === '1',
  };
}

function toQuery(s: Settings, embed: boolean): string {
  const p = new URLSearchParams({ case: s.caseId, q: String(s.q) });
  if (s.side) p.set('side', '1');
  if (!s.typing) p.set('typing', '0');
  if (s.narrow && !embed) p.set('narrow', '1');
  if (embed) p.set('embed', '1');
  return p.toString();
}

// --- Проверка таблицы ширин по живому шрифту ---

interface GlyphCheck {
  ok: number;
  total: number;
  bad: string[];
  sample: { table: number; dom: number };
}

async function checkGlyphs(): Promise<GlyphCheck> {
  await document.fonts.load('10px "Ark Pixel 10px"');
  const probe = document.createElement('span');
  probe.className = 'dev-probe';
  document.body.append(probe);
  const domWidth = (text: string) => {
    probe.textContent = text;
    return probe.getBoundingClientRect().width;
  };
  let ok = 0;
  const bad: string[] = [];
  for (const [cp, width] of glyphWidths) {
    const ch = String.fromCodePoint(cp);
    const dom = domWidth(ch);
    if (Math.abs(dom - width) < 0.01) ok += 1;
    else bad.push(`U+${cp.toString(16).toUpperCase()} ${ch} ${String(width)}≠${dom.toFixed(2)}`);
  }
  const sample = { table: measure(LONG_TEXT), dom: domWidth(LONG_TEXT) };
  probe.remove();
  return { ok, total: glyphWidths.size, bad, sample };
}

function useGlyphCheck(enabled: boolean): GlyphCheck | null {
  const [result, setResult] = useState<GlyphCheck | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void checkGlyphs().then((r) => {
      if (alive) setResult(r);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return result;
}

// --- Игра ---

function AdvisorStub({ onClose }: { onClose: () => void }) {
  return (
    <div className="dev-side frame--ai">
      <p className="dev-side__name">{ui.advisor}</p>
      <div className="dev-side__body">
        <PagedText text={ADVISOR_TEXT} />
      </div>
      <button type="button" className="pixel-btn" onClick={onClose}>
        {ui.understood}
      </button>
    </div>
  );
}

function Game({
  settings,
  onEvent,
  onSettings,
}: {
  settings: Settings;
  onEvent: (event: string) => void;
  onSettings: (next: Partial<Settings>) => void;
}) {
  const c = demo[settings.caseId];
  const [typedFor, setTypedFor] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const typed = typedFor === c.text;
  const quiz = quizQuestions[settings.q - 1] ?? quizQuestions[0];

  useEffect(() => {
    if (!busy) return;
    const id = window.setTimeout(() => {
      setBusy(false);
    }, 2000);
    return () => {
      window.clearTimeout(id);
    };
  }, [busy]);

  let answer: ReactNode = <div className="dev-answer-empty" />;
  if (c.answer === 'choices' && c.options && c.prompt) {
    answer = (
      <Choices
        key={settings.caseId}
        prompt={c.prompt}
        options={c.options}
        disabled={!typed || chosen !== null}
        onChoose={(i) => {
          setChosen(i);
          onEvent(`onChoose(${String(i)})`);
          window.setTimeout(() => {
            setChosen(null);
          }, 1200);
        }}
      />
    );
  } else if (c.answer === 'quiz' && quiz) {
    answer = (
      <QuizGrid
        prompt={quiz.prompt}
        options={quiz.options}
        disabled={!typed}
        onChoose={(i) => {
          onEvent(`QuizGrid onChoose(${String(i)}) · вопрос ${String(settings.q)}`);
          onSettings({ q: (settings.q % quizQuestions.length) + 1 });
        }}
        onBack={
          settings.q > 1
            ? () => {
                onEvent('onBack');
                onSettings({ q: settings.q - 1 });
              }
            : undefined
        }
      />
    );
  } else if (c.answer === 'input' && c.prompt && typed) {
    answer = (
      <TextInput
        key={settings.caseId}
        prompt={c.prompt}
        placeholder={ui.placeholder}
        minWords={5}
        maxChars={1500}
        tooShort={ui.tooShort}
        busy={busy}
        onSubmit={(text) => {
          onEvent(`onSubmit: ${String(text.length)} симв.`);
          setBusy(true);
        }}
      />
    );
  }

  return (
    <GameShell
      top={
        <TopBar
          title={ui.topTitle}
          level={{ current: 5, total: 5 }}
          stars={1}
          soundOn
          onPause={() => {
            onEvent('пауза');
          }}
          onToggleSound={() => {
            onEvent('звук');
          }}
        />
      }
      scene={<Scene bg={c.bg} actors={c.actors} />}
      dialog={
        <DialogBox
          speaker={c.speaker}
          text={c.text}
          typing={settings.typing}
          onTyped={() => {
            setTypedFor(c.text);
            onEvent('onTyped');
          }}
          onAdvance={
            c.answer === 'none'
              ? () => {
                  onEvent('onAdvance');
                }
              : undefined
          }
        />
      }
      answer={answer}
      side={
        <AdvisorStub
          onClose={() => {
            onSettings({ side: false });
          }}
        />
      }
      sideOpen={settings.side}
      onSideClose={() => {
        onSettings({ side: false });
      }}
      sideLabel={ui.advisor}
    />
  );
}

// --- Панель переключателей ---

function DevPanel({
  settings,
  events,
  glyphs,
  onSettings,
}: {
  settings: Settings;
  events: string[];
  glyphs: GlyphCheck | null;
  onSettings: (next: Partial<Settings>) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <aside className="dev-panel" data-open={open ? '' : undefined}>
      <button
        type="button"
        className="dev-panel__toggle"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        {ui.panel} {open ? '▴' : '▾'}
      </button>
      {open && (
        <div className="dev-panel__body">
          <p className="dev-panel__title">{ui.title}</p>
          <fieldset>
            <legend>{ui.cases}</legend>
            {CASES.map((id) => (
              <label key={id}>
                <input
                  type="radio"
                  name="case"
                  checked={settings.caseId === id}
                  onChange={() => {
                    onSettings({ caseId: id });
                  }}
                />{' '}
                {demo[id].label}
              </label>
            ))}
          </fieldset>
          <label>
            <input
              type="checkbox"
              checked={settings.side}
              onChange={(e) => {
                onSettings({ side: e.target.checked });
              }}
            />{' '}
            {ui.side}
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.narrow}
              onChange={(e) => {
                onSettings({ narrow: e.target.checked });
              }}
            />{' '}
            {ui.narrow}
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.typing}
              onChange={(e) => {
                onSettings({ typing: e.target.checked });
              }}
            />{' '}
            {ui.typing}
          </label>
          <label>
            {ui.question}{' '}
            <select
              value={settings.q}
              onChange={(e) => {
                onSettings({ q: Number(e.target.value) });
              }}
            >
              {quizQuestions.map((q, i) => (
                <option key={q.prompt} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <p className="dev-panel__label">{ui.glyphs}</p>
          <p data-testid="glyph-check">
            {glyphs
              ? `${String(glyphs.ok)}/${String(glyphs.total)} · реплика ${String(glyphs.sample.table)} = ${String(glyphs.sample.dom)} px`
              : ui.checking}
          </p>
          {glyphs && glyphs.bad.length > 0 && (
            <p className="dev-panel__bad">{glyphs.bad.slice(0, 8).join(', ')}</p>
          )}
          <p className="dev-panel__label">{ui.events}</p>
          <ol className="dev-panel__events" data-testid="events">
            {events.length === 0 ? <li>{ui.none}</li> : events.map((e, i) => <li key={i}>{e}</li>)}
          </ol>
        </div>
      )}
    </aside>
  );
}

function Preview() {
  const [settings, setSettings] = useState<Settings>(readSettings);
  const [events, setEvents] = useState<string[]>([]);
  const glyphs = useGlyphCheck(!settings.embed);

  const update = (next: Partial<Settings>) => {
    setSettings((prev) => {
      const merged = { ...prev, ...next };
      window.history.replaceState(null, '', `?${toQuery(merged, merged.embed)}`);
      return merged;
    });
  };
  const log = (event: string) => {
    setEvents((prev) => [event, ...prev].slice(0, 6));
  };

  if (settings.embed) return <Game settings={settings} onEvent={log} onSettings={update} />;

  return (
    <>
      {settings.narrow ? (
        <div className="dev-frame-wrap">
          <iframe
            className="dev-frame"
            title={ui.title}
            src={`dialog.html?${toQuery(settings, true)}`}
            width={800}
            height={600}
          />
        </div>
      ) : (
        <Game settings={settings} onEvent={log} onSettings={update} />
      )}
      <DevPanel settings={settings} events={events} glyphs={glyphs} onSettings={update} />
    </>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('#root element is missing in dev/dialog.html');

createRoot(rootElement).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
