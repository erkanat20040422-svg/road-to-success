import { useRef, useState, type KeyboardEvent } from 'react';
import { heroAsset, type HeroLook } from '@/assets/registry';
import { isLevelStage, stageName, stageTexts } from '@/data/stages';
import { uiScreens } from '@/data/uiScreens';
import { heroStation, isAvailable, soonRuns, type RouteStageId, type Station } from '@/logic/route';
import { MAIN_W_WITH_SIDE, SCREEN_W } from './layout';
import { useLayout } from './layoutContext';
import { stationXs, walkTiming } from './RouteMapLayout';
import { SceneSprite, usePrefersReducedMotion, type CssVars } from './SceneSprite';
import { PixelIcon, type Pattern } from './TopBarIcons';
import './RouteMap.css';

const MAX_STARS = 3;

const MINI_STAR: Pattern = ['..#..', '.###.', '#####', '.###.', '.#.#.'];

export interface RouteMapProps {
  /** Станции из routeStations(progress, implemented) (logic/route.ts). */
  stations: readonly Station[];
  /** Внешность героя (Progress.hero.look). */
  look: HeroLook;
  /** Станция, откуда герой идёт к текущей (например, только что пройденный уровень). */
  from?: RouteStageId;
  /** Игрок выбрал доступную станцию: Enter, Пробел или клик. */
  onSelect: (stage: RouteStageId) => void;
}

function stationLabel(station: Station): string {
  const status = uiScreens.route.status[station.status];
  const stars =
    isLevelStage(station.stage) && station.status === 'done'
      ? uiScreens.route.stars(station.stars, MAX_STARS)
      : undefined;
  return uiScreens.route.station(stageName(station.stage), status, stars);
}

/**
 * Карта маршрута в слоте сцены (320×96 или 224×96): дорожка с 9 станциями, герой у текущей.
 * Стрелки ходят по доступным станциям (пройденные и следующая), Enter или клик — onSelect.
 */
export function RouteMap({ stations, look, from, onSelect }: RouteMapProps) {
  const { narrow, sideOpen } = useLayout();
  const reducedMotion = usePrefersReducedMotion();
  const width = sideOpen && !narrow ? MAIN_W_WITH_SIDE : SCREEN_W;
  const xs = stationXs(
    stations.map((s) => s.stage),
    width,
  );
  const xOf = (stage: RouteStageId | undefined): number | undefined => {
    const i = stations.findIndex((s) => s.stage === stage);
    return i < 0 ? undefined : xs[i];
  };

  const available = stations.filter(isAvailable).map((s) => s.stage);
  const hero = heroStation(stations);
  const [active, setActive] = useState<RouteStageId | undefined>(hero);
  const [pointed, setPointed] = useState<RouteStageId | undefined>();
  // Активная станция (таб-стоп) всегда доступна: станции могут смениться снаружи.
  const tabStop = active !== undefined && available.includes(active) ? active : available[0];
  const selected = pointed ?? hero;

  const listRef = useRef<HTMLOListElement>(null);

  const focusStation = (index: number) => {
    const stage = available[Math.min(available.length - 1, Math.max(0, index))];
    if (stage === undefined) return;
    setActive(stage);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-stage="${stage}"]`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const at = tabStop === undefined ? -1 : available.indexOf(tabStop);
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        focusStation(at + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        focusStation(at - 1);
        break;
      case 'Home':
        focusStation(0);
        break;
      case 'End':
        focusStation(available.length - 1);
        break;
      case 'Enter':
      case ' ':
        if (tabStop !== undefined) onSelect(tabStop);
        break;
      default:
        return;
    }
    // Стрелки, Enter и Пробел карта забирает себе: хоткеи игры (T-08) их не получат,
    // а Enter и Пробел не дадут второго click по кнопке.
    event.preventDefault();
    event.stopPropagation();
  };

  const heroX = xOf(hero);
  const fromX = from !== undefined && !reducedMotion ? xOf(from) : undefined;
  const walk = heroX !== undefined && fromX !== undefined && fromX !== heroX;
  const timing = walk ? walkTiming(fromX, heroX) : undefined;
  const heroStyle: CssVars = {
    '--x': heroX ?? 0,
    '--from': fromX ?? heroX ?? 0,
    '--walk-ms': `${String(timing?.ms ?? 0)}ms`,
    '--walk-steps': timing?.steps ?? 1,
  };
  const litX = heroX ?? xs[0] ?? 0;
  const pathStyle: CssVars = { '--x0': xs[0] ?? 0, '--x1': xs.at(-1) ?? 0, '--lit': litX };

  return (
    <div className="route" role="group" aria-label={uiScreens.route.label}>
      <div className="route__path" style={pathStyle} aria-hidden="true">
        <span className="route__path-lit" />
      </div>

      <ol className="route__stations" ref={listRef} onKeyDown={onKeyDown}>
        {stations.map((station, i) => {
          const level = isLevelStage(station.stage);
          const enabled = isAvailable(station);
          const place: CssVars = { '--x': xs[i] ?? 0 };
          return (
            <li
              key={station.stage}
              className="route__station"
              data-status={station.status}
              data-level={level}
              style={place}
              onMouseEnter={() => {
                setPointed(station.stage);
              }}
              onMouseLeave={() => {
                setPointed(undefined);
              }}
            >
              <button
                type="button"
                data-stage={station.stage}
                className="route__tile"
                aria-label={stationLabel(station)}
                aria-current={station.status === 'current' ? 'step' : undefined}
                disabled={!enabled}
                tabIndex={station.stage === tabStop ? 0 : -1}
                onClick={() => {
                  onSelect(station.stage);
                }}
                onFocus={() => {
                  setActive(station.stage);
                  setPointed(station.stage);
                }}
                onBlur={() => {
                  setPointed(undefined);
                }}
              >
                {level && (
                  <span className="route__digit center-px-at" aria-hidden="true">
                    {stageTexts[station.stage].short}
                  </span>
                )}
              </button>
              <span className="route__under center-px-at" aria-hidden="true">
                {level
                  ? station.status === 'done' && <MiniStars earned={station.stars} />
                  : station.status === 'soon'
                    ? null
                    : stageTexts[station.stage].short}
              </span>
            </li>
          );
        })}
      </ol>

      {soonRuns(stations).map(([a, b]) => {
        const place: CssVars = { '--x': Math.round(((xs[a] ?? 0) + (xs[b] ?? 0)) / 2) };
        return (
          <span key={a} className="route__soon center-px-at" style={place} aria-hidden="true">
            {uiScreens.route.soon}
          </span>
        );
      })}

      {heroX !== undefined && (
        <span
          key={`${String(from)}>${String(hero)}`}
          className="route__hero"
          data-walk={walk}
          style={heroStyle}
          aria-hidden="true"
        >
          <SceneSprite id={heroAsset(look)} idle />
        </span>
      )}

      {selected && (
        <p className="frame--plate route__caption" aria-hidden="true">
          {stageName(selected)}
        </p>
      )}
    </div>
  );
}

function MiniStars({ earned }: { earned: number }) {
  return (
    <span className="route__stars">
      {Array.from({ length: MAX_STARS }, (_, i) => (
        <span key={i} className={i < earned ? 'route__star route__star--on' : 'route__star'}>
          <PixelIcon pattern={MINI_STAR} />
        </span>
      ))}
    </span>
  );
}
