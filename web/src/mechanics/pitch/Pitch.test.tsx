import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiPortContext, offlineAiPort, type AiPort, type AiTextRequest } from '@/ai/port';
import { uiControls } from '@/data/uiControls';
import { uiScreens } from '@/data/uiScreens';
import { GameScreen } from '@/engine/GameScreen';
import { LevelRunner } from '@/engine/LevelRunner';
import { levelsOpen, storageWith } from '@/engine/testing';
import { dialogSays, ProgressProbe, progressSpy, stubReducedMotion } from '@/engine/testingDom';
import { mechanicStep, type LevelDef } from '@/engine/types';
import { HR_RULE } from '@/logic/stars';
import { ProgressProvider } from '@/state';
import { Pitch, type PitchConfig } from './Pitch';

const config: PitchConfig = {
  scene: {
    bg: 'bg-elevator',
    actors: [{ who: 'hero', sprite: 'hero-1', x: 0.4 }],
  },
  seconds: 10,
  floors: [1, 6],
  minWords: 5,
  maxChars: 300,
  texts: {
    placeholder: 'Кто ты',
    tooShort: 'Мало слов.',
    floor: (n) => `Этаж ${String(n)}`,
    hint: 'Подсказка',
    sent: 'Советник читает.',
    timeUp: 'Время вышло.',
  },
  feedback: ({ text }) => ({
    type: 'pitch_feedback',
    data: { pitch: text },
    fallback: () => `Отзыв на: ${text}`,
  }),
  hint: ({ text }) => ({
    type: 'hint',
    data: { step: 'pitch', draft: text },
    fallback: () => `Подсказка к: ${text}`,
  }),
};

const level: LevelDef = {
  id: 'level5',
  intro: [],
  parts: [
    {
      id: 'elevator',
      scene: config.scene,
      steps: [mechanicStep({ id: 'pitch', prompt: 'Расскажи о себе.', component: Pitch, config })],
    },
  ],
  stars: HR_RULE,
  result: { advisor: { 1: 'Один.', 2: 'Два.', 3: 'Три.' } },
};

/** Порт без сети, который запоминает запросы и отвечает заготовкой через `ms`. */
function recordingPort(ms = 0): { port: AiPort; asked: AiTextRequest[] } {
  const asked: AiTextRequest[] = [];
  const later = () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  return {
    asked,
    port: {
      text: async (request) => {
        asked.push(request);
        await later();
        return offlineAiPort.text(request);
      },
      json: (request) => offlineAiPort.json(request),
    },
  };
}

function play(port: AiPort = offlineAiPort) {
  const { seen, now } = progressSpy();
  render(
    <ProgressProvider storage={storageWith(levelsOpen('mech'))}>
      <AiPortContext.Provider value={port}>
        <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
          <LevelRunner def={level} company="«Тест»" onDone={vi.fn()} />
          <ProgressProbe onProgress={seen} />
        </GameScreen>
      </AiPortContext.Provider>
    </ProgressProvider>,
  );
  fireEvent.click(screen.getByRole('dialog', { name: /Уровень 5/ }));
  return now;
}

const field = () => screen.getByRole('textbox', { name: 'Расскажи о себе.' });
const board = () => screen.getByRole('timer');
const type = (text: string) => {
  fireEvent.change(field(), { target: { value: text } });
};
const seconds = async (n: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(n * 1000);
  });
};
const advisorPanel = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });

describe('Pitch: таймер на fake timers', () => {
  beforeEach(() => {
    stubReducedMotion();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('время идёт с первой буквы, этаж растёт, по концу времени уходит то, что успел', async () => {
    const { port, asked } = recordingPort(500);
    const progressNow = play(port);
    expect(within(board()).getByText('0:10')).toBeInTheDocument();

    // Пока игрок не начал печатать, время стоит.
    await seconds(20);
    expect(within(board()).getByText('0:10')).toBeInTheDocument();
    expect(within(board()).getByText('Этаж 1')).toBeInTheDocument();

    type('Меня');
    await seconds(4);
    expect(within(board()).getByText('0:06')).toBeInTheDocument();
    expect(within(board()).getByText('Этаж 3')).toBeInTheDocument();

    type('Меня зовут Аня');
    await seconds(6);
    expect(within(board()).getByText('0:00')).toBeInTheDocument();
    expect(within(board()).getByText('Этаж 6')).toBeInTheDocument();
    expect(asked.map((r) => r.type)).toEqual(['pitch_feedback']);
    expect(asked[0]?.data).toEqual({ pitch: 'Меня зовут Аня' });
    expect(dialogSays()).toContain('Время вышло.');
    expect(field()).toHaveAttribute('aria-disabled', 'true');

    await seconds(1);
    expect(advisorPanel()).toHaveTextContent('Отзыв на: Меня зовут Аня');

    // Питч очков не даёт; уровень из одного питча пройден, текст сохранён.
    expect(progressNow().levels.level5).toMatchObject({
      score: 0,
      max: 0,
      answers: { pitch: 'Меня зовут Аня' },
    });
  });

  it('«Отправить» раньше времени: не меньше minWords, таймер останавливается', async () => {
    const { port, asked } = recordingPort();
    play(port);
    type('Привет');
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    expect(screen.getByText('Мало слов.')).toBeInTheDocument();
    expect(asked).toEqual([]);

    await seconds(3);
    type('Меня зовут Аня, учусь на инженера');
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    await seconds(0);
    expect(asked[0]?.data).toEqual({ pitch: 'Меня зовут Аня, учусь на инженера' });
    expect(advisorPanel()).toHaveTextContent('Отзыв на: Меня зовут Аня, учусь на инженера');
    expect(dialogSays()).not.toContain('Время вышло.');
  });

  it('пока открыто окно поверх экрана (пауза, советник окном), время стоит', async () => {
    play();
    type('Меня');
    const modal = document.createElement('div');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
    await seconds(5);
    expect(within(board()).getByText('0:10')).toBeInTheDocument();
    modal.remove();
    await seconds(2);
    expect(within(board()).getByText('0:08')).toBeInTheDocument();
  });

  it('«Подсказка» — запрос с черновиком, ответ у советника; после отправки кнопка недоступна', async () => {
    const { port, asked } = recordingPort();
    play(port);
    type('Я люблю');
    fireEvent.click(screen.getByRole('button', { name: 'Подсказка' }));
    await seconds(0);
    expect(asked[0]).toMatchObject({ type: 'hint', data: { step: 'pitch', draft: 'Я люблю' } });
    expect(advisorPanel()).toHaveTextContent('Подсказка к: Я люблю');

    type('Я люблю считать и чертить детали');
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    expect(screen.getByRole('button', { name: 'Подсказка' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
