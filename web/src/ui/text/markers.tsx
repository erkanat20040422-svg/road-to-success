// Маркеры ▶ и ▼. В шрифте они есть, но шириной в полный em (10 px) и рисунком 9×9 — больше,
// чем места под маркер в кнопке и в углу окна. Поэтому рисуем пиксельные треугольники в SVG:
// ▶ 4×7, ▼ 7×4 логических px, цвет — currentColor.
import './markers.css';

/** ▶ — выделенный вариант ответа. */
export function MarkRight({ className }: { className?: string }) {
  return (
    <svg
      className={className ? `mark mark--right ${className}` : 'mark mark--right'}
      viewBox="0 0 4 7"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 0h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1z" fill="currentColor" />
    </svg>
  );
}

/** ▼ — дальше есть текст. */
export function MarkDown({ className }: { className?: string }) {
  return (
    <svg
      className={className ? `mark mark--down ${className}` : 'mark mark--down'}
      viewBox="0 0 7 4"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 0h7v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z" fill="currentColor" />
    </svg>
  );
}
