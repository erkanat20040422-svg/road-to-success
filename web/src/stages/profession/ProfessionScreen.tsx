// Этап «Выбор профессии» (T-15): доска (3 подходящие по matches() или все по три) → карточка →
// «Выбрать» (pickProfession) → «почему эта профессия» (setWhyText) → why_feedback в окне советника
// (setWhyFeedback) → «Дальше». «?» на шаге «почему» — hint со step: 'why'.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import professions from '../../../../shared/professions.json';
import { AI_LIMITS, hintRequest, useAiPort, whyFeedbackRequest, type Profession } from '@/ai';
import { heroAsset } from '@/assets/registry';
import { professionScreen as t } from '@/data/screens/profession';
import { useAdvisor } from '@/engine/advisor';
import { useAdvisorHint } from '@/engine/chrome';
import { ChoiceAnswer } from '@/engine/StepView';
import { useAiAnswer } from '@/engine/useAiAnswer';
import { Zone } from '@/engine/Zones';
import { code, HOLLAND_TYPES, matches, type HollandMatch } from '@/logic/holland';
import { useProgress, type RiasecKey } from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { Scene } from '@/ui/Scene';
import { TextInput } from '@/ui/TextInput';
import type { StageProps } from '../registry';

/** Подходящих профессий на доске и профессий на странице «Показать все». */
const PER_PAGE = 3;
const PAGES = Math.ceil(professions.length / PER_PAGE);

type Phase =
  { kind: 'board' } | { kind: 'card'; id: string } | { kind: 'why' } | { kind: 'feedback' };

interface Board {
  all: boolean;
  page: number;
}

type Match = HollandMatch<Profession>;

function cardText(match: Match): string {
  const { profession: p, percent } = match;
  const [k1, k2] = p.code as RiasecKey[];
  const head =
    k1 && k2 ? t.card.head(HOLLAND_TYPES[k1].name, HOLLAND_TYPES[k2].name, percent) : undefined;
  const rows = [
    t.card.row(t.card.duty, p.duty),
    t.card.row(t.card.skills, p.skills.join(', ')),
    t.card.row(t.card.edu, p.edu),
    t.card.row(t.card.where, p.where),
    t.card.row(t.card.grow, p.grow),
    t.card.row(t.card.salary, t.card.salaryText),
  ];
  return (head ? [head, ...rows] : rows).join('\n');
}

export function ProfessionScreen({ onDone }: StageProps) {
  const { progress, dispatch } = useProgress();
  const { answers } = progress.holland;
  const ranked = useMemo(() => matches(answers, professions), [answers]);
  // Игрок выбрал профессию, но не дописал «почему» (закрыл вкладку) — сразу к вопросу.
  const [phase, setPhase] = useState<Phase>(() =>
    progress.professionId !== undefined && progress.why?.feedback === undefined
      ? { kind: 'why' }
      : { kind: 'board' },
  );
  const [board, setBoard] = useState<Board>({ all: false, page: 0 });
  const [typedText, setTypedText] = useState<string | null>(null);
  const picked = ranked.find((m) => m.profession.id === progress.professionId);

  const scene = (
    <Zone name="scene">
      <Scene
        bg="bg-board"
        actors={[{ who: 'hero', sprite: heroAsset(progress.hero.look), x: 0.18 }]}
      />
    </Zone>
  );

  if ((phase.kind === 'why' || phase.kind === 'feedback') && picked) {
    if (phase.kind === 'why') {
      return (
        <>
          {scene}
          <WhyStep
            key={picked.profession.id}
            profession={picked.profession}
            answers={answers}
            onAnswered={() => {
              setPhase({ kind: 'feedback' });
            }}
          />
        </>
      );
    }
    return (
      <Screen
        scene={scene}
        text={t.feedback.prompt}
        prompt={t.feedback.prompt}
        options={[t.feedback.next, t.feedback.rewrite, t.feedback.other]}
        typed={typedText === t.feedback.prompt}
        onTyped={setTypedText}
        onChoose={(index) => {
          // setWhyFeedback уже в прогрессе: этап пройден.
          if (index === 0) onDone();
          else setPhase(index === 1 ? { kind: 'why' } : { kind: 'board' });
        }}
      />
    );
  }

  if (phase.kind === 'card') {
    const match = ranked.find((m) => m.profession.id === phase.id);
    if (match) {
      const text = cardText(match);
      return (
        <Screen
          scene={scene}
          speaker={match.profession.name}
          text={text}
          prompt={match.profession.name}
          options={[t.card.pick, t.card.back]}
          typed={typedText === text}
          onTyped={setTypedText}
          onChoose={(index) => {
            if (index === 0) {
              dispatch({ type: 'pickProfession', professionId: match.profession.id });
              setPhase({ kind: 'why' });
            } else {
              setPhase({ kind: 'board' });
            }
          }}
        />
      );
    }
  }

  // Доска: три подходящие или все по три на странице (S.all прототипа).
  const list = board.all
    ? ranked.slice(board.page * PER_PAGE, (board.page + 1) * PER_PAGE)
    : ranked.slice(0, PER_PAGE);
  const last = board.page >= PAGES - 1;
  const nav = !board.all
    ? t.board.showAll(ranked.length)
    : last
      ? t.board.onlyMatches
      : t.board.more;
  const [k1, k2] = code(answers);
  const text = board.all ? t.board.all(board.page + 1, PAGES) : t.board.matches(k1 + k2);
  return (
    <Screen
      scene={scene}
      text={text}
      prompt={board.all ? t.board.allPrompt(board.page + 1, PAGES) : t.board.prompt(k1 + k2)}
      options={[
        ...list.map((m) =>
          t.board.option(m.profession.name, m.percent, m.profession.id === progress.professionId),
        ),
        nav,
      ]}
      typed={typedText === text}
      onTyped={setTypedText}
      onChoose={(index) => {
        const match = list[index];
        if (match) {
          setPhase({ kind: 'card', id: match.profession.id });
          return;
        }
        if (!board.all) setBoard({ all: true, page: 0 });
        else setBoard(last ? { all: false, page: 0 } : { all: true, page: board.page + 1 });
      }}
    />
  );
}

