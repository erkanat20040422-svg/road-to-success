import { asset, type AssetId } from '@/assets/registry';
import { SceneSprite, type CssVars } from './SceneSprite';
import './Scene.css';

/** Персонаж на сцене (SceneDef.actors): x — где центр спрайта, доля ширины сцены 0..1. */
export interface SceneActor {
  who: string;
  sprite: AssetId;
  x: number;
}

/** Пропсы совпадают с SceneDef из docs/architecture.md. */
export interface SceneProps {
  bg: AssetId;
  actors: readonly SceneActor[];
}

/** x вне 0..1 прижимается к краю, нечисловой — в центр. */
export function clampX(x: number): number {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0.5;
}

/**
 * Сцена заполняет родителя (320×96 или 224×96 логических px): фон обрезается по центру,
 * персонажи стоят на линии пола и не выходят за края при любой ширине.
 */
export function Scene({ bg, actors }: SceneProps) {
  return (
    <div className="scene">
      <SceneSprite id={bg} className="scene__bg" />
      {actors.map((actor, i) => {
        const place: CssVars = { '--x': clampX(actor.x), '--w': asset(actor.sprite).w, '--i': i };
        return (
          <div
            key={`${actor.who}:${String(i)}`}
            className="scene__actor"
            data-who={actor.who}
            style={place}
          >
            <SceneSprite id={actor.sprite} idle />
          </div>
        );
      })}
    </div>
  );
}
