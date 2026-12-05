import { levelLabel, levelName } from '@/data/stages';
import { uiScreens } from '@/data/uiScreens';
import type { EarnedStars, LevelId, Stars } from '@/state';
import { usePrefersReducedMotion, type CssVars } from './SceneSprite';
import { PixelIcon, type Pattern } from './TopBarIcons';
import './LevelResult.css';

const MAX_STARS = 3;

/** Большая звезда 11×11: рисуется ×2 — 22 логических px. */
const BIG_STAR: Pattern = [
  '.....#.....',
  '....###....',
  '....###....',
  '###########',
  '.#########.',
  '..#######..',
  '...#####...',
  '..#######..',
  '..###.###..',
  '.###...###.',
  '.#.......#.',
];

/** Звезда 7×7 для подписи «Лучший результат». */
const SMALL_STAR: Pattern = [
  '...#...',
  '..###..',
  '#######',
  '.#####.',
  '..###..',
  '.##.##.',
  '.#...#.',
];

export interface LevelResultProps {
  level: LevelId;
  /** Звёзды этой попытки. */
  stars: EarnedStars;
  /** Лучшая прошлая попытка (до этой). Выше этой — видна подпись «Лучший результат». */
  best?: Stars;
}

/**
 * Карточка итога уровня в слоте сцены: «Уровень N · Название» и 1–3 звезды, которые
 * появляются по одной. Фразу советника и кнопки «Дальше» / «Сыграть ещё раз» T-12 выводит
 * в DialogBox и Choices (T-08).
 */
export function LevelResult({ level, stars, best }: LevelResultProps) {
  const reducedMotion = usePrefersReducedMotion();
  const showBest = best !== undefined && best > stars;

  return (
    <div className="result" data-motion={reducedMotion ? 'off' : 'on'}>
      <section className="frame result__card">
        <h2 className="result__title center-px">{levelName(level)}</h2>
        <p className="visually-hidden" role="status">
          {uiScreens.result.summary(levelLabel(level), stars, MAX_STARS)}
        </p>
        <div className="result__stars center-px" aria-hidden="true">
          {Array.from({ length: MAX_STARS }, (_, i) => {
            const on = i < stars;
            const order: CssVars = { '--i': i };
            return (
              <span
                key={i}
                className={on ? 'result__star result__star--on' : 'result__star'}
                style={order}
              >
                <PixelIcon pattern={BIG_STAR} />
              </span>
            );
          })}
        </div>
        {showBest && (
          <p className="result__best center-px">
            <span aria-hidden="true">
              {uiScreens.result.best}
              <span className="result__best-stars">
                {Array.from({ length: best }, (_, i) => (
                  <PixelIcon key={i} pattern={SMALL_STAR} />
                ))}
              </span>
            </span>
            <span className="visually-hidden">{uiScreens.result.bestLabel(best, MAX_STARS)}</span>
          </p>
        )}
      </section>
    </div>
  );
}
