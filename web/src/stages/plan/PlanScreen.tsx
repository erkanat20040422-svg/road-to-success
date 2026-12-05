// Этап «План карьеры» (T-24): цель на 5 лет → до 4 навыков → career_plan («думает», сбой —
// fallbackPlan) → план по страницам в диалоге → «Дальше» на карту.
import { useEffect, useMemo, useRef, useState } from 'react';
import { careerPlanRequest, findProfession, hintRequest, useAiPort } from '@/ai';
import { heroAsset } from '@/assets/registry';
import { HINTS } from '@/data/hints';
import { planTexts } from '@/data/screens/plan';
import { uiScreens } from '@/data/uiScreens';
import { useAdvisor } from '@/engine/advisor';
import { useAdvisorHint } from '@/engine/chrome';
import { ChoiceAnswer } from '@/engine/StepView';
import { useAiAnswer } from '@/engine/useAiAnswer';
import { Zone } from '@/engine/Zones';
import { clusterVars } from '@/logic/cluster';
import { MAX_PLAN_SKILLS, useProgress, type CareerPlan } from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { Scene } from '@/ui/Scene';
import { TextInput } from '@/ui/TextInput';
import type { StageProps } from '../registry';
import { planPages, skillOptions, toggleSkill } from './plan';
import { SkillPicker } from './SkillPicker';
import './PlanScreen.css';

/** Предел длины цели — как у любого текста игрока для ИИ (AI_LIMITS.playerText). */
const GOAL_MAX_CHARS = 1500;

/** Где стоит герой на дороге: внизу у старта, по ходу плана — выше к вершине. */
const HERO_START_X = 0.12;
const HERO_END_X = 0.82;

type Phase =
  | { kind: 'goal' }
  | { kind: 'skills' }
  | { kind: 'wait' }
  | { kind: 'show'; plan: CareerPlan; page: number };

export function PlanScreen(props: StageProps) {
  const { progress } = useProgress();
  // Без профессии на этап не войти (canEnterStage); плана без неё не составить.
  if (progress.professionId === undefined) return null;
  return <PlanFlow {...props} professionId={progress.professionId} />;
}

