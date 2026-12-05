import { useState } from 'react';
import { ChoiceAnswer } from '@/engine/StepView';
import type { MechanicProps, Tpl } from '@/engine/types';
import { DialogBox } from '@/ui/DialogBox';
import './level.css';

// Простая механика для демо-уровня (T-12): «выбери N из списка». Показывает, как механика
// получает настройки, tpl, Zone, советника и onDone, и как занимает зоны сцены, диалога и ответа.
// Настоящие механики уровней — T-18…T-22. Dev-страница: подписи здесь, а не в src/data.

export interface PickOption {
  text: Tpl;
  good: boolean;
  /** Почему вариант неудачный — объяснит советник. */
  feedback: Tpl;
}

export interface PickConfig {
  n: number;
  options: readonly PickOption[];
  /** Заголовок доски на сцене. */
  board: Tpl;
  /** «Выбрано 1 из 2». */
  counter: (picked: number, n: number) => string;
}

export function PickN({ config, prompt, tpl, Zone, advisor, onDone }: MechanicProps<PickConfig>) {
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [typed, setTyped] = useState(false);
  const left = config.options.map((option, index) => ({ option, index }));
  const open = left.filter(({ index }) => !picked.includes(index));
  const question = `${prompt ?? ''} ${config.counter(picked.length, config.n)}`;

  const choose = (k: number) => {
    const entry = open[k];
    if (!entry) return;
    if (!entry.option.good) {
      advisor.say({ text: tpl(entry.option.feedback), mood: 'hint' }, { auto: true });
    }
    const next = [...picked, entry.index];
    if (next.length >= config.n) {
      onDone({
        score: next.filter((i) => config.options[i]?.good === true).length,
        max: config.n,
        answers: next,
      });
      return;
    }
    setPicked(next);
    setTyped(false);
  };

  return (
    <>
      <Zone name="scene">
        <div className="pick-board">
          <p className="pick-board__title">{tpl(config.board)}</p>
          <ol className="pick-board__list">
            {picked.map((i) => (
              <li key={i}>{tpl(config.options[i]?.text ?? '')}</li>
            ))}
          </ol>
        </div>
      </Zone>
      <Zone name="dialog">
        <DialogBox
          text={question}
          onTyped={() => {
            setTyped(true);
          }}
        />
      </Zone>
      <Zone name="answer">
        <ChoiceAnswer
          key={picked.length}
          prompt={question}
          options={open.map(({ option }) => ({ text: tpl(option.text) }))}
          typed={typed}
          onChoose={choose}
        />
      </Zone>
    </>
  );
}
