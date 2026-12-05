import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stageName } from '@/data/stages';
import { ui } from '@/data/ui';
import { uiGame } from '@/data/uiGame';
import { dialogSays, stubReducedMotion } from '@/engine/testingDom';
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

  it('игра: заголовок страницы, TopBar этапа и экран «Старта» (в dev — заглушка)', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: ui.title })).toBeInTheDocument();
    expect(screen.getByText(stageName('start'))).toBeInTheDocument();
    expect(dialogSays()).toBe(uiGame.stub.text(stageName('start')));
  });
});
