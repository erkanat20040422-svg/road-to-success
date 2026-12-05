import { useEffect, useState } from 'react';
import { isPhonePortrait } from './layout';
import './RotateHint.css';

export interface RotateHintProps {
  title: string;
  text: string;
  /** Кнопка «играть вертикально»: поворот экрана бывает заблокирован. */
  dismiss: string;
}

/** Сенсорный экран: на компьютере в узком окне про поворот не говорим. */
function isTouch(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

function readPortrait(): boolean {
  return isTouch() && isPhonePortrait(window.innerWidth, window.innerHeight);
}

/**
 * Телефон вертикально: экран 16:9 занимает четверть высоты. Просим повернуть телефон,
 * но можно играть и так. Повернул — подсказка исчезает сама.
 */
export function RotateHint({ title, text, dismiss }: RotateHintProps) {
  const [portrait, setPortrait] = useState(readPortrait);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const update = () => {
      setPortrait(readPortrait());
    };
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
    };
  }, []);

  if (!portrait || dismissed) return null;
  return (
    <div className="rotate-hint" role="dialog" aria-labelledby="rotate-hint-title">
      <div className="rotate-hint__phone" aria-hidden="true" />
      <p id="rotate-hint-title" className="rotate-hint__title">
        {title}
      </p>
      <p className="rotate-hint__text">{text}</p>
      <button
        type="button"
        className="rotate-hint__button"
        onClick={() => {
          setDismissed(true);
        }}
      >
        {dismiss}
      </button>
    </div>
  );
}
