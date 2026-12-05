// Механика уровня 2 (T-20): «через кого начать?». Ответ зависит от кластера профессии, поэтому
// это механика, а не шаг choice. По порядку в диалоге:
// 1) четыре знакомых героя: плашка — кто это, текст — подсказка кластера (`ContactBridge.hints`);
// 2) вопрос и четыре варианта-подписи, верный — `bridge.via`; ошибку объясняет советник;
// 3) цепочка через верного знакомого: посредник и специалист.
// «?» на шаге выбора напоминает подсказки. Тексты — в config (data/levels/level2.ts).
import { useMemo, useState } from 'react';
import { ACQUAINTANCES, type AcquaintanceId, type ContactBridge } from '@/data/clusters/types';
import { useAdvisorHint } from '@/engine/chrome';
import { ChoiceAnswer } from '@/engine/StepView';
import type { MechanicProps, Tpl } from '@/engine/types';
import type { Progress } from '@/state';
import { DialogBox } from '@/ui/DialogBox';

/** Человек цепочки с раскрытыми подстановками. */
export interface ChainPerson {
  name: string;
  role: string;
  hint: string;
}

export interface BridgeConfig {
  /** Цепочка кластера профессии игрока. */
  bridge: (progress: Progress) => ContactBridge;
  /** Подписи знакомых: «Одногруппник», «Руководитель практики» — плашка и вариант ответа. */
  who: Readonly<Record<AcquaintanceId, Tpl>>;
  /** «?» на выборе: подписи и подсказки знакомых (уже раскрыты). */
  reminder: (people: readonly { who: string; hint: string }[]) => string;
  /** Советник при ошибке: кто выбран и через кого путь короче. */
  wrong: (who: string, via: string) => string;
  /** Реплики цепочки в диалоге по очереди: через кого, посредник, специалист. */
  chain: (via: string, middle: ChainPerson, specialist: ChainPerson) => readonly string[];
}

/** Ответ механики: кого выбрал игрок и кто был верным. Очко — если это `via`. */
export interface BridgeAnswer {
  picked: AcquaintanceId;
  via: AcquaintanceId;
}

export function Bridge({
  config,
  prompt,
  tpl,
  Zone,
  advisor,
  progress,
  onDone,
}: MechanicProps<BridgeConfig>) {
  const [bridge] = useState(() => config.bridge(progress));
  /** Сколько знакомых уже представлено; ACQUAINTANCES.length — идёт выбор. */
  const [shown, setShown] = useState(0);
  const [typed, setTyped] = useState(false);
  const [picked, setPicked] = useState<AcquaintanceId | null>(null);
  const [page, setPage] = useState(0);
  const question = prompt ?? '';

  const people = useMemo(
    () => ACQUAINTANCES.map((id) => ({ who: tpl(config.who[id]), hint: tpl(bridge.hints[id]) })),
    [config, bridge, tpl],
  );
  const options = useMemo(() => people.map((p) => ({ text: p.who })), [people]);
  const choosing = shown >= people.length && picked === null;
  useAdvisorHint(choosing ? config.reminder(people) : undefined);

  const chain = useMemo(() => {
    const person = (p: ContactBridge['middle']): ChainPerson => ({
      name: tpl(p.name),
      role: tpl(p.role),
      hint: tpl(p.hint),
    });
    return config.chain(
      tpl(config.who[bridge.via]),
      person(bridge.middle),
      person(bridge.specialist),
    );
  }, [config, bridge, tpl]);

  const choose = (index: number) => {
    const id = ACQUAINTANCES[index];
    if (id === undefined || picked !== null) return;
    // Как у шага choice: при ошибке советник объясняет, игрок идёт дальше по верной цепочке.
    if (id !== bridge.via) {
      advisor.say(
        {
          text: config.wrong(people[index]?.who ?? '', tpl(config.who[bridge.via])),
          mood: 'hint',
        },
        { auto: true },
      );
    }
    setPicked(id);
  };

  const next = () => {
    if (picked === null) return;
    if (page + 1 < chain.length) {
      setPage(page + 1);
      return;
    }
    const answer: BridgeAnswer = { picked, via: bridge.via };
    onDone({ score: picked === bridge.via ? 1 : 0, max: 1, answers: answer });
  };

  // Один DialogBox на всё время механики: между репликами его не перемонтируем.
  const person = people[shown];
  let dialog: { speaker?: string; text: string; onAdvance?: () => void };
  if (person) {
    dialog = {
      speaker: person.who,
      text: person.hint,
      onAdvance: () => {
        setShown(shown + 1);
      },
    };
  } else if (picked === null) {
    dialog = { text: question };
  } else {
    dialog = { text: chain[page] ?? '', onAdvance: next };
  }

  return (
    <>
      <Zone name="dialog">
        <DialogBox
          speaker={dialog.speaker}
          text={dialog.text}
          onTyped={
            choosing
              ? () => {
                  setTyped(true);
                }
              : undefined
          }
          onAdvance={dialog.onAdvance}
        />
      </Zone>
      <Zone name="answer">
        {choosing ? (
          <ChoiceAnswer prompt={question} options={options} typed={typed} onChoose={choose} />
        ) : (
          <div className="zone-idle zone-idle--answer" />
        )}
      </Zone>
    </>
  );
}
