// Механика «собеседование» (T-19, уровень 5): HR задаёт вопросы (ivQs), игрок отвечает в
// TextInput. После ответа — «...» в диалоге и реакция HR (`reaction`, говорит HR), «дальше» по ▼.
// После последней реакции — итоговая оценка (`evaluate`, JSON): советник показывает её окном
// (`texts.report`, длинное листается), HR прощается, ▼ завершает механику:
// { score: сумма оценок, max: 5 × критериев, hrScores: оценки по критериям, answers }.
// Кнопка «Подсказка» в сцене — наводящий вопрос советника к текущему вопросу и черновику.
import { useEffect, useRef, useState } from 'react';
import { useAiPort, type AiJsonRequest } from '@/ai/port';
import { INTERVIEW_CRITERIA } from '@/data/fallbacks';
import { useAiAnswer } from '@/engine/useAiAnswer';
import type { AiStepRequest, MechanicProps, SceneDef, SpeakerId, Tpl } from '@/engine/types';
import { DraftField, HintScene, useHint } from '@/mechanics/pitch/textStep';
import type { InterviewEval, Progress } from '@/state';
import { DialogBox } from '@/ui/DialogBox';

export interface InterviewContext {
  progress: Progress;
  tpl: (text: Tpl) => string;
}

export interface InterviewConfig {
  /** Сцена переговорной (та же, что у части уровня); герой — по выбору игрока. */
  scene: SceneDef;
  /** Кто задаёт вопросы: id говорящего (реакции ИИ) и имя на плашке. */
  hr: { id: SpeakerId; name: Tpl };
  /** Вопросы по порядку; сколько вопросов, столько и ответов. */
  questions: (ctx: InterviewContext) => readonly string[];
  minWords: number;
  maxChars: number;
  texts: {
    placeholder: Tpl;
    tooShort: Tpl;
    /** Кнопка подсказки в сцене. */
    hint: Tpl;
    /** HR обдумывает ответ. */
    wait: Tpl;
    /** HR, пока идёт итоговая оценка. */
    evaluating: Tpl;
    /** HR после оценки; ▼ — конец собеседования. */
    closing: Tpl;
    /** Оценка в окне советника: реплики по очереди. */
    report: (evaluation: InterviewEval) => readonly string[];
  };
  /** Реакция HR на ответ (`speaker` — id HR: ответ в диалоге). */
  reaction: (ctx: InterviewContext & { index: number; answer: string }) => AiStepRequest;
  /** Подсказка по кнопке. */
  hint: (ctx: InterviewContext & { index: number; draft: string }) => AiStepRequest;
  /** Итоговая оценка по всем ответам. */
  evaluate: (
    ctx: InterviewContext & { answers: readonly string[] },
  ) => Omit<AiJsonRequest<InterviewEval>, 'signal'>;
}

/** Что механика сохраняет в ответы уровня (InterviewEval — под id шага, docs/architecture.md). */
export interface InterviewAnswers {
  answers: string[];
  reactions: string[];
  evaluation: InterviewEval;
}

/** Оценки HR в порядке критериев INTERVIEW_CRITERIA (для звёзд по HR_RULE). */
export function hrScoresOf(evaluation: InterviewEval): number[] {
  return INTERVIEW_CRITERIA.map((criterion) => evaluation.scores[criterion]).filter(
    (score): score is number => typeof score === 'number',
  );
}

type Phase =
  | { kind: 'answer'; index: number }
  | { kind: 'reaction'; index: number }
  | { kind: 'eval' }
  | { kind: 'closing'; evaluation: InterviewEval };

export function Interview({
  config,
  tpl,
  Zone,
  advisor,
  progress,
  onDone,
}: MechanicProps<InterviewConfig>) {
  const port = useAiPort();
  const { state: reply, ask } = useAiAnswer(advisor);
  const hint = useHint(advisor);
  const [questions] = useState(() => config.questions({ progress, tpl }));
  const [phase, setPhase] = useState<Phase>({ kind: 'answer', index: 0 });
  const answers = useRef<string[]>([]);
  const reactions = useRef<string[]>([]);
  const draft = useRef('');
  const evalAbort = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      evalAbort.current?.abort();
    },
    [],
  );

  const hrName = tpl(config.hr.name);
  const ctx: InterviewContext = { progress, tpl };

  const submit = (index: number, text: string) => {
    hint.cancel();
    answers.current[index] = text;
    draft.current = '';
    setPhase({ kind: 'reaction', index });
    ask(config.reaction({ ...ctx, index, answer: text }), (value) => {
      reactions.current[index] = value;
    });
  };

  const evaluate = () => {
    setPhase({ kind: 'eval' });
    advisor.think({ auto: true });
    const abort = new AbortController();
    evalAbort.current = abort;
    const request = config.evaluate({ ...ctx, answers: [...answers.current] });
    port.json<InterviewEval>({ ...request, signal: abort.signal }).then(
      ({ value }) => {
        if (abort.signal.aborted) return;
        advisor.say(
          config.texts.report(value).map((text) => ({ text })),
          { auto: true },
        );
        setPhase({ kind: 'closing', evaluation: value });
      },
      () => {
        // Отменён: игрок ушёл с уровня.
      },
    );
  };

  const afterReaction = (index: number) => {
    if (index + 1 < questions.length) setPhase({ kind: 'answer', index: index + 1 });
    else evaluate();
  };

  const finish = (evaluation: InterviewEval) => {
    const hrScores = hrScoresOf(evaluation);
    const result: InterviewAnswers = {
      answers: [...answers.current],
      reactions: [...reactions.current],
      evaluation,
    };
    onDone({
      score: hrScores.reduce((sum, s) => sum + s, 0),
      max: 5 * hrScores.length,
      hrScores,
      answers: result,
    });
  };

  // Одна DialogBox на всё собеседование (без key): меняется только текст и «дальше».
  let text = '';
  let onAdvance: (() => void) | undefined;
  switch (phase.kind) {
    case 'answer':
      text = questions[phase.index] ?? '';
      break;
    case 'reaction': {
      const { index } = phase;
      if (reply.status === 'done') {
        text = reply.text;
        onAdvance = () => {
          afterReaction(index);
        };
      } else {
        text = tpl(config.texts.wait);
      }
      break;
    }
    case 'eval':
      text = tpl(config.texts.evaluating);
      break;
    case 'closing': {
      const { evaluation } = phase;
      text = tpl(config.texts.closing);
      onAdvance = () => {
        finish(evaluation);
      };
      break;
    }
  }

  const answering = phase.kind === 'answer' ? phase.index : null;

  return (
    <>
      <Zone name="scene">
        <HintScene
          scene={config.scene}
          look={progress.hero.look}
          hint={tpl(config.texts.hint)}
          hintDisabled={answering === null || hint.busy}
          onHint={() => {
            if (answering === null) return;
            hint.ask(config.hint({ ...ctx, index: answering, draft: draft.current }));
          }}
        />
      </Zone>
      <Zone name="dialog">
        <DialogBox speaker={hrName} text={text} onAdvance={onAdvance} />
      </Zone>
      {answering !== null && (
        <Zone name="answer">
          <DraftField
            key={answering}
            prompt={questions[answering] ?? ''}
            placeholder={tpl(config.texts.placeholder)}
            minWords={config.minWords}
            maxChars={config.maxChars}
            tooShort={tpl(config.texts.tooShort)}
            onDraft={(value) => {
              draft.current = value;
            }}
            onSubmit={(value) => {
              submit(answering, value);
            }}
          />
        </Zone>
      )}
    </>
  );
}
