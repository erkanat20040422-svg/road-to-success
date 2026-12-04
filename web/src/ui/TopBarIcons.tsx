// Пиксельные иконки TopBar: строки-шаблоны, «#» — закрашенный пиксель.
// Рисуются в SVG с shape-rendering: crispEdges, цвет — currentColor.

export type Pattern = readonly string[];

const PAUSE: Pattern = [
  '........',
  '.##..##.',
  '.##..##.',
  '.##..##.',
  '.##..##.',
  '.##..##.',
  '.##..##.',
  '........',
];

const SOUND_ON: Pattern = [
  '........',
  '...#....',
  '..##..#.',
  '####.#.#',
  '####.#.#',
  '..##..#.',
  '...#....',
  '........',
];

const SOUND_OFF: Pattern = [
  '........',
  '...#....',
  '..##....',
  '####.#.#',
  '####..#.',
  '..##.#.#',
  '...#....',
  '........',
];

const HELP: Pattern = [
  '..####..',
  '.##..##.',
  '.....##.',
  '....##..',
  '...##...',
  '........',
  '...##...',
  '........',
];

const STAR_FULL: Pattern = [
  '...#...',
  '..###..',
  '#######',
  '.#####.',
  '..###..',
  '.##.##.',
  '.#...#.',
];

const STAR_EMPTY: Pattern = [
  '...#...',
  '..#.#..',
  '##...##',
  '.#...#.',
  '..#.#..',
  '.##.##.',
  '.#...#.',
];

/** Горизонтальные серии «#» одной строки → прямоугольники высотой 1. */
function runs(pattern: Pattern): { x: number; y: number; w: number }[] {
  const out: { x: number; y: number; w: number }[] = [];
  pattern.forEach((row, y) => {
    let start = -1;
    for (let x = 0; x <= row.length; x += 1) {
      const filled = row[x] === '#';
      if (filled && start < 0) start = x;
      if (!filled && start >= 0) {
        out.push({ x: start, y, w: x - start });
        start = -1;
      }
    }
  });
  return out;
}

/** Пиксельная иконка из шаблона; экспорт — для иконок окон T-09 (советник, карта, итог). */
export function PixelIcon({ pattern, className }: { pattern: Pattern; className?: string }) {
  const height = pattern.length;
  const width = pattern[0]?.length ?? 0;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {runs(pattern).map(({ x, y, w }) => (
        <rect key={`${String(x)}-${String(y)}`} x={x} y={y} width={w} height={1} />
      ))}
    </svg>
  );
}

export function PauseIcon() {
  return <PixelIcon pattern={PAUSE} />;
}

export function SoundIcon({ on }: { on: boolean }) {
  return <PixelIcon pattern={on ? SOUND_ON : SOUND_OFF} />;
}

export function HelpIcon() {
  return <PixelIcon pattern={HELP} />;
}

export function StarIcon({ filled }: { filled: boolean }) {
  return (
    <PixelIcon
      pattern={filled ? STAR_FULL : STAR_EMPTY}
      className={filled ? 'topbar__star topbar__star--on' : 'topbar__star'}
    />
  );
}
