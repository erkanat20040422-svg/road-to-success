// Механика «выбери N из списка» (T-19): портфолио уровня 5 (3 из 6), вопросы уровня 2 (T-20).
// Тексты — только из настроек: инструкция шага, счётчик, «Готово», реплика советника о варианте.
//
//   mechanicStep({ id: 'portfolio', prompt: '…', component: PickN,
//     config: { n: 3, options, counter, done: 'Готово', feedback: (work, why) => `«${work}». ${why}` } })
//
// Варианты — столбцом в AnswerPanel, как у Choices (те же отступы, проверка длины — choiceFits).
// Клик, цифра, Enter или Пробел выбирают вариант и снимают выбор. «Готово» в плашке панели
// доступно, когда выбрано ровно n. Потом советник говорит о каждой выбранной работе, механика
// отдаёт { score: удачных, max: n, answers: тексты выбранных по порядку выбора }.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAdvisorWindow } from '@/engine/chrome';
import type { MechanicProps, Tpl } from '@/engine/types';
import { uiControls } from '@/data/uiControls';
import { AnswerPanel } from '@/ui/AnswerPanel';
import { moveInList, useOptionGroup } from '@/ui/ChoicesGroup';
import { choiceLines } from '@/ui/ChoicesLayout';
import { DialogBox } from '@/ui/DialogBox';
import { MarkRight, measure, useZoneWidth } from '@/ui/text';
import { pickScore, resolveOptions, togglePick, type PickOptions } from './pick';
import './PickN.css';

export interface PickNConfig {
  /** Сколько выбрать. Не больше числа вариантов. */
  n: number;
  /** Варианты (`PickOption` из data/clusters/types.ts) или функция прогресса. */
  options: PickOptions;
  /** Счётчик после инструкции в плашке панели: «Выбрано: 1 из 3». */
  counter: (picked: number, n: number) => string;
  /** Подпись кнопки подтверждения. */
  done: Tpl;
  /** Реплика советника о выбранном варианте: текст варианта и его фидбек (уже раскрыты). */
  feedback: (option: string, feedback: string) => string;
}

/** «Готово» в плашке: отступы 4 + 4 вокруг подписи (как «Назад» у QuizGrid). */
export const PICK_DONE_CHROME = 8;

export function PickN({
  config,
  prompt,
  tpl,
  Zone,
  advisor,
  progress,
  onDone,
}: MechanicProps<PickNConfig>) {
  // Советник окном: зоны остаются 320, варианты не сжимаются до 224.
  useAdvisorWindow();
  const [options] = useState(() => resolveOptions(config.options, progress));
  const texts = useMemo(() => options.map((option) => tpl(option.text)), [options, tpl]);
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [sent, setSent] = useState(false);
  const ready = picked.length === config.n;
  const instruction = prompt ?? '';
  const plate = [instruction, config.counter(picked.length, config.n)].filter(Boolean).join(' ');

  const toggle = (index: number) => {
    if (sent) return;
    setPicked((current) => togglePick(current, index, config.n));
  };

  const confirm = () => {
    if (!ready || sent) return;
    setSent(true);
    advisor.say(
      picked.map((i) => {
        const option = options[i];
        return {
          text: config.feedback(texts[i] ?? '', tpl(option?.feedback ?? '')),
          mood: option?.good === true ? 'approve' : 'hint',
        };
      }),
      { auto: true },
    );
    onDone({
      score: pickScore(picked, options),
      max: config.n,
      answers: picked.map((i) => texts[i] ?? ''),
    });
  };

  return (
    <>
      <Zone name="dialog">
        <DialogBox text={instruction} typing={false} />
      </Zone>
      <Zone name="answer">
        <PickPanel
          prompt={plate}
          texts={texts}
          picked={picked}
          done={tpl(config.done)}
          ready={ready}
          disabled={sent}
          onToggle={toggle}
          onConfirm={confirm}
        />
      </Zone>
    </>
  );
}

interface PickPanelProps {
  prompt: string;
  texts: readonly string[];
  picked: readonly number[];
  done: string;
  ready: boolean;
  disabled: boolean;
  onToggle: (index: number) => void;
  onConfirm: () => void;
}

/** Столбец вариантов-переключателей в AnswerPanel; «Готово» — в плашке. Рисуется внутри зоны. */
function PickPanel({
  prompt,
  texts,
  picked,
  done,
  ready,
  disabled,
  onToggle,
  onConfirm,
}: PickPanelProps) {
  const zone = useZoneWidth();
  const promptId = useId();
  const lines = useMemo(() => texts.map((text) => choiceLines(text, zone)), [texts, zone]);
  const groupRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const group = useOptionGroup({
    groupRef,
    count: texts.length,
    disabled,
    onChoose: onToggle,
    move: moveInList,
    resetKey: texts.join('\n'),
  });

  // Выбрано n, фокус в списке или ни на чём (цифры — общие хоткеи) — фокус на «Готово»: Enter
  // подтверждает, а не снимает выбор под ▶. Tab вернёт к списку.
  useEffect(() => {
    if (!ready) return;
    const focused = document.activeElement;
    const nowhere = focused === null || focused === document.body;
    if (nowhere || groupRef.current?.contains(focused)) doneRef.current?.focus();
  }, [ready]);

  const doneButton = (
    <button
      ref={doneRef}
      type="button"
      className="pk__done"
      aria-disabled={ready && !disabled ? undefined : true}
      onClick={onConfirm}
    >
      {done}
    </button>
  );

  return (
    <AnswerPanel
      prompt={prompt}
      promptId={promptId}
      aside={doneButton}
      asideWidth={measure(done) + PICK_DONE_CHROME}
    >
      <div
        ref={groupRef}
        className="pk"
        role="group"
        aria-labelledby={promptId}
        data-disabled={disabled ? '' : undefined}
        {...group.groupProps}
      >
        {texts.map((_, i) => {
          const on = picked.includes(i);
          return (
            <button
              key={i}
              type="button"
              className="pk__opt"
              aria-pressed={on}
              data-picked={on ? '' : undefined}
              {...group.optionProps(i)}
            >
              <span className="pk__mark">{i === group.active && !disabled && <MarkRight />}</span>
              <span className="pk__num">{uiControls.choices.number(i + 1)}</span>
              <span className="pk__lines">
                {(lines[i] ?? []).map((line) => (
                  <span key={line.start} className="pk__line">
                    {line.text}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </AnswerPanel>
  );
}
