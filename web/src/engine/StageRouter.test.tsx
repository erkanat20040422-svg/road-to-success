import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoLevel } from '../../dev/level.data';
import { stageName } from '@/data/stages';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { companyName } from '@/logic/cluster';
import { implementedStages, type StageProps } from '@/stages/registry';
import { ProgressProvider, type Progress } from '@/state';
import { GameScreen } from './GameScreen';
import { initialView, StageRouter, type GameView, type StageRouterProps } from './StageRouter';
import { levelsOpen, memoryStorage, progressAfter, storageWith } from './testing';
import { dialogSays, option, ProgressProbe, progressSpy, stubReducedMotion } from './testingDom';
import { Zone } from './Zones';

type Extra = Pick<StageRouterProps, 'stages' | 'levels' | 'dev'>;

function renderRouter(progress: Progress | null, extra: Extra = {}, start?: GameView) {
  const { seen, now } = progressSpy();
  const views = vi.fn<(view: GameView) => void>();
  function Harness() {
    const [view, setView] = useState<GameView>(start ?? { kind: 'stage' });
    return (
      <StageRouter
        // Реестры по умолчанию пустые: тесты не зависят от экранов и уровней игры.
        stages={{}}
        levels={{}}
        view={view}
        onView={(next) => {
          views(next);
          setView(next);
        }}
        {...extra}
      />
    );
  }
  render(
    <ProgressProvider storage={progress ? storageWith(progress) : memoryStorage()}>
      <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
        <Harness />
        <ProgressProbe onProgress={seen} />
      </GameScreen>
    </ProgressProvider>,
  );
  return { views, progressNow: now };
}

function FakeSelf({ onDone }: StageProps) {
  return (
    <Zone name="dialog">
      <button type="button" onClick={onDone}>
        экран теста
      </button>
    </Zone>
  );
}

const topTitle = () => document.querySelector('.gs-top')?.textContent ?? '';

describe('StageRouter', () => {
  beforeEach(() => {
    stubReducedMotion();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('показывает этап progress.stage: без экрана — заглушка с названием этапа (dev)', () => {
    const progress = progressAfter([
      { type: 'setConsent', consent: true },
      { type: 'goToStage', stage: 'self' },
    ]);
    renderRouter(progress, { dev: true });
    expect(dialogSays()).toBe(uiGame.stub.text(stageName('self')));
    expect(topTitle()).toContain(stageName('self'));
    expect(screen.getByText(uiGame.stub.title)).toBeInTheDocument();
  });

  it('экран из реестра этапов; onDone → карта от этого этапа', () => {
    const progress = progressAfter([
      { type: 'setConsent', consent: true },
      { type: 'goToStage', stage: 'self' },
    ]);
    const { views } = renderRouter(progress, { dev: true, stages: { self: FakeSelf } });
    fireEvent.click(screen.getByRole('button', { name: 'экран теста' }));
    expect(views).toHaveBeenLastCalledWith({ kind: 'map', from: 'self' });
    expect(screen.getByRole('group', { name: /Карта маршрута/ })).toBeInTheDocument();
  });

  it('уровень из реестра уровней играет LevelRunner: с карты — заставка уровня', () => {
    renderRouter(
      levelsOpen('journ'),
      { dev: true, levels: { level1: demoLevel } },
      { kind: 'map' },
    );
    fireEvent.click(screen.getByRole('button', { name: /^Уровень 1/ }));
    expect(screen.getByRole('dialog', { name: /Уровень 1/ })).toBeInTheDocument();
  });

  it('{company} по умолчанию — компания кластера профессии игрока', () => {
    renderRouter(
      levelsOpen('journ'),
      { dev: true, levels: { level1: demoLevel } },
      { kind: 'map' },
    );
    fireEvent.click(screen.getByRole('button', { name: /^Уровень 1/ }));
    fireEvent.click(screen.getByRole('dialog', { name: /Уровень 1/ }));
    const advisor = screen.getByRole('complementary', { name: uiScreens.advisor.name });
    fireEvent.click(within(advisor).getByRole('button', { name: uiScreens.advisor.ok }));
    expect(dialogSays()).toContain(`Компания «${companyName('journ') ?? ''}», слушаю вас.`);
  });

  it('заглушка: «Дальше» отмечает этап пройденным и ведёт на карту', () => {
    const { progressNow, views } = renderRouter(null, { dev: true });
    expect(dialogSays()).toBe(uiGame.stub.text(stageName('start')));
    fireEvent.click(option(uiGame.stub.next));
    expect(progressNow().consent).toBe(true);
    // Со «Старта» герой выходит на карту без станции «откуда»: «Старта» на карте нет.
    expect(views).toHaveBeenLastCalledWith({ kind: 'map', from: undefined });
    expect(dialogSays()).toBe(uiGame.map.next(stageName('self')));
  });

  it('прод: заглушек нет — этап без экрана ведёт на карту, где всё «скоро»', () => {
    renderRouter(null, { dev: false, levels: {} });
    expect(screen.queryByText(uiGame.stub.title)).toBeNull();
    expect(dialogSays()).toBe(uiGame.map.none);
    expect(screen.queryByRole('button', { name: uiGame.map.go })).toBeNull();
    expect(topTitle()).toContain(uiGame.map.title);
  });
});

describe('реестры и вход', () => {
  it('IMPLEMENTED считается из реестров', () => {
    expect(implementedStages({}, {})).toEqual([]);
    expect(implementedStages({ self: FakeSelf, level1: FakeSelf }, { level5: demoLevel })).toEqual([
      'self',
      'level5',
    ]);
    expect(implementedStages({}, { level1: demoLevel, plan: demoLevel })).toEqual(['level1']);
  });

  it('вход: этап не пройден — экран этапа, пройден — карта от него', () => {
    expect(initialView(progressAfter([]))).toEqual({ kind: 'stage' });
    expect(initialView(progressAfter([{ type: 'setConsent', consent: true }]))).toEqual({
      kind: 'map',
      from: undefined,
    });
    const levelDone = progressAfter(
      [
        { type: 'startLevel', level: 'level1' },
        { type: 'completeLevel', level: 'level1', stars: 2, score: 1, max: 2, answers: {} },
      ],
      levelsOpen(),
    );
    expect(initialView(levelDone)).toEqual({ kind: 'map', from: 'level1' });
    expect(
      initialView(progressAfter([{ type: 'startLevel', level: 'level2' }], levelsOpen())),
    ).toEqual({ kind: 'stage' });
  });
});
