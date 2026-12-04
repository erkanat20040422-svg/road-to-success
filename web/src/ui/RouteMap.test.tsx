import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { uiScreens } from '@/data/uiScreens';
import { routeStations, type Station } from '@/logic/route';
import { STAGE_ORDER, type StageId } from '@/state';
import { levelResult, run, withProfession } from '@/state/testing';
import { RouteMap, type RouteMapProps } from './RouteMap';

const MVP: readonly StageId[] = STAGE_ORDER.filter(
  (s) => s !== 'level2' && s !== 'level3' && s !== 'level4',
);

/** Пройдены «Познай себя», профессия и уровень 1 на 2 звезды; уровни 2–4 «скоро». */
function mvpStations(): Station[] {
  const progress = run(
    [
      { type: 'setWhyText', text: 'Люблю задачи' },
      { type: 'setWhyFeedback', feedback: 'Хорошо' },
      { type: 'startLevel', level: 'level1' },
      levelResult('level1', 2),
    ],
    withProfession(),
  );
  return routeStations(progress, MVP);
}

function renderMap(props: Partial<RouteMapProps> = {}) {
  const onSelect = vi.fn();
  const utils = render(
    <RouteMap stations={mvpStations()} look={1} onSelect={onSelect} {...props} />,
  );
  return { ...utils, onSelect };
}

function station(name: RegExp | string): HTMLElement {
  return screen.getByRole('button', { name });
}

