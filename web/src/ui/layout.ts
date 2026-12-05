// Геометрия экрана: логический прямоугольник 320×180, целочисленный масштаб, зоны.
// Чистые функции без DOM — их проверяют тесты layout.test.ts.

/** Логический экран, в логических px. */
export const SCREEN_W = 320;
export const SCREEN_H = 180;

/** Высоты зон сверху вниз (ТЗ «Устройство экрана»), в сумме SCREEN_H. */
export const ZONE_H = {
  top: 12,
  scene: 96,
  dialog: 44,
  answer: 28,
} as const;

/** Высота области под TopBar: сцена + диалог + ответы. */
export const BODY_H = SCREEN_H - ZONE_H.top;

/** Колонка советника справа и ширина остальных зон, когда она открыта. */
export const SIDE_W = 96;
export const MAIN_W_WITH_SIDE = SCREEN_W - SIDE_W;

/** Окно советника поверх сцены на узком экране, в логических px. */
export const SIDE_MODAL_W = 192;
export const SIDE_MODAL_H = 120;

/** Наименьший целый масштаб: если ×2 не помещается (телефон, низкое окно), масштаб дробный. */
export const MIN_SCALE = 2;
/** Телефон вертикально: уже этого (CSS px) и высота больше ширины — просим повернуть. */
export const PHONE_BELOW = 640;
/** Уже этого (CSS px) — советник не выезжает колонкой, а открывается окном поверх. */
export const NARROW_BELOW = 900;

export interface ScreenLayout {
  /** Масштаб: сколько CSS px в одном логическом пикселе. */
  k: number;
  /** k дробный (телефон), пиксели чуть мягче. */
  fractional: boolean;
  /** Окно уже NARROW_BELOW: советник открывается окном поверх сцены. */
  narrow: boolean;
  /** Размер экрана в CSS px. */
  width: number;
  height: number;
  /** Отступ экрана от левого верхнего угла окна в целых CSS px (letterbox). */
  left: number;
  top: number;
}

/**
 * k = floor(min(W/320, H/180)). Если ×2 не помещается (телефон вертикально или горизонтально,
 * низкое окно) — дробный k: экран целиком в окне, без прокрутки.
 */
export function computeScale(viewportW: number, viewportH: number): number {
  const fit = Math.min(viewportW / SCREEN_W, viewportH / SCREEN_H);
  if (fit < MIN_SCALE) return fit;
  return Math.floor(fit);
}

/** Телефон вертикально: экран 16:9 занимает четверть высоты, лучше повернуть. */
export function isPhonePortrait(viewportW: number, viewportH: number): boolean {
  return viewportW < PHONE_BELOW && viewportH > viewportW;
}

export function isNarrow(viewportW: number): boolean {
  return viewportW < NARROW_BELOW;
}

/**
 * Масштаб, режим и положение экрана в окне. Отступы округлены вниз до целых CSS px:
 * экран с полупиксельным сдвигом браузер рисует размыто.
 */
export function computeScreenLayout(viewportW: number, viewportH: number): ScreenLayout {
  const k = computeScale(viewportW, viewportH);
  const width = SCREEN_W * k;
  const height = SCREEN_H * k;
  return {
    k,
    fractional: !Number.isInteger(k),
    narrow: isNarrow(viewportW),
    width,
    height,
    left: Math.max(0, Math.floor((viewportW - width) / 2)),
    top: Math.max(0, Math.floor((viewportH - height) / 2)),
  };
}

export function sameScreenLayout(a: ScreenLayout, b: ScreenLayout): boolean {
  return a.k === b.k && a.narrow === b.narrow && a.left === b.left && a.top === b.top;
}
