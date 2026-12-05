import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiPortContext, offlineAiPort } from '@/ai/port';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { GameScreen } from '@/engine/GameScreen';
import { LevelRunner } from '@/engine/LevelRunner';
import { readyForLevels, storageWith } from '@/engine/testing';
import {
  dialogSays,
  enter,
  option,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import { companyName } from '@/logic/cluster';
import { tpl, tplVars } from '@/logic/tpl';
import { assembleLetter } from '@/mechanics/letter/letter';
import { ProgressProvider } from '@/state';
import { LETTER, LETTER_FEEDBACK, letterFallback, level1 } from './level1';

const COMPANY = companyName('mech') ?? '';
const vars = tplVars('Инженер-механик', COMPANY);
const expand = (text: string) => tpl(text, vars);

function renderLevel() {
  const onDone = vi.fn();
  const { seen, now } = progressSpy();
  render(
    <ProgressProvider storage={storageWith(readyForLevels('mech'))}>
      <AiPortContext.Provider value={offlineAiPort}>
        <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
          <LevelRunner def={level1} company={COMPANY} onDone={onDone} />
          <ProgressProbe onProgress={seen} />
        </GameScreen>
      </AiPortContext.Provider>
    </ProgressProvider>,
  );
  return { onDone, progressNow: now };
}

const advisorPanel = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });
const sheet = () => screen.getByRole('region', { name: LETTER.title });

/** Строки переносит код: в тексте DOM нет пробелов на месте переносов. */
const squash = (text: string) => text.replace(/\s+/g, '');
const sheetText = () => squash(sheet().textContent);

/** Выбор варианта в группе с подписью `prompt`. */
function choose(prompt: string, text: string) {
  expect(dialogSays()).toContain(prompt);
  const group = screen.getByRole('group', { name: (name) => squash(name) === squash(prompt) });
  fireEvent.click(option(expand(text), within(group)));
}

/** Вариант шага звонка по номеру: текст из данных. */
function callOption(stepId: string, index: number): string {
  const step = level1.parts[0]?.steps.find((s) => s.id === stepId);
  if (step?.kind !== 'choice') throw new Error(stepId);
  return step.options[index]?.text ?? '';
}

function playCall(picks: Record<'greet' | 'goal' | 'ask' | 'next', number>) {
  fireEvent.click(screen.getByRole('dialog', { name: /Уровень 1/ }));
  fireEvent.click(within(advisorPanel()).getByRole('button', { name: uiScreens.advisor.ok }));
  expect(dialogSays()).toContain(`${COMPANY}, добрый день! Слушаю вас.`);
  enter();
  const prompts = {
    greet: 'Поздоровайся и представься.',
    goal: 'Скажи, зачем звонишь.',
    ask: 'Попроси соединить с нужным человеком.',
    next: 'Анна Сергеевна сейчас на встрече. Что ей передать?',
  };
  for (const id of ['greet', 'goal', 'ask', 'next'] as const) {
    choose(prompts[id], callOption(id, picks[id]));
    expect(dialogSays()).toContain('Секретарь');
    enter();
  }
}

/** Письмо: блоки по слотам, на сцене письмо растёт. Отправить — «дальше» (enter) после. */
function playLetter(picks: readonly number[]) {
  expect(dialogSays()).toContain('Собери деловое письмо из пяти блоков.');
  enter();
  expect(sheetText()).toContain('[Обращение]');
  LETTER.slots.forEach((slot, i) => {
    const text = slot.options[picks[i] ?? 0]?.text ?? '';
    choose(slot.prompt, text);
    const placed = assembleLetter(LETTER, picks.slice(0, i + 1), expand)[slot.slot] ?? '';
    if (placed !== '') expect(sheetText()).toContain(squash(placed));
  });
  expect(dialogSays()).toContain(LETTER.ready);
  expect(sheetText()).not.toContain('[');
}

const correct = LETTER.slots.map((slot) => slot.options.findIndex((o) => o.correct));
const CALL_RIGHT = { greet: 1, goal: 2, ask: 0, next: 1 };

describe('уровень 1 на офлайн-порту', () => {
  beforeEach(() => {
    stubReducedMotion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('всё верно: 9 из 9 → 3★, письмо и отзыв в ответах уровня', async () => {
    const { progressNow, onDone } = renderLevel();
    playCall(CALL_RIGHT);
    playLetter(correct);
    enter();

    expect(await within(advisorPanel()).findByText(LETTER_FEEDBACK.allGood)).toBeInTheDocument();
    expect(dialogSays()).toContain(`Письмо отправлено в ${COMPANY}. Первый контакт есть!`);
    enter();

    const state = progressNow().levels.level1;
    expect(state).toMatchObject({ stars: 3, score: 9, max: 9, done: true });
    expect(state?.answers).toMatchObject({
      ...CALL_RIGHT,
      letter: assembleLetter(LETTER, correct, expand),
      feedback: LETTER_FEEDBACK.allGood,
    });
    expect(dialogSays()).toContain(level1.result.advisor[3]);
    fireEvent.click(
      option(uiGame.result.next, within(screen.getByRole('group', { name: uiGame.result.prompt }))),
    );
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('ошибки: советник объясняет, блок встаёт в письмо, 6 из 9 → 2★', async () => {
    const { progressNow } = renderLevel();
    playCall({ ...CALL_RIGHT, greet: 0 });
    expect(within(advisorPanel()).getByText(/так говорят с друзьями/)).toBeInTheDocument();

    const picks = [...correct];
    picks[0] = 0; // без темы
    picks[4] = 0; // kotik2005@
    playLetter(picks);
    expect(within(advisorPanel()).getByText(/kotik2005@ выглядит несерьёзно/)).toBeInTheDocument();
    enter();

    const letter = assembleLetter(LETTER, picks, expand);
    const feedback = letterFallback({ answers: { letter }, tpl: expand });
    expect(await within(advisorPanel()).findByText(feedback)).toBeInTheDocument();
    enter();

    await waitFor(() => {
      expect(progressNow().levels.level1).toMatchObject({ stars: 2, score: 6, max: 9 });
    });
    expect(progressNow().levels.level1?.answers).toMatchObject({
      greet: 0,
      letter: { subject: '', signature: 'С уважением, Алекс, kotik2005@mail.ru' },
    });
  });
});
