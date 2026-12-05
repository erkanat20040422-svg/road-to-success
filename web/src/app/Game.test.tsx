import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stageName } from '@/data/stages';
import { HINTS } from '@/data/hints';
import { ui } from '@/data/ui';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { RATIO_RULE } from '@/logic/stars';
import type { LevelDef } from '@/engine/types';
import { levelsOpen, memoryStorage, storageWith } from '@/engine/testing';
import {
  dialogSays,
  enter,
  option,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import { ProgressProvider, STAGE_ORDER, type Progress, type StageId } from '@/state';
import { Game, type GameProps } from './Game';

/** Уровень из одной реплики: проверять переходы, а не шаги. */
const tinyLevel: LevelDef = {
  id: 'level1',
  intro: [],
  parts: [
    {
      id: 'only',
      scene: { bg: 'bg-desk-phone', actors: [{ who: 'hero', sprite: 'hero-1', x: 0.5 }] },
      steps: [{ kind: 'line', speaker: 'narrator', text: 'Единственная реплика.' }],
    },
  ],
  stars: RATIO_RULE,
  result: { advisor: { 1: 'Итог: одна звезда.', 2: 'Итог: две.', 3: 'Итог: три.' } },
};

function renderGame(progress: Progress | null, props: GameProps = {}) {
  const { seen, now } = progressSpy();
  render(
    <ProgressProvider storage={progress ? storageWith(progress) : memoryStorage()}>
      {/* Реестры по умолчанию пустые: тесты не зависят от экранов и уровней игры. */}
      <Game stages={{}} levels={{}} {...props} />
      <ProgressProbe onProgress={seen} />
    </ProgressProvider>,
  );
  return { progressNow: now };
}

function stationStatus(stage: StageId): string | undefined {
  const tile = document.querySelector(`[data-stage="${stage}"]`);
  return tile?.closest('li')?.getAttribute('data-status') ?? undefined;
}

const onMap = () => screen.queryByRole('group', { name: uiScreens.route.label }) !== null;

describe('Game: переходы', () => {
  beforeEach(() => {
    stubReducedMotion();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('dev: все этапы-заглушки проходятся от старта до финала, карта показывает пройденное', () => {
    const { progressNow } = renderGame(null, { dev: true });
    // «Старт» карту перед собой не показывает.
    expect(onMap()).toBe(false);
    expect(dialogSays()).toBe(uiGame.stub.text(stageName('start')));

    const route = STAGE_ORDER.filter((s) => s !== 'start');
    let prev: StageId = 'start';
    for (const stage of route) {
      fireEvent.click(option(uiGame.stub.next));
      expect(onMap()).toBe(true);
      if (prev !== 'start') expect(stationStatus(prev)).toBe('done');
      expect(stationStatus(stage)).toBe('current');
      expect(dialogSays()).toBe(uiGame.map.next(stageName(stage)));
      fireEvent.click(option(uiGame.map.go));
      expect(progressNow().stage).toBe(stage);
      expect(dialogSays()).toBe(uiGame.stub.text(stageName(stage)));
      prev = stage;
    }

    expect(progressNow().stage).toBe('final');
    expect(progressNow().plan?.result).toBeDefined();
    for (const level of ['level1', 'level2', 'level3', 'level4', 'level5'] as const) {
      expect(progressNow().levels[level]?.done).toBe(true);
    }
  });

  it('итог уровня → карта → выбор уровня → заставка → уровень', () => {
    const { progressNow } = renderGame(levelsOpen('journ'), {
      dev: true,
      levels: { level1: tinyLevel },
    });
    // Игрок закрыл игру после «Выбора профессии»: вход — карта, следующая станция — уровень 1.
    expect(onMap()).toBe(true);
    expect(dialogSays()).toBe(uiGame.map.next(stageName('level1')));
    fireEvent.click(option(uiGame.map.go));

    const intro = screen.getByRole('dialog', { name: /Уровень 1/ });
    fireEvent.click(intro);
    expect(dialogSays()).toBe('Единственная реплика.');
    enter();

    // Очков на уровне нет (max 0) — доля 1, три звезды.
    expect(dialogSays()).toContain('Итог: три.');
    fireEvent.click(option(uiGame.result.next));
    expect(onMap()).toBe(true);
    expect(stationStatus('level1')).toBe('done');
    expect(progressNow().levels.level1?.done).toBe(true);

    // Переиграть пройденный уровень: выбрать его на карте.
    fireEvent.click(screen.getByRole('button', { name: /^Уровень 1/ }));
    expect(screen.getByRole('dialog', { name: /Уровень 1/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('dialog', { name: /Уровень 1/ }));
    expect(dialogSays()).toBe('Единственная реплика.');
  });

  it('пауза: «Карта» — карта; «Начать заново» — «Старт» с чистым прогрессом', () => {
    const { progressNow } = renderGame(levelsOpen('journ'), {
      dev: true,
      levels: { level1: tinyLevel },
    });
    fireEvent.click(option(uiGame.map.go));
    fireEvent.click(screen.getByRole('dialog', { name: /Уровень 1/ }));

    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: uiScreens.pause.map }));
    expect(onMap()).toBe(true);
    expect(screen.queryByRole('dialog', { name: uiScreens.pause.title })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: ui.topBar.pause }));
    const pause = screen.getByRole('dialog', { name: uiScreens.pause.title });
    fireEvent.click(within(pause).getByRole('button', { name: uiScreens.pause.restart }));
    fireEvent.click(screen.getByRole('button', { name: uiScreens.pause.confirmYes }));
    expect(onMap()).toBe(false);
    expect(dialogSays()).toBe(uiGame.stub.text(stageName('start')));
    expect(progressNow().professionId).toBeUndefined();
  });

  it('«?» без подсказки шага — подсказка этапа', () => {
    renderGame(null, { dev: true });
    fireEvent.click(screen.getByRole('button', { name: ui.topBar.help }));
    expect(
      within(screen.getByRole('complementary', { name: uiScreens.advisor.name })).getByText(
        HINTS.start,
      ),
    ).toBeInTheDocument();
  });

  it('звука нет: ни кнопки в TopBar, ни пункта в паузе', () => {
    renderGame(null, { dev: true });
    expect(screen.queryByRole('button', { name: ui.topBar.sound })).toBeNull();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    const pause = screen.getByRole('dialog', { name: uiScreens.pause.title });
    expect(
      within(pause)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([uiScreens.pause.resume, uiScreens.pause.map, uiScreens.pause.restart]);
  });
});
