import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { advisorAsset, type AdvisorMood } from '@/assets/registry';
import { uiScreens } from '@/data/uiScreens';
import { AskField, type AskFieldProps } from './AskField';
import { useLayout } from './layoutContext';
import { usePrefersReducedMotion, SceneSprite } from './SceneSprite';
import { PixelIcon, type Pattern } from './TopBarIcons';
import './AdvisorPanel.css';

const CLOSE: Pattern = [
  '........',
  '.##..##.',
  '..####..',
  '...##...',
  '..####..',
  '.##..##.',
  '........',
  '........',
];

export interface AdvisorPanelProps {
  /** Эмоция робота: обычная, «подсказка», «одобряю». */
  mood?: AdvisorMood;
  /** Ждём ответ ИИ: вместо текста анимированное «…». */
  thinking?: boolean;
  /** Тело окна фиксированной высоты: его заполняет родитель (T-12 — PagedText из T-08). */
  children?: ReactNode;
  /** «Понятно», крестик и Esc (в колонке; в окне поверх Esc обрабатывает GameShell). */
  onClose: () => void;
  /** Поле «Спросить» под телом. Не передано — поля нет. */
  ask?: AskFieldProps;
  /** Окно открылось само (в начале уровня, после ошибки): фокус на «Понятно», когда sideOpen. */
  autoFocus?: boolean;
}

/**
 * Окно ИИ-советника — содержимое слота side у GameShell. Заполняет контейнер: колонку 96×168
 * или окно 192×120 поверх сцены (режим — из useLayout().narrow).
 */
export function AdvisorPanel({
  mood = 'normal',
  thinking = false,
  children,
  onClose,
  ask,
  autoFocus = false,
}: AdvisorPanelProps) {
  const { narrow, sideOpen } = useLayout();
  const reducedMotion = usePrefersReducedMotion();
  const okRef = useRef<HTMLButtonElement>(null);

  // Фокус ставим кадром позже: GameShell в своих эффектах (они идут после наших) снимает inert
  // с колонки и ставит фокус в окно поверх — наш фокус должен быть последним.
  useEffect(() => {
    if (!autoFocus || !sideOpen) return;
    const frame = requestAnimationFrame(() => {
      okRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [autoFocus, sideOpen]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // В окне поверх Esc уже обрабатывает GameShell (onSideClose).
    if (event.key !== 'Escape' || narrow) return;
    event.stopPropagation();
    event.preventDefault();
    onClose();
  };

  return (
    <section
      className="frame frame--ai advisor"
      data-mode={narrow ? 'modal' : 'column'}
      data-ask={ask !== undefined}
      onKeyDown={onKeyDown}
    >
      <SceneSprite id={advisorAsset(mood)} className="advisor__avatar" idle={sideOpen} />
      <p className="advisor__name">{uiScreens.advisor.name}</p>
      <button
        type="button"
        className="icon-btn advisor__close"
        aria-label={uiScreens.advisor.close}
        title={uiScreens.advisor.close}
        onClick={onClose}
      >
        <PixelIcon pattern={CLOSE} />
      </button>

      <div className="advisor__body" aria-live="polite">
        {thinking ? (
          <p className="advisor__thinking" data-motion={sideOpen && !reducedMotion ? 'on' : 'off'}>
            <span className="advisor__dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className="visually-hidden">{uiScreens.advisor.thinking}</span>
          </p>
        ) : (
          children
        )}
      </div>

      {ask && (
        <div className="advisor__ask">
          <AskField {...ask} />
        </div>
      )}
      <button ref={okRef} type="button" className="pixel-btn advisor__ok" onClick={onClose}>
        {uiScreens.advisor.ok}
      </button>
    </section>
  );
}
