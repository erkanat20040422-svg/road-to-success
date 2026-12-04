import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { asset } from '@/assets/registry';
import { Scene, clampX } from './Scene';

/** Подменяет window.matchMedia: reduce — ответ на (prefers-reduced-motion: reduce). */
function mockReducedMotion(reduce: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn((query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

afterEach(() => {
  Reflect.deleteProperty(window, 'matchMedia');
});

const scene = {
  bg: 'bg-cafe',
  actors: [
    { who: 'hero', sprite: 'hero-2', x: 0.25 },
    { who: 'specialist', sprite: 'npc-specialist', x: 0.75 },
    { who: 'advisor', sprite: 'advisor-normal', x: 0.5 },
  ],
} as const;

function actorEl(container: HTMLElement, who: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(`.scene__actor[data-who="${who}"]`);
  if (!el) throw new Error(`нет актёра ${who}`);
  return el;
}

describe('Scene', () => {
  it('рисует фон из реестра и всех персонажей; картинки декоративные', () => {
    const { container } = render(<Scene {...scene} />);
    const bg = container.querySelector('.scene__bg img');
    expect(bg).toHaveAttribute('src', asset('bg-cafe').src);
    expect(container.querySelectorAll('.scene__actor')).toHaveLength(3);
    for (const img of container.querySelectorAll('img')) expect(img).toHaveAttribute('alt', '');
  });

  it('ставит персонажей по x: доля ширины и ширина спрайта уходят в CSS', () => {
    const { container } = render(<Scene {...scene} />);
    const hero = actorEl(container, 'hero');
    expect(hero.style.getPropertyValue('--x')).toBe('0.25');
    expect(hero.style.getPropertyValue('--w')).toBe('32');
    expect(hero.querySelector('img')).toHaveAttribute('src', asset('hero-2').src);
    expect(actorEl(container, 'specialist').style.getPropertyValue('--x')).toBe('0.75');
    expect(actorEl(container, 'advisor').style.getPropertyValue('--x')).toBe('0.5');
    const order = [...container.querySelectorAll<HTMLElement>('.scene__actor')].map(
      (el) => el.dataset.who,
    );
    expect(order).toEqual(['hero', 'specialist', 'advisor']);
  });

  it('x вне 0..1 прижимается к краю', () => {
    const { container } = render(
      <Scene
        bg="bg-room"
        actors={[
          { who: 'left', sprite: 'hero-1', x: -0.4 },
          { who: 'right', sprite: 'npc-hr', x: 1.7 },
        ]}
      />,
    );
    expect(actorEl(container, 'left').style.getPropertyValue('--x')).toBe('0');
    expect(actorEl(container, 'right').style.getPropertyValue('--x')).toBe('1');
    expect(clampX(Number.NaN)).toBe(0.5);
  });

  it('idle-анимация: многокадровые листают кадры, однокадровые покачиваются; фон стоит', () => {
    mockReducedMotion(false);
    const { container } = render(<Scene {...scene} />);
    expect(actorEl(container, 'hero').querySelector('.sprite')).toHaveAttribute(
      'data-idle',
      'frames',
    );
    expect(actorEl(container, 'advisor').querySelector('.sprite')).toHaveAttribute(
      'data-idle',
      'bob',
    );
    expect(container.querySelector('.scene__bg')).not.toHaveAttribute('data-idle');
  });

  it('при prefers-reduced-motion анимации нет', () => {
    mockReducedMotion(true);
    const { container } = render(<Scene {...scene} />);
    expect(container.querySelectorAll('[data-idle]')).toHaveLength(0);
  });
});
