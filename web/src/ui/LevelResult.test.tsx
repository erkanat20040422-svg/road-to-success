import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { uiScreens } from '@/data/uiScreens';
import { LevelResult } from './LevelResult';

function reduceMotion() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe('LevelResult', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('заголовок «Уровень N · Название» и доступный итог', () => {
    render(<LevelResult level="level1" stars={2} />);
    expect(screen.getByRole('heading', { name: 'Уровень 1 · Первый контакт' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Уровень 1 пройден: 2 из 3 звёзд');
  });

  it.each([1, 2, 3] as const)('%i звезды: заработанные отмечены, всего три', (stars) => {
    const { container } = render(<LevelResult level="level5" stars={stars} />);
    expect(container.querySelectorAll('.result__star')).toHaveLength(3);
    expect(container.querySelectorAll('.result__star--on')).toHaveLength(stars);
    expect(screen.getByRole('status')).toHaveTextContent(
      uiScreens.result.summary('Уровень 5', stars, 3),
    );
  });

  it('звёзды появляются по одной: у каждой свой номер для задержки', () => {
    const { container } = render(<LevelResult level="level2" stars={3} />);
    expect(container.querySelector('.result')).toHaveAttribute('data-motion', 'on');
    const order = Array.from(container.querySelectorAll<HTMLElement>('.result__star--on')).map(
      (el) => el.style.getPropertyValue('--i'),
    );
    expect(order).toEqual(['0', '1', '2']);
  });

  it('reduced motion: без анимации', () => {
    reduceMotion();
    const { container } = render(<LevelResult level="level2" stars={3} />);
    expect(container.querySelector('.result')).toHaveAttribute('data-motion', 'off');
  });

  it('best выше этой попытки — подпись «Лучший результат»', () => {
    const { container } = render(<LevelResult level="level3" stars={1} best={3} />);
    expect(screen.getByText(uiScreens.result.bestLabel(3, 3))).toBeInTheDocument();
    expect(container.querySelectorAll('.result__best-stars svg')).toHaveLength(3);
  });

  it.each([
    ['равен', 2],
    ['ниже', 1],
    ['0 (первая попытка)', 0],
  ] as const)('best %s — подписи нет', (_, best) => {
    const { container } = render(<LevelResult level="level3" stars={2} best={best} />);
    expect(container.querySelector('.result__best')).toBeNull();
  });

  it('без best подписи нет', () => {
    const { container } = render(<LevelResult level="level4" stars={3} />);
    expect(container.querySelector('.result__best')).toBeNull();
  });
});