function PlanFlow({ onDone, professionId }: StageProps & { professionId: string }) {
  const { progress, dispatch } = useProgress();
  const advisor = useAdvisor();
  const port = useAiPort();
  const hint = useAiAnswer(advisor);
  const [phase, setPhase] = useState<Phase>({ kind: 'goal' });
  const [goal, setGoal] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [typed, setTyped] = useState(false);
  const request = useRef<AbortController | null>(null);
  const fieldRef = useRef<HTMLDivElement>(null);

  const profession = findProfession(professionId);
  const options = useMemo(() => skillOptions(profession.skills), [profession]);
  const pages = useMemo(() => (phase.kind === 'show' ? planPages(phase.plan) : []), [phase]);
  const afterOptions = useMemo(
    () => [{ text: planTexts.after.next }, { text: planTexts.after.again }],
    [],
  );
  useAdvisorHint(HINTS.plan);

  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );

  // Поле цели в фокусе, если фокус ни у кого: как у шага ввода в уровне.
  useEffect(() => {
    if (phase.kind !== 'goal') return;
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      fieldRef.current?.querySelector<HTMLElement>('textarea')?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [phase.kind]);

  const askHint = () => {
    hint.ask(
      {
        ...hintRequest({
          step: 'goal',
          professionId,
          fallback: () => planTexts.goal.hintFallback,
        }),
        mood: 'hint',
      },
      () => undefined,
    );
  };

  const makePlan = () => {
    if (skills.length === 0) {
      setError(planTexts.skills.empty);
      return;
    }
    dispatch({ type: 'setPlanDraft', goal, skills });
    setPhase({ kind: 'wait' });
    advisor.think();
    request.current?.abort();
    const abort = new AbortController();
    request.current = abort;
    port
      .json({
        ...careerPlanRequest({
          professionId,
          goal,
          skills,
          hollandAnswers: progress.holland.answers,
        }),
        signal: abort.signal,
      })
      .then(
        ({ value }) => {
          if (abort.signal.aborted) return;
          dispatch({ type: 'setPlanResult', result: value });
          advisor.close();
          setTyped(false);
          setPhase({ kind: 'show', plan: value, page: 0 });
        },
        () => {
          // Отменён: экран ушёл, план уже никому не нужен.
        },
      );
  };

  const again = () => {
    setGoal('');
    setSkills([]);
    setError(undefined);
    setPhase({ kind: 'goal' });
  };

  const page = phase.kind === 'show' ? pages[phase.page] : undefined;
  const last = phase.kind === 'show' && phase.page >= pages.length - 1;
  const heroX =
    phase.kind === 'show' && pages.length > 1
      ? HERO_START_X + ((HERO_END_X - HERO_START_X) * phase.page) / (pages.length - 1)
      : HERO_START_X;

  return (
    <>
      <Zone name="scene">
        <div className="plan-scene">
          <Scene
            bg="bg-mountain-road"
            actors={[{ who: 'hero', sprite: heroAsset(progress.hero.look), x: heroX }]}
          />
          {page && <p className="plan-scene__plate frame--plate">{page.label}</p>}
          {phase.kind === 'goal' && (
            <button
              type="button"
              className="pixel-btn plan-scene__hint"
              aria-disabled={hint.state.status === 'waiting' || undefined}
              onClick={() => {
                if (hint.state.status !== 'waiting') askHint();
              }}
            >
              {planTexts.goal.hint}
            </button>
          )}
        </div>
      </Zone>

      {phase.kind === 'goal' && (
        <>
          <Zone name="dialog">
            <DialogBox text={planTexts.goal.prompt} />
          </Zone>
          <Zone name="answer">
            <div ref={fieldRef} className="plan-field">
              <TextInput
                key="goal"
                prompt={planTexts.goal.prompt}
                placeholder={planTexts.goal.placeholder(clusterVars(professionId).professionLower)}
                minWords={planTexts.goal.minWords}
                maxChars={GOAL_MAX_CHARS}
                tooShort={planTexts.goal.tooShort}
                onSubmit={(text) => {
                  setGoal(text);
                  setError(undefined);
                  setPhase({ kind: 'skills' });
                }}
              />
            </div>
          </Zone>
        </>
      )}

      {phase.kind === 'skills' && (
        <>
          <Zone name="dialog">
            <DialogBox
              text={planTexts.skills.prompt(skills.length, MAX_PLAN_SKILLS)}
              typing={false}
            />
          </Zone>
          <Zone name="answer">
            <SkillPicker
              prompt={planTexts.skills.prompt(skills.length, MAX_PLAN_SKILLS)}
              options={options}
              selected={skills}
              error={error}
              doneLabel={planTexts.skills.done}
              onToggle={(skill) => {
                const next = toggleSkill(skills, skill);
                setSkills(next.selected);
                setError(next.tooMany ? planTexts.skills.tooMany : undefined);
              }}
              onDone={makePlan}
            />
          </Zone>
        </>
      )}

      {phase.kind === 'wait' && (
        <Zone name="dialog">
          <DialogBox text={planTexts.wait} />
        </Zone>
      )}

      {phase.kind === 'show' && page && (
        <>
          <Zone name="dialog">
            <DialogBox
              key={phase.page}
              speaker={uiScreens.advisor.name}
              text={page.text}
              onTyped={
                last
                  ? () => {
                      setTyped(true);
                    }
                  : undefined
              }
              onAdvance={
                last
                  ? undefined
                  : () => {
                      setPhase({ ...phase, page: phase.page + 1 });
                    }
              }
            />
          </Zone>
          {last && (
            <Zone name="answer">
              <ChoiceAnswer
                prompt={planTexts.after.prompt}
                options={afterOptions}
                typed={typed}
                onChoose={(index) => {
                  if (index === 0) onDone();
                  else again();
                }}
              />
            </Zone>
          )}
        </>
      )}
    </>
  );
}
