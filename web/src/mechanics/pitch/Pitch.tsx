// Механика «питч в лифте» (T-19, уровень 5): самопрезентация в TextInput за `seconds` секунд.
// Таймер идёт с первой буквы (вступление советника и реплики до шага его не съедают) и стоит,
// пока открыто окно поверх экрана (пауза, советник окном). Табло лифта — этаж и время — в сцене.
// «Отправить» (не меньше minWords) или конец времени (что успел) → запрос `feedback`, ответ
// у советника, игрок идёт дальше. Питч очков не даёт: { score: 0, max: 0, answers: текст }.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAiAnswer } from '@/engine/useAiAnswer';
import type { AiStepRequest, MechanicProps, SceneDef, Tpl } from '@/engine/types';
import type { Progress } from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { DraftField, HintScene, modalOpen, useHint } from './textStep';
import { clock, floorAt } from './timer';
import './Pitch.css';

/** Что видят функции запросов: `text` — питч или черновик (для подсказки). */
export interface PitchContext {
  progress: Progress;
  text: string;
  tpl: (text: Tpl) => string;
}

export interface PitchConfig {
  /** Сцена лифта (та же, что у части уровня); герой — по выбору игрока. */
  scene: SceneDef;
  /** Время на питч, секунд. */
  seconds: number;
  /** Этажи на табло: с какого и до какого лифт едет за `seconds`. */
  floors: readonly [number, number];
  minWords: number;
  maxChars: number;
  texts: {
    placeholder: Tpl;
    tooShort: Tpl;
    /** Табло: «Этаж 5». */
    floor: (n: number) => string;
    /** Кнопка подсказки в сцене. */
    hint: Tpl;
    /** Диалог после «Отправить», пока советник читает. */
    sent: Tpl;
    /** Диалог, когда время вышло. */
    timeUp: Tpl;
  };
  /** Отзыв на питч — ответ у советника. */
  feedback: (ctx: PitchContext) => AiStepRequest;
  /** Подсказка по кнопке; `ctx.text` — черновик. */
  hint: (ctx: PitchContext) => AiStepRequest;
}

type Sent = 'early' | 'timeUp';

export function Pitch({
  config,
  prompt,
  tpl,
  Zone,
  advisor,
  progress,
  onDone,
}: MechanicProps<PitchConfig>) {
  const { ask } = useAiAnswer(advisor);
  const hint = useHint(advisor);
  const draft = useRef('');
  const [started, setStarted] = useState(false);
  const [left, setLeft] = useState(config.seconds);
  const [sent, setSent] = useState<Sent | null>(null);
  const running = started && sent === null;

  const submit = (text: string, how: Sent) => {
    if (sent !== null) return;
    setSent(how);
    hint.cancel();
    ask(config.feedback({ progress, text, tpl }), () => {
      onDone({ score: 0, max: 0, answers: text });
    });
  };

  // Тик раз в секунду, пока идёт время; конец времени — отправка того, что успел.
  const submitRef = useRef(submit);
  useLayoutEffect(() => {
    submitRef.current = submit;
  });
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      if (!modalOpen()) setLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [running]);
  useEffect(() => {
    if (running && left === 0) submitRef.current(draft.current, 'timeUp');
  }, [running, left]);

  const floor = floorAt(config.seconds - left, config.seconds, config.floors);
  const dialog =
    sent === null
      ? (prompt ?? '')
      : tpl(sent === 'timeUp' ? config.texts.timeUp : config.texts.sent);
  const instruction = prompt ?? '';

  return (
    <>
      <Zone name="scene">
        <HintScene
          scene={config.scene}
          look={progress.hero.look}
          hint={tpl(config.texts.hint)}
          hintDisabled={sent !== null || hint.busy}
          onHint={() => {
            hint.ask(config.hint({ progress, text: draft.current, tpl }));
          }}
        >
          <p className="pitch-hud frame--plate" role="timer">
            <span>{config.texts.floor(floor)}</span>
            <span>{clock(left)}</span>
          </p>
        </HintScene>
      </Zone>
      <Zone name="dialog">
        <DialogBox text={dialog} />
      </Zone>
      <Zone name="answer">
        <DraftField
          prompt={instruction}
          placeholder={tpl(config.texts.placeholder)}
          minWords={config.minWords}
          maxChars={config.maxChars}
          tooShort={tpl(config.texts.tooShort)}
          busy={sent !== null}
          onDraft={(text) => {
            draft.current = text;
            if (!started && text.trim() !== '') setStarted(true);
          }}
          onSubmit={(text) => {
            submit(text, 'early');
          }}
        />
      </Zone>
    </>
  );
}
