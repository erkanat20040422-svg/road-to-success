// Оценка игры 1–5 в зоне ответа: пять кнопок в ряд, клавиши 1–5 выбирают сразу.
import { useHotkeys, HOTKEY_PRIORITY } from '@/engine/useHotkeys';
import type { Rating } from '@/state';
import './RatingRow.css';

const RATINGS = [1, 2, 3, 4, 5] as const;

export interface RatingRowProps {
  /** Подпись группы: вопрос из диалога. */
  prompt: string;
  /** Текущая оценка (0 — нет): её кнопка нажата. */
  value: Rating;
  /** Имя кнопки для скринридера: «4 из 5». */
  label: (n: number) => string;
  onRate: (rating: Exclude<Rating, 0>) => void;
}

export function RatingRow({ prompt, value, label, onRate }: RatingRowProps) {
  useHotkeys(
    (event) => {
      const n = RATINGS.find((r) => String(r) === event.key);
      if (n === undefined) return false;
      onRate(n);
      return true;
    },
    { priority: HOTKEY_PRIORITY.answer },
  );

  return (
    <div className="rating" role="group" aria-label={prompt}>
      {RATINGS.map((n) => (
        <button
          key={n}
          type="button"
          className="pixel-btn rating__btn"
          aria-label={label(n)}
          aria-pressed={value === n}
          onClick={() => {
            onRate(n);
          }}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