interface ScreenProps {
  scene: ReactNode;
  speaker?: string;
  text: string;
  prompt: string;
  options: readonly string[];
  typed: boolean;
  onTyped: (text: string) => void;
  onChoose: (index: number) => void;
}

/** Сцена, реплика и варианты: варианты доступны, когда реплика допечатана. */
function Screen({ scene, speaker, text, prompt, options, typed, onTyped, onChoose }: ScreenProps) {
  const items = useMemo(() => options.map((option) => ({ text: option })), [options]);
  return (
    <>
      {scene}
      <Zone name="dialog">
        <DialogBox
          speaker={speaker}
          text={text}
          onTyped={() => {
            onTyped(text);
          }}
        />
      </Zone>
      <Zone name="answer">
        <ChoiceAnswer prompt={prompt} options={items} typed={typed} onChoose={onChoose} />
      </Zone>
    </>
  );
}

interface WhyStepProps {
  profession: Profession;
  answers: readonly RiasecKey[];
  /** Отзыв советника пришёл и записан в прогресс. */
  onAnswered: () => void;
}

/** «Почему эта профессия»: строка ввода → why_feedback в окне советника. */
function WhyStep({ profession, answers, onAnswered }: WhyStepProps) {
  const { dispatch } = useProgress();
  const advisor = useAdvisor();
  const { state, ask } = useAiAnswer(advisor);
  const waiting = state.status === 'waiting';
  const prompt = t.why.prompt(profession.name);
  const fieldRef = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const hint = useWhyHint(profession.id);
  useAdvisorHint(hint);

  // Фокус в поле, если он ни у кого (после «Выбрать» кнопка исчезла вместе с фокусом).
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      fieldRef.current?.querySelector<HTMLElement>('textarea')?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  // Ушли, не дождавшись отзыва (пауза → «Карта»): советник больше не «думает».
  const { close } = advisor;
  useEffect(() => {
    const flag = pending;
    return () => {
      if (flag.current) close();
    };
  }, [close]);

  const submit = (text: string) => {
    dispatch({ type: 'setWhyText', text });
    pending.current = true;
    ask(
      whyFeedbackRequest({ professionId: profession.id, why: text, hollandAnswers: answers }),
      (feedback) => {
        pending.current = false;
        dispatch({ type: 'setWhyFeedback', feedback });
        onAnswered();
      },
    );
  };

  return (
    <>
      <Zone name="dialog">
        <DialogBox text={waiting ? t.why.wait : prompt} />
      </Zone>
      <Zone name="answer">
        <div ref={fieldRef}>
          <TextInput
            prompt={prompt}
            placeholder={t.why.placeholder}
            minWords={t.why.minWords}
            maxChars={AI_LIMITS.playerText}
            tooShort={t.why.tooShort}
            busy={waiting}
            onSubmit={submit}
          />
        </div>
      </Zone>
    </>
  );
}

/**
 * Текст «?» на шаге «почему»: наводящий вопрос ИИ (hint, step: 'why'), пока его нет или при
 * сбое — своя заготовка. Движок показывает по «?» готовый текст, поэтому просим заранее,
 * при входе на шаг (вопрос в тикете T-13).
 */
function useWhyHint(professionId: string): string {
  const port = useAiPort();
  const [hint, setHint] = useState<string>(t.why.hintFallback);
  useEffect(() => {
    const abort = new AbortController();
    port
      .text({
        ...hintRequest({ step: 'why', professionId, fallback: () => t.why.hintFallback }),
        signal: abort.signal,
      })
      .then(
        ({ value }) => {
          setHint(value);
        },
        () => {
          // Отменён: шаг закрыт, подсказка не нужна.
        },
      );
    return () => {
      abort.abort();
    };
  }, [port, professionId]);
  return hint;
}
