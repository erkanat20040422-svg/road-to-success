// LevelRunner — проходит LevelDef: заставка → вступление советника → части и шаги → звёзды → итог.
// Рисует себя через <Zone fallback>, поэтому механика своей <Zone> перекрывает сцену и диалог.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import professions from '../../../shared/professions.json';
import { LEVEL_TOTAL, levelTexts } from '@/data/stages';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { starsFor } from '@/logic/stars';
import { tpl as expand, tplVars, type TplVars } from '@/logic/tpl';
import { useProgress, type EarnedStars, type Stars } from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { LevelIntro } from '@/ui/LevelIntro';
import { LevelResult } from '@/ui/LevelResult';
import { Scene } from '@/ui/Scene';
import { useAdvisor } from './advisor';
import { useTopBar } from './chrome';
import { firstPosition, nextPosition, stepAt, withHero, type StepPosition } from './level';
import { ChoiceAnswer, StepView, type StepEnv, type StepOutcome } from './StepView';
import type { LevelDef, Tpl } from './types';
import { Zone } from './Zones';

export interface LevelRunnerProps {
  def: LevelDef;
  /** «Дальше» на экране итога. */
  onDone: () => void;
  /** Значение {company}: контент кластера профессии (T-23). */
  company?: string;
  /** Подстановки целиком (демо, тесты); по умолчанию — из профессии игрока и company. */
  vars?: TplVars;
}

/** Попытка прохождения: где игрок, очки, ответы. */
interface Attempt {
  /** Номер попытки: ключ шагов, чтобы переигрывание начиналось с чистого листа. */
  n: number;
  phase: 'intro' | 'play' | 'result';
  at: StepPosition;
  score: number;
  max: number;
  hrScores: readonly number[];
  answers: Readonly<Record<string, unknown>>;
  result?: { stars: EarnedStars; best: Stars };
}

function newAttempt(n: number): Attempt {
  return {
    n,
    phase: 'intro',
    at: { part: 0, step: 0 },
    score: 0,
    max: 0,
    hrScores: [],
    answers: {},
  };
}

/** Очки шага: не меньше 0 и не больше max (механика может ошибиться). */
function addOutcome(attempt: Attempt, outcome: StepOutcome, stepId: string | undefined): Attempt {
  const max = Math.max(0, outcome.max ?? 0);
  const score = Math.min(max, Math.max(0, outcome.score ?? 0));
  const answers =
    stepId !== undefined && outcome.answer !== undefined
      ? { ...attempt.answers, [stepId]: outcome.answer }
      : attempt.answers;
  return {
    ...attempt,
    score: attempt.score + (Number.isFinite(score) ? score : 0),
    max: attempt.max + (Number.isFinite(max) ? max : 0),
    hrScores: outcome.hrScores ? [...attempt.hrScores, ...outcome.hrScores] : attempt.hrScores,
    answers,
  };
}

function professionName(id: string | undefined): string | undefined {
  return professions.find((p) => p.id === id)?.name;
}

