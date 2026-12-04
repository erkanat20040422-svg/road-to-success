import { describe, expect, it } from 'vitest';
import {
  BODY_H,
  computeScale,
  computeScreenLayout,
  isNarrow,
  MAIN_W_WITH_SIDE,
  SCREEN_H,
  SIDE_W,
  ZONE_H,
} from './layout';

describe('computeScale', () => {
  it.each([
    [1280, 720, 4],
    [1366, 768, 4],
    [1920, 1080, 6],
    [1024, 600, 3],
    [960, 540, 3],
    [800, 600, 2],
    [700, 500, 2],
  ])('%i×%i → ×%i', (w, h, k) => {
    expect(computeScale(w, h)).toBe(k);
  });

  it('не меньше 2, даже если экран не помещается по высоте', () => {
    expect(computeScale(1024, 300)).toBe(2);
    expect(computeScale(640, 200)).toBe(2);
  });

  it('уже 640 px — дробный масштаб по ширине (телефон)', () => {
    const k = computeScale(375, 812);
    expect(k).toBeCloseTo(375 / 320);
    expect(Number.isInteger(k)).toBe(false);
  });

  it('640 px — уже целый масштаб', () => {
    expect(computeScale(640, 360)).toBe(2);
    expect(computeScale(639, 360)).toBeCloseTo(639 / 320);
  });
});

describe('isNarrow', () => {
  it.each([
    [375, true],
    [800, true],
    [899, true],
    [900, false],
    [960, false],
    [1280, false],
  ])('%i px → %s', (w, narrow) => {
    expect(isNarrow(w)).toBe(narrow);
  });
});

describe('computeScreenLayout', () => {
  it('1280×720: экран во всё окно, без letterbox', () => {
    expect(computeScreenLayout(1280, 720)).toEqual({
      k: 4,
      fractional: false,
      narrow: false,
      width: 1280,
      height: 720,
      left: 0,
      top: 0,
    });
  });

  it('1366×768: letterbox поровну, отступы целые', () => {
    const layout = computeScreenLayout(1366, 768);
    expect(layout).toMatchObject({ k: 4, width: 1280, height: 720, left: 43, top: 24 });
  });

  it('1281×721: нечётный остаток округляется вниз, без полупикселя', () => {
    const layout = computeScreenLayout(1281, 721);
    expect(layout.left).toBe(0);
    expect(layout.top).toBe(0);
  });

  it('800×600: ×2 и узкий режим', () => {
    expect(computeScreenLayout(800, 600)).toMatchObject({
      k: 2,
      narrow: true,
      left: 80,
      top: 120,
    });
  });

  it('375×812: дробный k, экран по ширине телефона', () => {
    const layout = computeScreenLayout(375, 812);
    expect(layout.fractional).toBe(true);
    expect(layout.narrow).toBe(true);
    expect(layout.width).toBeCloseTo(375);
    expect(layout.left).toBe(0);
  });

  it('окно меньше экрана: отступы не уходят в минус', () => {
    expect(computeScreenLayout(700, 300)).toMatchObject({ k: 2, left: 30, top: 0 });
  });
});

describe('зоны', () => {
  it('12 + 96 + 44 + 28 = 180', () => {
    expect(ZONE_H.top + ZONE_H.scene + ZONE_H.dialog + ZONE_H.answer).toBe(SCREEN_H);
    expect(BODY_H).toBe(168);
  });

  it('колонка советника 96, остальные зоны 224', () => {
    expect(SIDE_W).toBe(96);
    expect(MAIN_W_WITH_SIDE).toBe(224);
  });
});
