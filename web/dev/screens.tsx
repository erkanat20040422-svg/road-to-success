import { StrictMode, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/index.css';
import type { AdvisorMood, HeroLook } from '@/assets/registry';
import { LEVEL_TOTAL, levelTexts, stageTexts } from '@/data/stages';
import { routeStations, type RouteStageId } from '@/logic/route';
import {
  initialProgress,
  LEVEL_IDS,
  progressReducer,
  STAGE_ORDER,
  type EarnedStars,
  type LevelId,
  type Progress,
  type ProgressAction,
  type StageId,
  type Stars,
} from '@/state';
import { AdvisorPanel } from '@/ui/AdvisorPanel';
import { GameShell } from '@/ui/GameShell';
import { LevelIntro } from '@/ui/LevelIntro';
import { LevelResult } from '@/ui/LevelResult';
import { PauseMenu } from '@/ui/PauseMenu';
import { RouteMap } from '@/ui/RouteMap';
import { Scene } from '@/ui/Scene';
import { TopBar } from '@/ui/TopBar';
import './screens.css';

// Dev-страница T-09, не игровой экран: подписи здесь, а не в src/data.
const text = {
  tabs: { advisor: 'Советник', map: 'Карта', result: 'Итог', pause: 'Пауза', intro: 'Заставка' },
  advisor: {
    open: 'Открыть',
    auto: 'Сам (фокус)',
    thinking: 'Думает',
    ask: 'Спросить',
    longToggle: 'Длинный',
    moods: { normal: 'обычный', hint: 'подсказка', approve: 'одобряю' },
    short:
      'Начни с приветствия и представься: имя и зачем звонишь. Секретарь поможет, если цель понятна.',
    longText:
      'Хорошее начало! Ты представился и сразу назвал цель звонка — так секретарю легче помочь. ' +
      'Дальше попроси соединить с тем, кто отвечает за стажировки, и уточни, удобно ли говорить. ' +
      'Если человека нет на месте, спроси, когда лучше перезвонить, или попроси его почту. ' +
      'Не обещай того, чего не сможешь сделать, и в конце поблагодари за помощь. ' +
      'Этот текст длинный нарочно: в игре его разобьёт на страницы PagedText из T-08.',
    asked: (q: string) => `Ты спросил: «${q}». Ответ ИИ появится здесь (T-17).`,
  },
  map: {
    variants: {
      fresh: 'Новая игра',
      mid: 'Середина',
      all: 'Всё пройдено',
      mvp: 'Только 1 и 5',
      walk: 'Переход 1→5',
    },
  },
  result: { stars: (n: number) => `${String(n)}★`, best: 'best ★★★' },
  pause: { open: 'Открыть паузу' },
  events: {
    selected: (s: string) => `выбрано: ${s}`,
    asked: 'вопрос отправлен',
    restart: 'начать заново!',
    map: 'пауза → карта',
    intro: 'заставка ушла',
  },
  advisorLabel: 'ИИ-советник',
};

type Tab = keyof typeof text.tabs;
type MapVariant = keyof typeof text.map.variants;

const ALL: readonly StageId[] = STAGE_ORDER;
const MVP: readonly StageId[] = STAGE_ORDER.filter(
  (s) => s !== 'level2' && s !== 'level3' && s !== 'level4',
);
const HERO_LOOK: HeroLook = 2;

function play(actions: ProgressAction[], from: Progress = initialProgress()): Progress {
  return actions.reduce(progressReducer, from);
}

const profession = play([
  { type: 'setConsent', consent: true },
  ...(['I', 'I', 'R', 'A', 'S', 'C'] as const).map((answer): ProgressAction => ({
    type: 'answerHolland',
    answer,
  })),
  { type: 'pickProfession', professionId: 'dev' },
  { type: 'setWhyText', text: 'Люблю разбираться в сложных задачах' },
  { type: 'setWhyFeedback', feedback: 'Хорошо' },
]);

const level = (id: LevelId, stars: EarnedStars): ProgressAction[] => [
  { type: 'startLevel', level: id },
  { type: 'completeLevel', level: id, stars, score: stars * 3, max: 9, answers: {} },
];

const mapVariants: Record<
  MapVariant,
  { progress: Progress; implemented: readonly StageId[]; from?: RouteStageId }
> = {
  fresh: { progress: play([{ type: 'setConsent', consent: true }]), implemented: ALL },
  mid: {
    progress: play([...level('level1', 3), ...level('level2', 2)], profession),
    implemented: ALL,
  },
  all: {
    progress: play(
      [
        ...LEVEL_IDS.flatMap((id, i) => level(id, ((i % 3) + 1) as EarnedStars)),
        { type: 'setPlanDraft', goal: 'Цель', skills: [] },
        {
          type: 'setPlanResult',
          result: { steps: [], risks: [], first_step: 'Записаться на курс' },
        },
      ],
      profession,
    ),
    implemented: ALL,
  },
  mvp: { progress: play(level('level1', 2), profession), implemented: MVP },
  walk: { progress: play(level('level1', 2), profession), implemented: MVP, from: 'level1' },
};

function Btn({
  pressed,
  onClick,
  children,
}: {
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="dev-btn" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

function Preview() {
  const [tab, setTab] = useState<Tab>('advisor');
  const [event, setEvent] = useState('');
  const [sound, setSound] = useState(true);

  const [sideOpen, setSideOpen] = useState(false);
  const [autoFocus, setAutoFocus] = useState(false);
  const [mood, setMood] = useState<AdvisorMood>('normal');
  const [thinking, setThinking] = useState(false);
  const [withAsk, setWithAsk] = useState(true);
  const [long, setLong] = useState(false);
  const [asked, setAsked] = useState<string | undefined>();

  const [mapVariant, setMapVariant] = useState<MapVariant>('mvp');
  const [walkKey, setWalkKey] = useState(0);
  const [stars, setStars] = useState<EarnedStars>(2);
  const [best, setBest] = useState<Stars | undefined>();
  const [paused, setPaused] = useState(false);
  const [intro, setIntro] = useState<LevelId | undefined>();

  const closeSide = () => {
    setSideOpen(false);
    setAutoFocus(false);
  };
  const log = (message: string) => {
    setEvent(message);
  };

  const map = mapVariants[mapVariant];
  const scenes: Record<Tab, ReactNode> = {
    advisor: (
      <Scene
        bg="bg-desk-phone"
        actors={[
          { who: 'hero', sprite: 'hero-3', x: 0.3 },
          { who: 'npc', sprite: 'npc-secretary', x: 0.75 },
        ]}
      />
    ),
    map: (
      <RouteMap
        key={`${mapVariant}-${String(walkKey)}`}
        stations={routeStations(map.progress, map.implemented)}
        look={HERO_LOOK}
        from={map.from}
        onSelect={(stage) => {
          log(text.events.selected(stage));
        }}
      />
    ),
    result: (
      <LevelResult
        key={`${String(stars)}-${String(best)}`}
        level="level1"
        stars={stars}
        best={best}
      />
    ),
    pause: <Scene bg="bg-cafe" actors={[{ who: 'hero', sprite: 'hero-1', x: 0.4 }]} />,
    intro: <Scene bg="bg-elevator" actors={[{ who: 'hero', sprite: 'hero-4', x: 0.5 }]} />,
  };

  const variants: Record<Tab, ReactNode> = {
    advisor: (
      <>
        {(Object.keys(text.advisor.moods) as AdvisorMood[]).map((m) => (
          <Btn
            key={m}
            pressed={mood === m}
            onClick={() => {
              setMood(m);
            }}
          >
            {text.advisor.moods[m]}
          </Btn>
        ))}
        <Btn
          pressed={thinking}
          onClick={() => {
            setThinking((v) => !v);
          }}
        >
          {text.advisor.thinking}
        </Btn>
        <Btn
          pressed={withAsk}
          onClick={() => {
            setWithAsk((v) => !v);
          }}
        >
          {text.advisor.ask}
        </Btn>
        <Btn
          pressed={long}
          onClick={() => {
            setLong((v) => !v);
          }}
        >
          {text.advisor.longToggle}
        </Btn>
        <Btn
          pressed={sideOpen && autoFocus}
          onClick={() => {
            setAutoFocus(true);
            setSideOpen(true);
          }}
        >
          {text.advisor.auto}
        </Btn>
      </>
    ),
    map: (Object.keys(text.map.variants) as MapVariant[]).map((v) => (
      <Btn
        key={v}
        pressed={mapVariant === v}
        onClick={() => {
          setMapVariant(v);
          setWalkKey((k) => k + 1);
        }}
      >
        {text.map.variants[v]}
      </Btn>
    )),
    result: (
      <>
        {([1, 2, 3] as const).map((n) => (
          <Btn
            key={n}
            pressed={stars === n}
            onClick={() => {
              setStars(n);
            }}
          >
            {text.result.stars(n)}
          </Btn>
        ))}
        <Btn
          pressed={best === 3}
          onClick={() => {
            setBest((b) => (b === 3 ? undefined : 3));
          }}
        >
          {text.result.best}
        </Btn>
      </>
    ),
    pause: (
      <Btn
        onClick={() => {
          setPaused(true);
        }}
      >
        {text.pause.open}
      </Btn>
    ),
    intro: LEVEL_IDS.map((id) => (
      <Btn
        key={id}
        onClick={() => {
          setIntro(id);
        }}
      >
        {levelTexts[id].short}
      </Btn>
    )),
  };

  const topTitle = tab === 'result' ? levelTexts.level1.title : stageTexts.profession.title;
  const advisorBody = asked ?? (long ? text.advisor.longText : text.advisor.short);

  return (
    <GameShell
      top={
        <TopBar
          title={event ? `${topTitle} · ${event}` : topTitle}
          level={tab === 'result' ? { current: 1, total: LEVEL_TOTAL } : undefined}
          stars={tab === 'result' ? stars : undefined}
          soundOn={sound}
          onPause={() => {
            setPaused(true);
          }}
          onToggleSound={() => {
            setSound((s) => !s);
          }}
          onHelp={() => {
            setAutoFocus(false);
            setSideOpen((open) => !open);
          }}
        />
      }
      scene={scenes[tab]}
      dialog={<div className="dev-zone dev-zone--dialog">{variants[tab]}</div>}
      answer={
        <div className="dev-zone dev-zone--answer">
          {(Object.keys(text.tabs) as Tab[]).map((t) => (
            <Btn
              key={t}
              pressed={tab === t}
              onClick={() => {
                setTab(t);
              }}
            >
              {text.tabs[t]}
            </Btn>
          ))}
        </div>
      }
      side={
        <AdvisorPanel
          mood={mood}
          thinking={thinking}
          onClose={closeSide}
          autoFocus={autoFocus}
          ask={
            withAsk
              ? {
                  onAsk: (q) => {
                    setAsked(text.advisor.asked(q));
                    setThinking(true);
                    log(text.events.asked);
                    window.setTimeout(() => {
                      setThinking(false);
                    }, 1500);
                  },
                  busy: thinking,
                }
              : undefined
          }
        >
          <p className="dev-advisor-text">{advisorBody}</p>
        </AdvisorPanel>
      }
      sideOpen={sideOpen}
      onSideClose={closeSide}
      sideLabel={text.advisorLabel}
      overlay={
        paused ? (
          <PauseMenu
            sound={sound}
            onResume={() => {
              setPaused(false);
            }}
            onToggleSound={() => {
              setSound((s) => !s);
            }}
            onMap={() => {
              setPaused(false);
              setTab('map');
              log(text.events.map);
            }}
            onRestart={() => {
              setPaused(false);
              log(text.events.restart);
            }}
          />
        ) : intro ? (
          <LevelIntro
            key={intro}
            level={intro}
            onDone={() => {
              setIntro(undefined);
              log(text.events.intro);
            }}
          />
        ) : undefined
      }
    />
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('#root element is missing in dev/screens.html');

createRoot(rootElement).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