export function LevelRunner({ def, onDone, company, vars }: LevelRunnerProps) {
  const { progress, dispatch } = useProgress();
  const advisor = useAdvisor();
  const [attempt, setAttemptState] = useState<Attempt>(() => newAttempt(1));
  // Последние попытка и прогресс — для ответов, которые приходят позже (ИИ, механика).
  const latest = useRef({ attempt, progress });
  useLayoutEffect(() => {
    latest.current = { attempt, progress };
  });
  const setAttempt = (next: Attempt) => {
    latest.current = { ...latest.current, attempt: next };
    setAttemptState(next);
  };

  const tplValues = useMemo<TplVars>(() => {
    if (vars) return vars;
    const name = professionName(progress.professionId);
    return name === undefined ? { company } : tplVars(name, company);
  }, [vars, progress.professionId, company]);
  const tpl = useCallback((text: Tpl) => expand(text, tplValues), [tplValues]);

  // Каждая попытка начинается со startLevel: этап — этот уровень, запись уровня заведена.
  useEffect(() => {
    dispatch({ type: 'startLevel', level: def.id });
  }, [dispatch, def.id, attempt.n]);

  const level = levelTexts[def.id];
  const liveStars =
    attempt.result?.stars ??
    (attempt.max > 0 || attempt.hrScores.length > 0 ? starsFor(def.stars, attempt) : 0);
  useTopBar({
    title: level.title,
    level: { current: level.n, total: LEVEL_TOTAL },
    stars: liveStars,
  });

  const begin = () => {
    if (def.intro.length > 0) {
      advisor.say(
        def.intro.map((line) => ({ text: tpl(line.text), mood: line.mood })),
        { auto: true },
      );
    }
    const a = latest.current.attempt;
    if (a.phase !== 'intro') return;
    const first = firstPosition(def);
    setAttempt(first ? { ...a, phase: 'play', at: first } : finish(a));
  };

  /** Уровень пройден: звёзды, completeLevel (best — до него), итог. */
  const finish = (a: Attempt): Attempt => {
    const stars = starsFor(def.stars, a);
    const best = latest.current.progress.levels[def.id]?.stars ?? 0;
    dispatch({
      type: 'completeLevel',
      level: def.id,
      stars,
      score: a.score,
      max: a.max,
      answers: { ...a.answers },
    });
    return { ...a, phase: 'result', result: { stars, best } };
  };

  /** Шаг на позиции `at` закончен. Повторный вызов того же шага игнорируется. */
  const next = (from: StepPosition, outcome: StepOutcome = {}) => {
    const a = latest.current.attempt;
    const step = stepAt(def, from);
    if (a.phase !== 'play' || a.at.part !== from.part || a.at.step !== from.step || !step) {
      return;
    }
    const scored = addOutcome(a, outcome, step.id);
    const to = nextPosition(def, from);
    setAttempt(to ? { ...scored, at: to } : finish(scored));
  };

  const replay = () => {
    advisor.close();
    setAttempt(newAttempt(latest.current.attempt.n + 1));
  };

  const env: StepEnv = {
    def,
    tpl,
    advisor,
    progress,
    answers: attempt.answers,
  };

  const part = def.parts[attempt.at.part] ?? def.parts[0];
  const scene = part ? withHero(part.scene, progress.hero.look) : undefined;
  const sceneZone = scene && (
    <Zone name="scene" fallback>
      <Scene bg={scene.bg} actors={scene.actors} />
    </Zone>
  );

  if (attempt.phase === 'intro') {
    return (
      <>
        {sceneZone}
        <Zone name="overlay" fallback>
          <LevelIntro level={def.id} onDone={begin} />
        </Zone>
      </>
    );
  }

  if (attempt.phase === 'result' && attempt.result) {
    return (
      <ResultView
        def={def}
        stars={attempt.result.stars}
        best={attempt.result.best}
        tpl={tpl}
        onNext={onDone}
        onReplay={replay}
      />
    );
  }

  const step = stepAt(def, attempt.at);
  if (!step) return sceneZone;
  const at = attempt.at;
  return (
    <>
      {sceneZone}
      <StepView
        key={`${String(attempt.n)}:${String(at.part)}:${String(at.step)}`}
        step={step}
        env={env}
        onNext={(outcome) => {
          next(at, outcome);
        }}
      />
    </>
  );
}

interface ResultViewProps {
  def: LevelDef;
  stars: EarnedStars;
  best: Stars;
  tpl: (text: Tpl) => string;
  onNext: () => void;
  onReplay: () => void;
}

/** Итог по решению T-09: карточка в сцене, фраза советника в диалоге, «Дальше» / «Ещё раз». */
function ResultView({ def, stars, best, tpl, onNext, onReplay }: ResultViewProps) {
  const [typed, setTyped] = useState(false);
  const options = useMemo(() => [{ text: uiGame.result.next }, { text: uiGame.result.replay }], []);
  return (
    <>
      <Zone name="scene" fallback>
        <LevelResult level={def.id} stars={stars} best={best} />
      </Zone>
      <Zone name="dialog" fallback>
        <DialogBox
          speaker={uiScreens.advisor.name}
          text={tpl(def.result.advisor[stars])}
          onTyped={() => {
            setTyped(true);
          }}
        />
      </Zone>
      <Zone name="answer" fallback>
        <ChoiceAnswer
          prompt={uiGame.result.prompt}
          options={options}
          typed={typed}
          onChoose={(index) => {
            if (index === 0) onNext();
            else onReplay();
          }}
        />
      </Zone>
    </>
  );
}