describe('RouteMap', () => {
  it('у каждой станции полное доступное имя', () => {
    renderMap();
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual([
      'Познай себя — пройдено',
      'Выбор профессии — пройдено',
      'Уровень 1 · Первый контакт — пройдено, 2 из 3 звёзд',
      'Уровень 2 · Сеть связей — скоро',
      'Уровень 3 · Охота за вакансиями — скоро',
      'Уровень 4 · Резюме — скоро',
      'Уровень 5 · Большой день — следующая',
      'План карьеры — закрыто',
      'Финал — закрыто',
    ]);
    expect(screen.getByRole('group', { name: uiScreens.route.label })).toBeInTheDocument();
  });

  it('закрытые и «скоро» недоступны, текущая помечена aria-current', () => {
    renderMap();
    expect(station(/Уровень 3/)).toBeDisabled();
    expect(station(/План карьеры/)).toBeDisabled();
    expect(station(/Уровень 5/)).toHaveAttribute('aria-current', 'step');
    expect(station(/Уровень 1/)).toBeEnabled();
  });

  it('один таб-стоп — текущая станция', () => {
    renderMap();
    const tabbable = screen.getAllByRole('button').filter((b) => b.tabIndex === 0);
    expect(tabbable).toEqual([station(/Уровень 5/)]);
  });

  it('стрелки ходят только по доступным станциям, без выхода за края', () => {
    renderMap();
    const level5 = station(/Уровень 5/);
    level5.focus();

    fireEvent.keyDown(level5, { key: 'ArrowLeft' });
    expect(station(/Уровень 1/)).toHaveFocus();

    fireEvent.keyDown(document.activeElement ?? level5, { key: 'ArrowLeft' });
    expect(station(/Выбор профессии/)).toHaveFocus();

    fireEvent.keyDown(document.activeElement ?? level5, { key: 'ArrowUp' });
    expect(station(/Познай себя/)).toHaveFocus();
    fireEvent.keyDown(document.activeElement ?? level5, { key: 'ArrowLeft' });
    expect(station(/Познай себя/)).toHaveFocus();

    fireEvent.keyDown(document.activeElement ?? level5, { key: 'End' });
    expect(level5).toHaveFocus();
    fireEvent.keyDown(level5, { key: 'ArrowRight' });
    expect(level5).toHaveFocus();

    fireEvent.keyDown(level5, { key: 'Home' });
    expect(station(/Познай себя/)).toHaveFocus();
    fireEvent.keyDown(document.activeElement ?? level5, { key: 'ArrowDown' });
    expect(station(/Выбор профессии/)).toHaveFocus();
    expect(station(/Выбор профессии/).tabIndex).toBe(0);
    expect(level5.tabIndex).toBe(-1);
  });

  it('Enter и Пробел выбирают станцию в фокусе и не всплывают к хоткеям игры', () => {
    const onWindowKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    try {
      const { onSelect } = renderMap();
      const level5 = station(/Уровень 5/);
      level5.focus();
      fireEvent.keyDown(level5, { key: 'Enter' });
      expect(onSelect).toHaveBeenLastCalledWith('level5');

      fireEvent.keyDown(level5, { key: 'ArrowLeft' });
      fireEvent.keyDown(station(/Уровень 1/), { key: ' ' });
      expect(onSelect).toHaveBeenLastCalledWith('level1');
      expect(onSelect).toHaveBeenCalledTimes(2);
      expect(onWindowKey).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', onWindowKey);
    }
  });

  it('клик по доступной станции — onSelect, по закрытой — ничего', () => {
    const { onSelect } = renderMap();
    fireEvent.click(station(/Уровень 1/));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('level1');

    fireEvent.click(station(/Финал/));
    fireEvent.click(station(/Уровень 2/));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('станции «скоро» помечены одной подписью на группу', () => {
    const { container } = renderMap();
    const soon = container.querySelectorAll('.route__soon');
    expect(soon).toHaveLength(1);
    expect(soon[0]).toHaveTextContent(uiScreens.route.soon);
  });

  it('пройденный уровень горит со звёздами', () => {
    const { container } = renderMap();
    const level1 = container.querySelector('[data-status="done"][data-level="true"]');
    expect(level1?.querySelectorAll('.route__star')).toHaveLength(3);
    expect(level1?.querySelectorAll('.route__star--on')).toHaveLength(2);
  });

  it('название выбранной станции видно: по умолчанию текущая, при фокусе — та, что в фокусе', () => {
    const { container } = renderMap();
    const caption = () => container.querySelector('.route__caption');
    expect(caption()).toHaveTextContent('Уровень 5 · Большой день');

    fireEvent.focus(station(/Уровень 1/));
    expect(caption()).toHaveTextContent('Уровень 1 · Первый контакт');
    fireEvent.blur(station(/Уровень 1/));
    expect(caption()).toHaveTextContent('Уровень 5 · Большой день');

    const final = station(/Финал/).closest('li');
    if (!final) throw new Error('станция «Финал» не найдена');
    fireEvent.mouseEnter(final);
    expect(caption()).toHaveTextContent('Финал');
    fireEvent.mouseLeave(final);
    expect(caption()).toHaveTextContent('Уровень 5 · Большой день');
  });

  it('герой стоит у текущей станции; с from идёт от неё', () => {
    const { container, rerender } = renderMap();
    const hero = () => container.querySelector<HTMLElement>('.route__hero');
    expect(hero()?.querySelector('[data-asset="hero-2"]')).not.toBeNull();
    expect(hero()?.dataset.walk).toBe('false');
    const level5X = hero()?.style.getPropertyValue('--x');

    rerender(<RouteMap stations={mvpStations()} look={1} from="level1" onSelect={vi.fn()} />);
    expect(hero()?.dataset.walk).toBe('true');
    expect(hero()?.style.getPropertyValue('--x')).toBe(level5X);
    expect(Number(hero()?.style.getPropertyValue('--from'))).toBeLessThan(Number(level5X));
    expect(hero()?.style.getPropertyValue('--walk-steps')).not.toBe('1');
  });

  it('при reduced motion герой сразу на месте', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('reduce'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    try {
      const { container } = renderMap({ from: 'level1' });
      expect(container.querySelector<HTMLElement>('.route__hero')?.dataset.walk).toBe('false');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
