import { useEffect, useId, useMemo, useRef } from 'react';
import { uiControls } from '@/data/uiControls';
import { AnswerPanel } from './AnswerPanel';
import { CHOICE_CHECK_WIDTH, choiceFits, choiceLayout } from './ChoicesLayout';
import { moveInList, useOptionGroup } from './ChoicesGroup';
import { MarkRight, useZoneWidth } from './text';
import './Choices.css';

export interface ChoiceItem {
  text: string;
}

export interface ChoicesProps {
  /** Вопрос: подпись группы; в столбце — ещё и плашка панели. */
  prompt: string;
  /** 2–4 варианта. */
  options: readonly ChoiceItem[];
  onChoose: (index: number) => void;
  /** До конца печати и после выбора: вариантов не выбрать, ▶ не видно. */
  disabled?: boolean;
}

/**
 * Варианты ответа. Раскладка сама: ряд кнопок в зоне 28 px, если всё влезает одной строкой,
 * иначе столбец в AnswerPanel (до 2 строк на вариант, с номером). Управление: мышь (наведение
 * двигает ▶, клик выбирает), 1–4 выбирают сразу, стрелки двигают ▶, Enter или Пробел выбирают.
 */
export function Choices({ prompt, options, onChoose, disabled = false }: ChoicesProps) {
  const zone = useZoneWidth();
  const promptId = useId();
  const texts = useMemo(() => options.map((option) => option.text), [options]);
  const resetKey = texts.join('\n');
  const layout = useMemo(() => choiceLayout(texts, zone), [texts, zone]);
  const groupRef = useRef<HTMLDivElement>(null);
  const group = useOptionGroup({
    groupRef,
    count: options.length,
    disabled,
    onChoose,
    move: moveInList,
    resetKey,
  });

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    for (const text of texts) {
      if (!choiceFits(text)) {
        console.warn(
          `Choices: option is longer than 2 lines at ${String(CHOICE_CHECK_WIDTH)}px: "${text}"`,
        );
      }
    }
  }, [texts]);

  if (layout.mode === 'row') {
    return (
      <div
        ref={groupRef}
        className="ch ch--row"
        role="group"
        aria-label={prompt}
        data-disabled={disabled ? '' : undefined}
        {...group.groupProps}
      >
        {options.map((option, i) => (
          <button key={i} type="button" className="ch__btn" {...group.optionProps(i)}>
            <span className="ch__mark">{i === group.active && !disabled && <MarkRight />}</span>
            <span className="ch__text">{option.text}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <AnswerPanel prompt={prompt} promptId={promptId}>
      <div
        ref={groupRef}
        className="ch ch--column"
        role="group"
        aria-labelledby={promptId}
        data-disabled={disabled ? '' : undefined}
        {...group.groupProps}
      >
        {options.map((_, i) => (
          <button key={i} type="button" className="ch__opt" {...group.optionProps(i)}>
            <span className="ch__mark">{i === group.active && !disabled && <MarkRight />}</span>
            <span className="ch__num">{uiControls.choices.number(i + 1)}</span>
            <span className="ch__lines">
              {(layout.lines[i] ?? []).map((line) => (
                <span key={line.start} className="ch__line">
                  {line.text}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
    </AnswerPanel>
  );
}
