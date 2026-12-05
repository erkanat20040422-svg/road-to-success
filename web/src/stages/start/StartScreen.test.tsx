import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startScreen as t } from '@/data/screens/start';
import { stageName } from '@/data/stages';
import { uiControls } from '@/data/uiControls';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { memoryStorage } from '@/engine/testing';
import {
  dialogSays,
  enter,
  option,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import { Game } from '@/app/Game';
import { ProgressProvider } from '@/state';

function renderStart() {
  const { seen, now } = progressSpy();
  render(
    <ProgressProvider storage={memoryStorage()}>
      <Game levels={{}} />
      <ProgressProbe onProgress={seen} />
    </ProgressProvider>,
  );
  return { progressNow: now };
}

const onMap = () => screen.queryByRole('group', { name: uiScreens.route.label }) !== null;
const startButton = () =>
  screen.queryByRole('button', { name: (name) => name.endsWith(t.ready.start) });

/** Листать диалог (▼ мышью или Enter), пока реплика не сменится. */
function nextLine(by: 'mouse' | 'keys') {
  const before = dialogSays();
  for (let i = 0; i < 10 && dialogSays() === before; i++) {
    if (by === 'keys') enter();
    else {
      const next = document.querySelector<HTMLElement>('.gs-dialog .pt__next');
      if (!next) throw new Error('no ▼ in dialog');
      fireEvent.click(next);
    }
  }
}

function expectTerms(by: 'mouse' | 'keys') {
  expect(dialogSays()).toBe(t.intro);
  t.terms.items.forEach((item, i) => {
    nextLine(by);
    expect(dialogSays()).toBe(
      uiControls.dialog.said(t.terms.title, t.terms.item(i + 1, t.terms.items.length, item)),
    );
  });
  nextLine(by);
  expect(dialogSays()).toBe(t.consent.prompt);
}

describe('Старт', () => {
  beforeEach(() => {
    stubReducedMotion();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('мышью: внешность → условия → согласие → «Начать игру» → карта', () => {
    const { progressNow } = renderStart();
    expect(dialogSays()).toBe(t.look.prompt);
    expect(document.querySelectorAll('.gs-scene .scene__actor')).toHaveLength(4);

    fireEvent.click(option(t.look.option(3)));
    expect(progressNow().hero.look).toBe(2);
    expect(document.querySelectorAll('.gs-scene .scene__actor')).toHaveLength(1);

    expectTerms('mouse');
    // Без согласия кнопки «Начать игру» нет.
    expect(startButton()).toBeNull();
    expect(progressNow().consent).toBe(false);

    fireEvent.click(option(t.consent.agree));
    expect(progressNow().consent).toBe(true);
    expect(dialogSays()).toBe(t.ready.prompt);
    fireEvent.click(option(t.ready.start));

    expect(onMap()).toBe(true);
    expect(dialogSays()).toBe(uiGame.map.next(stageName('self')));
  });

  it('«Прочитать условия ещё раз» возвращает к вступлению, согласия нет', () => {
    const { progressNow } = renderStart();
    fireEvent.click(option(t.look.option(1)));
    expectTerms('mouse');
    fireEvent.click(option(t.consent.reread));
    expect(dialogSays()).toBe(t.intro);
    expect(progressNow().consent).toBe(false);
  });

  it('клавиатурой: цифра — внешность, Enter — условия, 1 — согласие, 1 — «Начать игру»', () => {
    const { progressNow } = renderStart();
    fireEvent.keyDown(document.body, { key: '4' });
    expect(progressNow().hero.look).toBe(3);

    expectTerms('keys');
    fireEvent.keyDown(document.body, { key: '1' });
    expect(progressNow().consent).toBe(true);
    fireEvent.keyDown(document.body, { key: '1' });
    expect(onMap()).toBe(true);
  });
});
