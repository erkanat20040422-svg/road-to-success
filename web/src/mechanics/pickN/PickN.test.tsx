import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiPortContext, offlineAiPort } from '@/ai/port';
import type { PickOption } from '@/data/clusters/types';
import { uiScreens } from '@/data/uiScreens';
import { GameScreen } from '@/engine/GameScreen';
import { LevelRunner } from '@/engine/LevelRunner';
import { levelsOpen, storageWith } from '@/engine/testing';
import { option, ProgressProbe, progressSpy, stubReducedMotion } from '@/engine/testingDom';
import { mechanicStep, type LevelDef } from '@/engine/types';
import { RATIO_RULE } from '@/logic/stars';
import { ProgressProvider } from '@/state';
import { PickN, type PickNConfig } from './PickN';

// Механика с чужими данными — как её возьмёт уровень 2 (T-20): 3 вопроса из 5.
const questions: PickOption[] = [
  { text: 'Каким был ваш первый год?', good: true, feedback: 'Хороший вопрос о старте.' },
  { text: 'Сколько вы получаете?', good: false, feedback: 'О деньгах лично не спрашивают.' },
  { text: 'Что важно уметь новичку?', good: true, feedback: 'Полезно: узнаешь о навыках.' },
  { text: 'Как вы нашли эту работу?', good: true, feedback: 'Узнаешь путь в профессию.' },
  { text: 'Возьмёте меня к себе?', good: false, feedback: 'Просить работу рано.' },
];

const config: PickNConfig = {
  n: 3,
  options: questions,
  counter: (picked, n) => `Выбрано: ${String(picked)} из ${String(n)}.`,
  done: 'Готово',
  feedback: (text, why) => `«${text}» — ${why}`,
};

const level: LevelDef = {
  id: 'level2',
  intro: [],
  parts: [
    {
      id: 'cafe',
      scene: { bg: 'bg-cafe', actors: [{ who: 'hero', sprite: 'hero-1', x: 0.3 }] },
      steps: [
        mechanicStep({
          id: 'questions',
          prompt: 'Выбери 3 вопроса специалисту.',
          component: PickN,
          config,
        }),
      ],
    },
  ],
  stars: RATIO_RULE,
  result: { advisor: { 1: 'Один.', 2: 'Два.', 3: 'Три.' } },
};

function play() {
  const { seen, now } = progressSpy();
  render(
    <ProgressProvider storage={storageWith(levelsOpen('mech'))}>
      <AiPortContext.Provider value={offlineAiPort}>
        <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
          <LevelRunner def={level} company="«Тест»" onDone={vi.fn()} />
          <ProgressProbe onProgress={seen} />
        </GameScreen>
      </AiPortContext.Provider>
    </ProgressProvider>,
  );
  fireEvent.click(screen.getByRole('dialog', { name: /Уровень 2/ }));
  return now;
}

const done = () => screen.getByRole('button', { name: 'Готово' });
const pressed = (text: string) => option(text).getAttribute('aria-pressed');

describe('PickN', () => {
  beforeEach(() => {
    stubReducedMotion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('выбор, отмена, «Готово» при n выбранных, счёт удачных и фидбек советника', () => {
    const progressNow = play();
    expect(
      screen.getByRole('group', { name: 'Выбери 3 вопроса специалисту. Выбрано: 0 из 3.' }),
    ).toBeInTheDocument();
    expect(done()).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(option('Каким был ваш первый год?'));
    fireEvent.click(option('Сколько вы получаете?'));
    expect(pressed('Каким был ваш первый год?')).toBe('true');
    expect(screen.getByRole('group', { name: /Выбрано: 2 из 3\./ })).toBeInTheDocument();

    // Отмена: повторный клик снимает выбор.
    fireEvent.click(option('Каким был ваш первый год?'));
    expect(pressed('Каким был ваш первый год?')).toBe('false');

    fireEvent.click(option('Что важно уметь новичку?'));
    fireEvent.click(option('Как вы нашли эту работу?'));
    // Выбрано 3 — четвёртый не добавляется.
    fireEvent.click(option('Возьмёте меня к себе?'));
    expect(pressed('Возьмёте меня к себе?')).toBe('false');
    expect(done()).not.toHaveAttribute('aria-disabled');

    fireEvent.click(done());
    const panel = screen.getByRole('complementary', { name: uiScreens.advisor.name });
    expect(
      within(panel).getByText('«Сколько вы получаете?» — О деньгах лично не спрашивают.'),
    ).toBeInTheDocument();

    // 2 удачных из 3 → 0,67 → 2★; ответы — тексты по порядку выбора.
    expect(progressNow().levels.level2).toMatchObject({
      stars: 2,
      score: 2,
      max: 3,
      answers: {
        questions: [
          'Сколько вы получаете?',
          'Что важно уметь новичку?',
          'Как вы нашли эту работу?',
        ],
      },
    });
  });

  it('клавиатура: цифры выбирают и снимают, после n-го выбора фокус на «Готово»', () => {
    const progressNow = play();
    fireEvent.keyDown(document.body, { key: '1' });
    fireEvent.keyDown(document.body, { key: '1' });
    expect(pressed('Каким был ваш первый год?')).toBe('false');

    act(() => {
      option('Что важно уметь новичку?').focus();
    });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Enter' });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
    expect(option('Как вы нашли эту работу?')).toHaveFocus();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: ' ' });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: '1' });
    expect(done()).toHaveFocus();

    fireEvent.click(done());
    expect(progressNow().levels.level2).toMatchObject({ stars: 3, score: 3, max: 3 });
  });

  it('фокус ни на чём: n-я цифра переводит фокус на «Готово», Enter подтверждает', () => {
    const progressNow = play();
    act(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    expect(document.activeElement).toBe(document.body);
    for (const key of ['1', '3', '4']) fireEvent.keyDown(document.body, { key });
    expect(done()).toHaveFocus();
    // Enter на кнопке вне группы — обычное нажатие кнопки (как в браузере), не хоткей группы.
    fireEvent.keyDown(done(), { key: 'Enter' });
    fireEvent.click(done());
    expect(progressNow().levels.level2).toMatchObject({ score: 3, max: 3 });
  });

  it('«Готово» до n выбранных ничего не делает', () => {
    const progressNow = play();
    fireEvent.click(option('Каким был ваш первый год?'));
    fireEvent.click(done());
    expect(progressNow().levels.level2?.stars).toBe(0);
    expect(screen.getByRole('group', { name: /Выбрано: 1 из 3\./ })).toBeInTheDocument();
  });
});
