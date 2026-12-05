// Чистые функции LevelRunner: говорящие, герой на сцене, порядок шагов.
import { heroAsset } from '@/assets/registry';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import type { HeroLook } from '@/state';
import type { LevelDef, SceneDef, SpeakerId, Step } from './types';

/**
 * Имя на плашке диалога. narrator и отсутствующий говорящий — без плашки (инструкция);
 * advisor — «ИИ-советник»; остальные — LevelDef.speakers, герой по умолчанию — «Ты».
 * Неизвестный говорящий — без плашки (его ловит checkLevel в тестах данных).
 */
export function speakerName(def: LevelDef, id: SpeakerId | undefined): string | undefined {
  if (id === undefined || id === 'narrator') return undefined;
  if (id === 'advisor') return uiScreens.advisor.name;
  const own = def.speakers?.[id];
  if (own !== undefined) return own;
  if (id === 'hero') return uiGame.speakers.hero;
  return undefined;
}

/** Известен ли говорящий уровню. */
export function isKnownSpeaker(def: LevelDef, id: SpeakerId): boolean {
  return id === 'narrator' || id === 'advisor' || id === 'hero' || def.speakers?.[id] !== undefined;
}

/** Сцена части с героем, которого выбрал игрок (решение по вопросу T-10). */
export function withHero(scene: SceneDef, look: HeroLook): SceneDef {
  return {
    bg: scene.bg,
    actors: scene.actors.map((actor) =>
      actor.who === 'hero' ? { ...actor, sprite: heroAsset(look) } : actor,
    ),
  };
}

export interface StepPosition {
  part: number;
  step: number;
}

/** Шаг по позиции или undefined. */
export function stepAt(def: LevelDef, at: StepPosition): Step | undefined {
  return def.parts[at.part]?.steps[at.step];
}

/** Следующий шаг: дальше в части, потом первая непустая следующая часть; null — уровень пройден. */
export function nextPosition(def: LevelDef, at: StepPosition): StepPosition | null {
  if (stepAt(def, { part: at.part, step: at.step + 1 }))
    return { part: at.part, step: at.step + 1 };
  for (let part = at.part + 1; part < def.parts.length; part += 1) {
    if (stepAt(def, { part, step: 0 })) return { part, step: 0 };
  }
  return null;
}

/** Первый шаг уровня; null — шагов нет. */
export function firstPosition(def: LevelDef): StepPosition | null {
  return stepAt(def, { part: 0, step: 0 })
    ? { part: 0, step: 0 }
    : nextPosition(def, { part: 0, step: 0 });
}
