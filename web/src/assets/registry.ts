/**
 * Реестр ассетов: AssetId → файл в web/public/sprites и размеры в логических px.
 *
 * Компоненты и данные уровней знают только AssetId. Подменить картинку — поменять одну строку здесь
 * (путь, размер, число кадров) или положить новый файл под тем же именем.
 * Плейсхолдеры генерирует web/dev/placeholders.js; реестр полон — проверяет sprites.test.ts.
 */

/** Картинка: w×h — размер одного кадра; кадры лежат в листе слева направо (лист шириной w × frames). */
export interface AssetDef {
  readonly src: string;
  readonly w: number;
  readonly h: number;
  /** Кадров idle-анимации; нет — картинка из одного кадра. */
  readonly frames?: number;
}

const dir = `${import.meta.env.BASE_URL}sprites/`;

const registry = {
  // Герой: варианты внешности 0..3 (Progress.hero.look). Кадр 32×48, второй кадр — вдох.
  'hero-1': { src: `${dir}hero/hero-1.svg`, w: 32, h: 48, frames: 2 },
  'hero-2': { src: `${dir}hero/hero-2.svg`, w: 32, h: 48, frames: 2 },
  'hero-3': { src: `${dir}hero/hero-3.svg`, w: 32, h: 48, frames: 2 },
  'hero-4': { src: `${dir}hero/hero-4.svg`, w: 32, h: 48, frames: 2 },

  // Советник-робот: эмоции normal, hint, approve.
  'advisor-normal': { src: `${dir}advisor/normal.svg`, w: 32, h: 32 },
  'advisor-hint': { src: `${dir}advisor/hint.svg`, w: 32, h: 32 },
  'advisor-approve': { src: `${dir}advisor/approve.svg`, w: 32, h: 32 },

  // Собеседники.
  'npc-secretary': { src: `${dir}npc/secretary.svg`, w: 32, h: 48, frames: 2 }, // ур.1
  'npc-hr': { src: `${dir}npc/hr.svg`, w: 32, h: 48, frames: 2 }, // ур.5
  'npc-specialist': { src: `${dir}npc/specialist.svg`, w: 32, h: 48, frames: 2 }, // ур.2, кофейня
  'npc-classmate': { src: `${dir}npc/classmate.svg`, w: 32, h: 48, frames: 2 }, // ур.2, знакомые
  'npc-teacher': { src: `${dir}npc/teacher.svg`, w: 32, h: 48, frames: 2 },
  'npc-relative': { src: `${dir}npc/relative.svg`, w: 32, h: 48, frames: 2 },
  'npc-supervisor': { src: `${dir}npc/supervisor.svg`, w: 32, h: 48, frames: 2 }, // руководитель практики
  'npc-student': { src: `${dir}npc/student.svg`, w: 32, h: 48, frames: 2 }, // ур.4, без опыта
  'npc-experienced': { src: `${dir}npc/experienced.svg`, w: 32, h: 48, frames: 2 }, // ур.4, с опытом
  'npc-career-changer': { src: `${dir}npc/career-changer.svg`, w: 32, h: 48, frames: 2 }, // ур.4

  // Фоны сцены 320×96; при ширине сцены 224 обрезаются по центру.
  'bg-room': { src: `${dir}bg/room.svg`, w: 320, h: 96 }, // старт
  'bg-room-diary': { src: `${dir}bg/room-diary.svg`, w: 320, h: 96 }, // познай себя
  'bg-board': { src: `${dir}bg/board.svg`, w: 320, h: 96 }, // выбор профессии
  'bg-desk-phone': { src: `${dir}bg/desk-phone.svg`, w: 320, h: 96 }, // ур.1
  'bg-contacts-map': { src: `${dir}bg/contacts-map.svg`, w: 320, h: 96 }, // ур.2
  'bg-cafe': { src: `${dir}bg/cafe.svg`, w: 320, h: 96 }, // ур.2
  'bg-laptop-screen': { src: `${dir}bg/laptop-screen.svg`, w: 320, h: 96 }, // ур.3
  'bg-job-fair': { src: `${dir}bg/job-fair.svg`, w: 320, h: 96 }, // ур.3
  'bg-cards-table': { src: `${dir}bg/cards-table.svg`, w: 320, h: 96 }, // ур.4
  'bg-elevator': { src: `${dir}bg/elevator.svg`, w: 320, h: 96 }, // ур.5
  'bg-meeting-room': { src: `${dir}bg/meeting-room.svg`, w: 320, h: 96 }, // ур.5
  'bg-mountain-road': { src: `${dir}bg/mountain-road.svg`, w: 320, h: 96 }, // план карьеры
  'bg-summit': { src: `${dir}bg/summit.svg`, w: 320, h: 96 }, // финал
} as const satisfies Record<string, AssetDef>;

export type AssetId = keyof typeof registry;

/** Все id в порядке реестра. */
export const assetIds = Object.keys(registry) as AssetId[];

export function asset(id: AssetId): AssetDef {
  return registry[id];
}

/** Проверка строки из данных: есть ли такой ассет. */
export function isAssetId(value: string): value is AssetId {
  return Object.hasOwn(registry, value);
}

/** Внешность героя: Progress.hero.look → спрайт. */
export type HeroLook = 0 | 1 | 2 | 3;
export const heroLooks = [
  'hero-1',
  'hero-2',
  'hero-3',
  'hero-4',
] as const satisfies readonly AssetId[];

export function heroAsset(look: HeroLook): AssetId {
  return heroLooks[look];
}

/** Эмоция советника → спрайт. */
export const advisorMoods = {
  normal: 'advisor-normal',
  hint: 'advisor-hint',
  approve: 'advisor-approve',
} as const satisfies Record<string, AssetId>;

export type AdvisorMood = keyof typeof advisorMoods;

export function advisorAsset(mood: AdvisorMood): AssetId {
  return advisorMoods[mood];
}
