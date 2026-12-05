import { useEffect, useRef, type KeyboardEvent } from 'react';
import { levelLabel, levelName, levelTexts } from '@/data/stages';
import type { LevelId } from '@/state';
import { usePrefersReducedMotion } from './SceneSprite';
import './LevelIntro.css';

/** Заставка уходит сама через это время, мс. */
export const LEVEL_INTRO_MS = 2500;

/** Клавиши, которые пропускают заставку. */
const SKIP_KEYS = new Set(['Enter', ' ', 'Escape']);

export interface LevelIntroProps {
  level: LevelId;
  /** Заставка ушла: сама по таймеру, по клику, Enter, Пробелу или Esc. Вызывается один раз. */
  onDone: () => void;
}

/**
 * Заставка уровня в слоте overlay у GameShell: «Уровень 2», название и тема.
 * Модальное окно (хоткеи игры молчат), фокус на себе — Enter и Пробел дойдут до неё.
 */
export function LevelIntro({ level, onDone }: LevelIntroProps) {
  const reducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDoneRef.current();
  };

  useEffect(() => {
    rootRef.current?.focus();
    const timer = window.setTimeout(() => {
      if (done.current) return;
      done.current = true;
      onDoneRef.current();
    }, LEVEL_INTRO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!SKIP_KEYS.has(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    finish();
  };

  const text = levelTexts[level];

  return (
    <div
      ref={rootRef}
      className="intro"
      role="dialog"
      aria-modal="true"
      aria-label={levelName(level)}
      tabIndex={-1}
      data-motion={reducedMotion ? 'off' : 'on'}
      onClick={finish}
      onKeyDown={onKeyDown}
    >
      <p className="title title--lg intro__label center-px">{levelLabel(level)}</p>
      <p className="intro__name center-px">{text.title}</p>
      <p className="intro__topic center-px">{text.topic}</p>
    </div>
  );
}
