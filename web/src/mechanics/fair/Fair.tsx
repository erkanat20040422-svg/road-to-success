// Механика уровня 3 (T-21): ярмарка вакансий. По порядку в диалоге:
// 1) четыре стенда кластера: плашка — вывеска, текст — кого ищут и сколько стоит очередь;
// 2) выбор стенда в пределах очков времени (после первого стенда — ещё «уйти»);
// 3) у стенда — один вопрос из трёх. Советник говорит о стенде и о вопросе.
// Очко — удачный вопрос на релевантном стенде; максимум — число релевантных стендов.
// Ярмарка кончается, когда не на что потратить очки или игрок уходит. Тексты — в config
// (data/levels/level3.ts), стенды — из data/clusters. «?» на выборе напоминает стенды.
import { useMemo, useState } from 'react';
import type { FairStand } from '@/data/clusters/types';
import { useAdvisorHint } from '@/engine/chrome';
import { ChoiceAnswer } from '@/engine/StepView';
import type { MechanicProps, Tpl } from '@/engine/types';
import type { Progress } from '@/state';
import { DialogBox } from '@/ui/DialogBox';

/** Стенд с раскрытыми подстановками — для текстов config. */
export interface StandInfo {
  name: string;
  about: string;
  cost: number;
}

export interface FairConfig {
  /** Очков времени на всю ярмарку. */
  points: number;
  /** Стенды кластера профессии игрока. */
  stands: (progress: Progress) => readonly FairStand[];
  /** Представление стенда в диалоге (плашка — вывеска). */
  introduce: (stand: StandInfo) => string;
  /** Инструкция выбора: сколько очков осталось. */
  choose: (points: number) => string;
  /** Вариант-стенд. */
  option: (stand: StandInfo) => string;
  /** Вариант «уйти с ярмарки». */
  leave: Tpl;
  /** Инструкция у стенда: что спросить. */
  ask: (stand: string) => string;
  /** «?» на выборе: все стенды. */
  reminder: (stands: readonly StandInfo[]) => string;
}

/** Ответ механики: у каких стендов был игрок и что спросил (тексты раскрыты). */
export interface FairVisit {
  stand: string;
  question: string;
}

/** Стенды, к которым ещё можно подойти. */
export function openStands(
  stands: readonly FairStand[],
  visited: readonly number[],
  points: number,
): number[] {
  return stands.flatMap((s, i) => (!visited.includes(i) && s.cost <= points ? [i] : []));
}

export function Fair({ config, tpl, Zone, advisor, progress, onDone }: MechanicProps<FairConfig>) {
  const [stands] = useState(() => config.stands(progress));
  const info = useMemo(
    () => stands.map((s) => ({ name: tpl(s.name), about: tpl(s.about), cost: s.cost })),
    [stands, tpl],
  );
  /** Сколько стендов представлено; info.length — идёт ярмарка. */
  const [shown, setShown] = useState(0);
  const [points, setPoints] = useState(config.points);
  const [visits, setVisits] = useState<readonly { stand: number; question: number }[]>([]);
  const [at, setAt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [typed, setTyped] = useState(false);

  const visited = visits.map((v) => v.stand);
  const open = openStands(stands, visited, points);
  const intro = info[shown];
  const stand = at === null ? undefined : stands[at];
  useAdvisorHint(!intro && at === null ? config.reminder(info) : undefined);

  // Варианты: стенды по порядку, после первого стенда — ещё «уйти».
  const choices: readonly (number | 'leave')[] = visits.length > 0 ? [...open, 'leave'] : open;
  const options = stand
    ? stand.questions.map((q) => ({ text: tpl(q.text) }))
    : choices.flatMap((c) => {
        if (c === 'leave') return [{ text: tpl(config.leave) }];
        const s = info[c];
        return s ? [{ text: config.option(s) }] : [];
      });

  const finish = (all: typeof visits, total: number) => {
    const answers: FairVisit[] = all.map((v) => ({
      stand: info[v.stand]?.name ?? '',
      question: tpl(stands[v.stand]?.questions[v.question]?.text ?? ''),
    }));
    onDone({ score: total, max: stands.filter((s) => s.relevant).length, answers });
  };

  const choose = (index: number) => {
    setTyped(false);
    if (at === null) {
      const choice = choices[index];
      if (choice === undefined) return;
      if (choice === 'leave') {
        finish(visits, score);
        return;
      }
      const picked = stands[choice];
      if (!picked) return;
      advisor.say(
        { text: tpl(picked.why), mood: picked.relevant ? 'approve' : 'hint' },
        { auto: true },
      );
      setPoints(points - picked.cost);
      setAt(choice);
      return;
    }
    const question = stand?.questions[index];
    if (!stand || !question) return;
    const counts = question.good && stand.relevant;
    advisor.say(
      { text: tpl(question.feedback), mood: counts ? 'approve' : 'hint' },
      { auto: true },
    );
    const all = [...visits, { stand: at, question: index }];
    const total = score + (counts ? 1 : 0);
    setVisits(all);
    setScore(total);
    setAt(null);
    if (openStands(stands, [...visited, at], points).length === 0) finish(all, total);
  };

  let dialog: { speaker?: string; text: string };
  if (intro) dialog = { speaker: intro.name, text: config.introduce(intro) };
  else if (at === null) dialog = { text: config.choose(points) };
  else dialog = { text: config.ask(info[at]?.name ?? '') };

  return (
    <>
      <Zone name="dialog">
        <DialogBox
          speaker={dialog.speaker}
          text={dialog.text}
          onTyped={
            intro
              ? undefined
              : () => {
                  setTyped(true);
                }
          }
          onAdvance={
            intro
              ? () => {
                  setShown(shown + 1);
                }
              : undefined
          }
        />
      </Zone>
      <Zone name="answer">
        {intro ? (
          <div className="zone-idle zone-idle--answer" />
        ) : (
          <ChoiceAnswer
            key={`${String(at)}-${String(visits.length)}`}
            prompt={dialog.text}
            options={options}
            typed={typed}
            onChoose={choose}
          />
        )}
      </Zone>
    </>
  );
}
