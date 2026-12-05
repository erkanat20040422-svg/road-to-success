import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import holland from '../../../../shared/holland.json';
import { Game } from '@/app/Game';
import { selfScreen as t } from '@/data/screens/self';
import { stageName } from '@/data/stages';
import { ui } from '@/data/ui';
import { uiControls } from '@/data/uiControls';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { SELF_HINTS } from '@/data/hints';
import { progressAfter, storageWith } from '@/engine/testing';
import {
  dialogSays,
  enter,
  option,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import { profileNoteFallback } from '@/logic/fallbacks';
import { HOLLAND_TYPES } from '@/logic/holland';
import { ProgressProvider, type RiasecKey } from '@/state';
import { quizKeys } from './quiz';

function renderSelf() {
  const { seen, now } = progressSpy();
  const progress = progressAfter([
    { type: 'setConsent', consent: true },
    { type: 'goToStage', stage: 'self' },
  ]);
  render(
    <ProgressProvider storage={storageWith(progress)}>
      <Game levels={{}} />
      <ProgressProbe onProgress={seen} />
    </ProgressProvider>,
  );
  return { progressNow: now };
}

const onMap = () => screen.queryByRole('group', { name: uiScreens.route.label }) !== null;
const topTitle = () => document.querySelector('.gs-top')?.textContent ?? '';
const advisor = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });

/** Ответ на вопрос `index` кликом по варианту типа `key`. */
function answerByMouse(index: number, key: RiasecKey) {
  const question = holland.questions[index];
  if (!question) throw new Error('no question');
  fireEvent.click(option(question.options[key]));
}

/** Ответ клавишей 1–6: номер ячейки типа `key` в сетке этого вопроса. */
function answerByKey(index: number, key: RiasecKey) {
  fireEvent.keyDown(document.body, { key: String(quizKeys(index).indexOf(key) + 1) });
}

const ANSWERS: RiasecKey[] = ['S', 'S', 'I', 'S', 'A', 'I'];

/** Профиль по ответам ANSWERS: код SI. */
const PROFILE = t.profile.text(
  'SI',
  HOLLAND_TYPES.S.name,
  HOLLAND_TYPES.I.name,
  HOLLAND_TYPES.S.desc,
  HOLLAND_TYPES.I.desc,
);

/** Листать текст профиля мышью (▼), пока он не кончится. */
function readDialog() {
  for (let i = 0; i < 10; i++) {
    const next = document.querySelector<HTMLElement>('.gs-dialog .pt__next');
    if (!next) return;
    fireEvent.click(next);
  }
}

describe('quizKeys: порядок вариантов как в прототипе', () => {
  it('RIASEC, сдвинутый на 2 × номер вопроса', () => {
    expect(quizKeys(0)).toEqual(['R', 'I', 'A', 'S', 'E', 'C']);
    expect(quizKeys(1)).toEqual(['A', 'S', 'E', 'C', 'R', 'I']);
    expect(quizKeys(2)).toEqual(['E', 'C', 'R', 'I', 'A', 'S']);
    expect(quizKeys(3)).toEqual(['R', 'I', 'A', 'S', 'E', 'C']);
  });
});

describe('Познай себя', () => {
  beforeEach(() => {
    stubReducedMotion();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('мышью: тест с «Назад» → профиль, описание от ИИ (заготовка) → «Дальше» → карта', async () => {
    const { progressNow } = renderSelf();
    const total = holland.questions.length;
    expect(topTitle()).toContain(t.quiz.title(stageName('self'), 1, total));
    expect(dialogSays()).toBe(t.quiz.question(1, total, holland.questions[0]?.text ?? ''));
    // На первом вопросе «Назад» нет.
    expect(screen.queryByRole('button', { name: uiControls.quiz.backLabel })).toBeNull();

    answerByMouse(0, 'R');
    expect(topTitle()).toContain(t.quiz.title(stageName('self'), 2, total));
    fireEvent.click(screen.getByRole('button', { name: uiControls.quiz.backLabel }));
    expect(progressNow().holland.answers).toEqual([]);

    ANSWERS.forEach((key, i) => {
      answerByMouse(i, key);
    });
    expect(progressNow().holland.answers).toEqual(ANSWERS);

    // Профиль: код и типы в диалоге, полоски шести типов в сцене, ведущие отмечены.
    expect(dialogSays()).toBe(PROFILE);
    const bars = screen.getByRole('list', { name: t.profile.barsLabel });
    const rows = within(bars).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      `${HOLLAND_TYPES.S.name}3`,
      `${HOLLAND_TYPES.I.name}2`,
      `${HOLLAND_TYPES.A.name}1`,
      `${HOLLAND_TYPES.R.name}0`,
      `${HOLLAND_TYPES.E.name}0`,
      `${HOLLAND_TYPES.C.name}0`,
    ]);
    expect(rows.filter((row) => row.hasAttribute('data-top'))).toHaveLength(2);
    expect(await within(advisor()).findByText(profileNoteFallback(ANSWERS))).toBeInTheDocument();
    // Описание в прогресс не пишется.
    expect(JSON.stringify(progressNow())).not.toContain(profileNoteFallback(ANSWERS));

    // «?» на профиле — подсказка экрана профиля.
    fireEvent.click(screen.getByRole('button', { name: ui.topBar.help }));
    expect(within(advisor()).getByText(SELF_HINTS.profile)).toBeInTheDocument();

    readDialog();
    fireEvent.click(option(t.profile.next));
    expect(onMap()).toBe(true);
    expect(dialogSays()).toBe(uiGame.map.next(stageName('profession')));
  });

  it('«Пройти тест заново» стирает ответы и начинает с первого вопроса', async () => {
    const { progressNow } = renderSelf();
    ANSWERS.forEach((key, i) => {
      answerByMouse(i, key);
    });
    await within(advisor()).findByText(profileNoteFallback(ANSWERS));
    readDialog();
    fireEvent.click(option(t.profile.retake));
    expect(progressNow().holland.answers).toEqual([]);
    // Окно советника со старым описанием закрыто.
    expect(screen.queryByText(profileNoteFallback(ANSWERS))).toBeNull();
    expect(dialogSays()).toBe(
      t.quiz.question(1, holland.questions.length, holland.questions[0]?.text ?? ''),
    );

    // Новый тест — новый профиль и новое описание.
    const again: RiasecKey[] = ['C', 'C', 'C', 'E', 'E', 'R'];
    again.forEach((key, i) => {
      answerByMouse(i, key);
    });
    expect(dialogSays()).toContain('CE');
    expect(await within(advisor()).findByText(profileNoteFallback(again))).toBeInTheDocument();
  });

  it('клавиатурой: 1–6 отвечают, Enter листает профиль, 1 — «Дальше»', async () => {
    const { progressNow } = renderSelf();
    ANSWERS.forEach((key, i) => {
      answerByKey(i, key);
    });
    expect(progressNow().holland.answers).toEqual(ANSWERS);
    await within(advisor()).findByText(profileNoteFallback(ANSWERS));

    // Профиль на несколько страниц: Enter листает, пока не покажется последняя.
    for (let i = 0; i < 10 && document.querySelector('.gs-dialog .pt__next'); i++) enter();
    fireEvent.keyDown(document.body, { key: '1' });
    expect(onMap()).toBe(true);
  });
});
