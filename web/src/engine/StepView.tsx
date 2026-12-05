// Шаг уровня по step.kind: реплика, выбор, ввод, механика, ответ ИИ.
// Шаг рисует себя через <Zone fallback>: механика своей <Zone> перекрывает диалог и сцену.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { uiGame } from '@/data/uiGame';
import type { Progress } from '@/state';
import { Choices } from '@/ui/Choices';
import { choiceLayout } from '@/ui/ChoicesLayout';
import { DialogBox } from '@/ui/DialogBox';
import { TextInput } from '@/ui/TextInput';
import { useZoneWidth } from '@/ui/text';
import { useAdvisorHint } from './chrome';
import { answeredByAdvisor, useAiAnswer, type AiAnswerState } from './useAiAnswer';
import { Zone } from './Zones';
import type {
  AdvisorApi,
  AiContext,
  AiStep,
  ChoiceStep,
  InputStep,
  LevelDef,
  LineStep,
  MechanicResult,
  MechanicStep,
  SpeakerId,
  Step,
  Tpl,
} from './types';
import { speakerName } from './level';

/** Что шаг сообщает при переходе дальше. */
export interface StepOutcome {
  /** Очки за шаг и сколько было можно (верный выбор: 1 из 1). */
  score?: number;
  max?: number;
  /** Ответ игрока — в ответы уровня под id шага. */
  answer?: unknown;
  hrScores?: readonly number[];
}

/** Что шагу даёт LevelRunner. */
export interface StepEnv {
  def: LevelDef;
  tpl: (text: Tpl) => string;
  advisor: AdvisorApi;
  progress: Progress;
  /** Ответы шагов этой попытки. */
  answers: Readonly<Record<string, unknown>>;
}

export interface StepViewProps {
  step: Step;
  env: StepEnv;
  /** Шаг закончен. Вызывается один раз (повторные вызовы движок игнорирует). */
  onNext: (outcome?: StepOutcome) => void;
}

interface ViewProps<S extends Step> {
  step: S;
  env: StepEnv;
  onNext: (outcome?: StepOutcome) => void;
}

function nameOf(env: StepEnv, id: SpeakerId | undefined): string | undefined {
  const name = speakerName(env.def, id);
  return name === undefined ? undefined : env.tpl(name);
}

/** Шаг по виду. Подсказка «?» — поле hint шага. */
export function StepView({ step, env, onNext }: StepViewProps) {
  useAdvisorHint(step.hint === undefined ? undefined : env.tpl(step.hint));
  switch (step.kind) {
    case 'line':
      return <LineView step={step} env={env} onNext={onNext} />;
    case 'choice':
      return <ChoiceView step={step} env={env} onNext={onNext} />;
    case 'input':
      return <InputView step={step} env={env} onNext={onNext} />;
    case 'mechanic':
      return <MechanicView step={step} env={env} onNext={onNext} />;
    case 'ai':
      return <AiView step={step} env={env} onNext={onNext} />;
  }
}

function LineView({ step, env, onNext }: ViewProps<LineStep>) {
  const speaker = nameOf(env, step.speaker);
  return (
    <Zone name="dialog" fallback>
      <DialogBox
        speaker={speaker}
        text={env.tpl(step.text)}
        onAdvance={() => {
          onNext();
        }}
      />
    </Zone>
  );
}

export interface ChoiceAnswerProps {
  prompt: string;
  options: readonly { text: string }[];
  /** Текст в диалоге допечатан: варианты доступны. */
  typed: boolean;
  onChoose: (index: number) => void;
}

/**
 * Варианты в зоне ответа. Ряд кнопок виден и во время печати (недоступный), столбец в
 * AnswerPanel — только после неё: панель закрыла бы диалог, который игрок ещё читает.
 */
export function ChoiceAnswer({ prompt, options, typed, onChoose }: ChoiceAnswerProps) {
  const zone = useZoneWidth();
  const texts = useMemo(() => options.map((o) => o.text), [options]);
  const row = choiceLayout(texts, zone).mode === 'row';
  if (!typed && !row) return <div className="zone-idle zone-idle--answer" />;
  return <Choices prompt={prompt} options={options} onChoose={onChoose} disabled={!typed} />;
}

function ChoiceView({ step, env, onNext }: ViewProps<ChoiceStep>) {
  const [typed, setTyped] = useState(false);
  const [picked, setPicked] = useState<{ reply: string; outcome: StepOutcome } | null>(null);
  const speaker = nameOf(env, step.speaker);
  const replyBy = nameOf(env, step.replyBy ?? step.speaker);
  const prompt = env.tpl(step.prompt);
  const { tpl } = env;
  const options = useMemo(() => step.options.map((o) => ({ text: tpl(o.text) })), [step, tpl]);

  const choose = (index: number) => {
    const option = step.options[index];
    if (!option || picked) return;
    const outcome: StepOutcome = { score: option.correct ? 1 : 0, max: 1, answer: index };
    // ТЗ: проиграть нельзя — при ошибке советник сам объясняет, игрок идёт дальше.
    if (!option.correct && option.advisor) {
      env.advisor.say(
        { text: tpl(option.advisor.text), mood: option.advisor.mood ?? 'hint' },
        { auto: true },
      );
    }
    if (option.reply === undefined) {
      onNext(outcome);
      return;
    }
    setPicked({ reply: tpl(option.reply), outcome });
  };

  if (picked) {
    return (
      <Zone name="dialog" fallback>
        <DialogBox
          speaker={replyBy}
          text={picked.reply}
          onAdvance={() => {
            onNext(picked.outcome);
          }}
        />
      </Zone>
    );
  }

  return (
    <>
      <Zone name="dialog" fallback>
        <DialogBox
          speaker={speaker}
          text={prompt}
          onTyped={() => {
            setTyped(true);
          }}
        />
      </Zone>
      <Zone name="answer" fallback>
        <ChoiceAnswer prompt={prompt} options={options} typed={typed} onChoose={choose} />
      </Zone>
    </>
  );
}

