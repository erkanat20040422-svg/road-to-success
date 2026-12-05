import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stageName } from '@/data/stages';
import { ui } from '@/data/ui';
import { stubReducedMotion } from '@/engine/testingDom';
import { App } from './App';

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    stubReducedMotion();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  // Реестры игровые: экран «Старта» — свой (T-13) или заглушка. Поведение экранов проверяют
  // их тесты и Game.test.tsx с пустыми реестрами.
  it('игра: заголовок страницы и TopBar этапа «Старт»', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: ui.title })).toBeInTheDocument();
    expect(document.querySelector('.gs-top')?.textContent).toContain(stageName('start'));
  });
});
