import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { uiScreens } from '@/data/uiScreens';
import './PauseMenu.css';

export interface PauseMenuProps {
  /** Звук включён: подпись «Звук: вкл/выкл» и aria-pressed. Пункт есть, только если переданы
   *  sound и onToggleSound (в игре звука нет — не передаются). */
  sound?: boolean;
  /** «Продолжить» и Esc. */
  onResume: () => void;
  onToggleSound?: () => void;
  /** «Карта». */
  onMap: () => void;
  /** «Да, начать заново» на шаге подтверждения: стереть прогресс. */
  onRestart: () => void;
}

type Step = 'menu' | 'confirm';

/**
 * Меню паузы — окно в слоте overlay у GameShell. Сам держит фокус: Tab и стрелки по кругу
 * по пунктам, Esc — «Продолжить» (на шаге подтверждения — «Отмена»).
 */
export function PauseMenu({ sound, onResume, onToggleSound, onMap, onRestart }: PauseMenuProps) {
  const [step, setStep] = useState<Step>('menu');
  const titleId = useId();
  const questionId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  /** Куда поставить фокус после смены шага. */
  const focusNext = useRef<'resume' | 'restart' | 'cancel'>('resume');

  useEffect(() => {
    const target = { resume: resumeRef, restart: restartRef, cancel: cancelRef }[focusNext.current];
    target.current?.focus();
  }, [step]);

  const goTo = (next: Step, focus: typeof focusNext.current) => {
    focusNext.current = focus;
    setStep(next);
  };

  const cancel = () => {
    goTo('menu', 'restart');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (step === 'confirm') cancel();
      else onResume();
      return;
    }
    const delta =
      event.key === 'ArrowDown' ||
      event.key === 'ArrowRight' ||
      (event.key === 'Tab' && !event.shiftKey)
        ? 1
        : event.key === 'ArrowUp' ||
            event.key === 'ArrowLeft' ||
            (event.key === 'Tab' && event.shiftKey)
          ? -1
          : 0;
    if (delta === 0 || !rootRef.current) return;
    const items = Array.from(rootRef.current.querySelectorAll<HTMLButtonElement>('button'));
    if (items.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const at = items.findIndex((el) => el === document.activeElement);
    const next =
      at < 0 ? (delta > 0 ? 0 : items.length - 1) : (at + delta + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <div
      ref={rootRef}
      className="frame pause"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={step === 'confirm' ? questionId : undefined}
      onKeyDown={onKeyDown}
    >
      <h2 id={titleId} className="title pause__title">
        {uiScreens.pause.title}
      </h2>
      {step === 'menu' ? (
        <div className="pause__items">
          <button ref={resumeRef} type="button" className="pixel-btn pause__btn" onClick={onResume}>
            <span className="pause__label">{uiScreens.pause.resume}</span>
          </button>
          {sound !== undefined && onToggleSound && (
            <button
              type="button"
              className="pixel-btn pause__btn"
              aria-pressed={sound}
              onClick={onToggleSound}
            >
              <span className="pause__label">{uiScreens.pause.sound(sound)}</span>
            </button>
          )}
          <button type="button" className="pixel-btn pause__btn" onClick={onMap}>
            <span className="pause__label">{uiScreens.pause.map}</span>
          </button>
          <button
            ref={restartRef}
            type="button"
            className="pixel-btn pause__btn"
            onClick={() => {
              goTo('confirm', 'cancel');
            }}
          >
            <span className="pause__label">{uiScreens.pause.restart}</span>
          </button>
        </div>
      ) : (
        <div className="pause__items">
          <p id={questionId} className="pause__question">
            {uiScreens.pause.confirmQuestion}
          </p>
          <button
            type="button"
            className="pixel-btn pause__btn pause__btn--danger"
            onClick={onRestart}
          >
            <span className="pause__label">{uiScreens.pause.confirmYes}</span>
          </button>
          <button ref={cancelRef} type="button" className="pixel-btn pause__btn" onClick={cancel}>
            <span className="pause__label">{uiScreens.pause.confirmNo}</span>
          </button>
        </div>
      )}
    </div>
  );
}
