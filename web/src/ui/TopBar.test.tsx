import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ui } from '@/data/ui';
import { TopBar, type TopBarProps } from './TopBar';

function renderBar(props: Partial<TopBarProps> = {}) {
  const onPause = vi.fn();
  const onToggleSound = vi.fn();
  render(
    <TopBar
      title="Охота за вакансиями"
      soundOn
      onPause={onPause}
      onToggleSound={onToggleSound}
      {...props}
    />,
  );
  return { onPause, onToggleSound };
}

describe('TopBar', () => {
  it('уровень: «Уровень N из M · Название»', () => {
    renderBar({ level: { current: 3, total: 5 } });
    expect(screen.getByText('Уровень 3 из 5 · Охота за вакансиями')).toBeInTheDocument();
  });

  it('этап без уровня: только название', () => {
    renderBar({ title: 'Познай себя' });
    expect(screen.getByText('Познай себя')).toBeInTheDocument();
  });

  it('звёзды: доступное имя и 3 значка', () => {
    renderBar({ stars: 2 });
    const stars = screen.getByRole('img', { name: ui.topBar.stars(2, 3) });
    expect(stars.querySelectorAll('svg')).toHaveLength(3);
    expect(stars.querySelectorAll('.topbar__star--on')).toHaveLength(2);
  });

  it('звёзды за пределами 0–3 обрезаются', () => {
    renderBar({ stars: 7 });
    expect(screen.getByRole('img', { name: ui.topBar.stars(3, 3) })).toBeInTheDocument();
  });

  it('без stars звёзд нет', () => {
    renderBar();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('кнопки «пауза» и «звук» вызывают колбэки', () => {
    const { onPause, onToggleSound } = renderBar();

    fireEvent.click(screen.getByRole('button', { name: ui.topBar.pause }));
    expect(onPause).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: ui.topBar.sound }));
    expect(onToggleSound).toHaveBeenCalledTimes(1);
  });

  it('«звук» — кнопка-переключатель с aria-pressed', () => {
    renderBar({ soundOn: false });
    expect(screen.getByRole('button', { name: ui.topBar.sound })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('без soundOn и onToggleSound кнопки «звук» нет (в игре звука нет)', () => {
    render(<TopBar title="Карта" onPause={vi.fn()} onHelp={vi.fn()} />);
    expect(screen.queryByRole('button', { name: ui.topBar.sound })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      ui.topBar.pause,
      ui.topBar.help,
    ]);
  });

  it('без onHelp кнопки «?» нет, остальные кнопки на месте', () => {
    renderBar();
    expect(screen.queryByRole('button', { name: ui.topBar.help })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('с onHelp кнопка «?» справа, после паузы и звука, вызывает колбэк', () => {
    const onHelp = vi.fn();
    renderBar({ onHelp });
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      ui.topBar.pause,
      ui.topBar.sound,
      ui.topBar.help,
    ]);

    fireEvent.click(screen.getByRole('button', { name: ui.topBar.help }));
    expect(onHelp).toHaveBeenCalledTimes(1);
  });
});