function aiContext(env: StepEnv, answers: Readonly<Record<string, unknown>>, answer?: string) {
  const ctx: AiContext = { progress: env.progress, answers, answer, tpl: env.tpl };
  return ctx;
}

/** Диалог, пока ждём ответ ИИ и когда он пришёл (если отвечает собеседник). */
function AiDialog({
  env,
  state,
  waitText,
  onAdvance,
}: {
  env: StepEnv;
  state: AiAnswerState;
  waitText: string;
  onAdvance: () => void;
}) {
  const speaker = nameOf(env, state.status === 'idle' ? undefined : state.speaker);
  if (state.status === 'idle') return null;
  if (state.byAdvisor) {
    return (
      <Zone name="dialog" fallback>
        <DialogBox text={waitText} />
      </Zone>
    );
  }
  return (
    <Zone name="dialog" fallback>
      {state.status === 'waiting' ? (
        <DialogBox speaker={speaker} text={uiGame.step.speakerWait} />
      ) : (
        <DialogBox speaker={speaker} text={state.text} onAdvance={onAdvance} />
      )}
    </Zone>
  );
}

/** Фокус в поле ввода шага, если фокус ни у кого (окно советника его не теряет). */
function useFocusField(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      ref.current?.querySelector<HTMLElement>('textarea, input')?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [ref]);
}

function InputView({ step, env, onNext }: ViewProps<InputStep>) {
  const speaker = nameOf(env, step.speaker);
  const { state, ask } = useAiAnswer(env.advisor);
  const answerRef = useRef('');
  const fieldRef = useRef<HTMLDivElement>(null);
  useFocusField(fieldRef);
  const prompt = env.tpl(step.prompt);

  const submit = (text: string) => {
    answerRef.current = text;
    if (!step.ai) {
      onNext({ answer: text });
      return;
    }
    const request = step.ai(aiContext(env, { ...env.answers, [step.id]: text }, text));
    ask(request, () => {
      // Советник показал ответ в окне — игрок идёт дальше, окно остаётся открытым.
      if (answeredByAdvisor(request)) onNext({ answer: text });
    });
  };

  if (state.status !== 'idle' && !state.byAdvisor) {
    return (
      <AiDialog
        env={env}
        state={state}
        waitText={uiGame.step.advisorWait}
        onAdvance={() => {
          onNext({ answer: answerRef.current });
        }}
      />
    );
  }

  return (
    <>
      <Zone name="dialog" fallback>
        <DialogBox speaker={speaker} text={prompt} />
      </Zone>
      <Zone name="answer" fallback>
        <div ref={fieldRef} className="step-field">
          <TextInput
            key={step.id}
            prompt={prompt}
            placeholder={env.tpl(step.placeholder ?? uiGame.step.placeholder)}
            minWords={step.minWords}
            maxChars={step.maxChars}
            tooShort={
              step.tooShort === undefined
                ? uiGame.step.tooShort(step.minWords)
                : env.tpl(step.tooShort)
            }
            busy={state.status === 'waiting'}
            onSubmit={submit}
          />
        </div>
      </Zone>
    </>
  );
}

function AiView({ step, env, onNext }: ViewProps<AiStep>) {
  const { state, ask } = useAiAnswer(env.advisor);
  const textRef = useRef('');

  // Запрос — при входе в шаг. В StrictMode первый запрос отменяет useAiAnswer, ответ придёт на второй.
  useEffect(() => {
    const request = step.request(aiContext(env, env.answers));
    ask(request, (text) => {
      textRef.current = text;
      if (answeredByAdvisor(request)) onNext({ answer: text });
    });
    // Шаг и окружение фиксированы на время шага: LevelRunner даёт новый key на каждый шаг.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AiDialog
      env={env}
      state={state}
      waitText={env.tpl(step.wait ?? uiGame.step.advisorWait)}
      onAdvance={() => {
        onNext({ answer: textRef.current });
      }}
    />
  );
}

function MechanicView({ step, env, onNext }: ViewProps<MechanicStep>) {
  const prompt = step.prompt === undefined ? undefined : env.tpl(step.prompt);
  // Повторный onDone той же механики LevelRunner игнорирует: шаг уже другой.
  const onDone = useCallback(
    (result: MechanicResult) => {
      onNext({
        score: result.score,
        max: result.max,
        answer: result.answers,
        hrScores: result.hrScores,
      });
    },
    [onNext],
  );

  return (
    <>
      <Zone name="dialog" fallback>
        <DialogBox text={prompt ?? ''} />
      </Zone>
      {step.render({
        stepId: step.id,
        prompt,
        tpl: env.tpl,
        Zone,
        advisor: env.advisor,
        progress: env.progress,
        onDone,
      })}
    </>
  );
}
