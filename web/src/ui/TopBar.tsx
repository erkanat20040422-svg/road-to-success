import { ui } from '@/data/ui';
import { HelpIcon, PauseIcon, SoundIcon, StarIcon } from './TopBarIcons';
import './TopBar.css';

export const MAX_STARS = 3;

export interface TopBarProps {
  /** Название уровня или этапа. */
  title: string;
  /** Для уровня: слева будет «Уровень N из M · title». */
  level?: { current: number; total: number };
  /** Звёзды 0–3; не передано — звёзд нет (этапы вне уровней). */
  stars?: number;
  /** Кнопка «звук»: есть, только если переданы оба поля (в игре звука нет — не передаются). */
  soundOn?: boolean;
  onPause: () => void;
  onToggleSound?: () => void;
  /** Кнопка «?» в правом углу: позвать ИИ-советника. Не передано — кнопки нет. */
  onHelp?: () => void;
}

/** Верхняя панель 320×12: название слева, звёзды и кнопки «пауза», «звук» (необязательна), «?» справа. */
export function TopBar({
  title,
  level,
  stars,
  soundOn,
  onPause,
  onToggleSound,
  onHelp,
}: TopBarProps) {
  const heading = level
    ? `${ui.topBar.level(level.current, level.total)}${ui.topBar.separator}${title}`
    : title;
  const earned = stars === undefined ? 0 : Math.min(MAX_STARS, Math.max(0, Math.round(stars)));

  return (
    <header className="topbar">
      <p className="topbar__title">{heading}</p>
      {stars !== undefined && (
        <span className="topbar__stars" role="img" aria-label={ui.topBar.stars(earned, MAX_STARS)}>
          {Array.from({ length: MAX_STARS }, (_, i) => (
            <StarIcon key={i} filled={i < earned} />
          ))}
        </span>
      )}
      <span className="topbar__buttons">
        <button
          type="button"
          className="icon-btn topbar__btn"
          aria-label={ui.topBar.pause}
          title={ui.topBar.pause}
          onClick={onPause}
        >
          <PauseIcon />
        </button>
        {soundOn !== undefined && onToggleSound && (
          <button
            type="button"
            className="icon-btn topbar__btn"
            aria-label={ui.topBar.sound}
            aria-pressed={soundOn}
            title={ui.topBar.sound}
            onClick={onToggleSound}
          >
            <SoundIcon on={soundOn} />
          </button>
        )}
        {onHelp && (
          <button
            type="button"
            className="icon-btn topbar__btn"
            aria-label={ui.topBar.help}
            title={ui.topBar.help}
            onClick={onHelp}
          >
            <HelpIcon />
          </button>
        )}
      </span>
    </header>
  );
}
