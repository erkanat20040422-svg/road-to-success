// Выбор до 4 навыков в AnswerPanel: флажки с отменой, «Составить план» — справа в плашке.
import { useEffect, useId, useRef } from 'react';
import { AnswerPanel } from '@/ui/AnswerPanel';
import { measure, useZoneWidth } from '@/ui/text';
import './SkillPicker.css';

/** Поля кнопки в плашке: по 4 с каждой стороны. */
const DONE_CHROME = 8;
/** С этой ширины зоны навыки — в два столбца (при 224 длинные навыки рвались бы на 3 строки). */
const TWO_COLUMNS_FROM = 300;

export interface SkillPickerProps {
  /** Вопрос со счётчиком — в плашке панели и подпись группы. */
  prompt: string;
  options: readonly string[];
  selected: readonly string[];
  /** Сообщение под флажками (пусто — нет сообщения). */
  error?: string;
  doneLabel: string;
  onToggle: (skill: string) => void;
  onDone: () => void;
}

export function SkillPicker({
  prompt,
  options,
  selected,
  error,
  doneLabel,
  onToggle,
  onDone,
}: SkillPickerProps) {
  const promptId = useId();
  const errorId = useId();
  const zone = useZoneWidth();
  const groupRef = useRef<HTMLDivElement>(null);

  // Фокус на первый навык, если он ни у кого: панель открылась вместо поля цели.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      groupRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  const done = (
    <button type="button" className="sp__done" onClick={onDone}>
      {doneLabel}
    </button>
  );

  return (
    <AnswerPanel
      prompt={prompt}
      promptId={promptId}
      aside={done}
      asideWidth={measure(doneLabel) + DONE_CHROME}
      className="sp"
    >
      <div
        ref={groupRef}
        className="sp__grid"
        role="group"
        aria-labelledby={promptId}
        aria-describedby={error ? errorId : undefined}
        data-cols={zone >= TWO_COLUMNS_FROM ? 2 : 1}
      >
        {options.map((skill) => {
          const on = selected.includes(skill);
          return (
            <button
              key={skill}
              type="button"
              className="sp__skill"
              aria-pressed={on}
              onClick={() => {
                onToggle(skill);
              }}
            >
              <span className="sp__box" aria-hidden="true" />
              <span className="sp__text">{skill}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p className="sp__error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </AnswerPanel>
  );
}
