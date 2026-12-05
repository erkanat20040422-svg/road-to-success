import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@/app/Game';
import { finalTexts } from '@/data/screens/final';
import { stageName } from '@/data/stages';
import { uiControls } from '@/data/uiControls';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { storageWith } from '@/engine/testing';
import {
  dialogSays,
  enter,
  option,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import { ProgressProvider } from '@/state';
import { finished } from '@/state/testing';
import { FinalScreen } from './FinalScreen';
import { feedbackText, passportPages, passportText } from './passport';

function renderFinal() {
  const { seen, now } = progressSpy();
  render(
    <ProgressProvider storage={storageWith(finished())}>
      <Game dev levels={{}} stages={{ final: FinalScreen }} />
      <ProgressProbe onProgress={seen} />
    </ProgressProvider>,
  );
  return { progressNow: now };
}

/** Подменить navigator.clipboard (в jsdom его нет). */
function stubClipboard(writeText: ((text: string) => Promise<void>) | undefined) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: writeText ? { writeText } : undefined,
  });
}

const squash = (text: string) => text.replace(/\s+/g, '');
/** Группа вариантов по вопросу. В столбце (советник открыт) плашка рвёт вопрос на строки. */
const groupNamed = (prompt: string) =>
  screen.queryByRole('group', { name: (name) => squash(name) === squash(prompt) });
const group = (prompt: string) => {
  const found = groupNamed(prompt);
  if (!found) throw new Error(`no group: ${prompt}`);
  return found;
};
const menu = () => group(finalTexts.menu.prompt);
const choose = (text: string, group: HTMLElement) => {
  fireEvent.click(option(text, within(group)));
};
const advisorSays = () =>
  screen.getByRole('complementary', { name: uiScreens.advisor.name }).textContent;

/** Пролистать страницы паспорта до меню. */
function readPassport(): string[] {
  const seen: string[] = [];
  for (let i = 0; i < 40 && groupNamed(finalTexts.menu.prompt) === null; i++) {
    seen.push(dialogSays());
    enter();
  }
  return seen;
}

describe('FinalScreen', () => {
  beforeEach(() => {
    stubReducedMotion();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    stubClipboard(undefined);
  });

  it('паспорт: карточка в сцене, цель и план — страницами в диалоге', () => {
    renderFinal();
    const card = screen.getByRole('region', { name: finalTexts.card.title });
    expect(within(card).getByText(finalTexts.card.code('IR'))).toBeInTheDocument();
    expect(
      within(card).getByText(finalTexts.card.profession('Программист (backend)')),
    ).toBeInTheDocument();
    const stars = within(card).getByRole('list', { name: finalTexts.card.starsLabel });
    expect(within(stars).getAllByRole('listitem')).toHaveLength(5);
    expect(stars).toHaveTextContent('Уровень 1 · Первый контакт: 2 из 3');

    const pages = readPassport().join('\n');
    for (const page of passportPages(finished())) {
      expect(pages).toContain(page.split('\n')[0]);
    }
    expect(menu()).toBeInTheDocument();
  });

  it('«Скопировать текстом» — текст паспорта в буфер, советник подтверждает', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    renderFinal();
    readPassport();
    choose(finalTexts.menu.copy, menu());
    expect(writeText).toHaveBeenCalledWith(passportText(finished()));
    await waitFor(() => {
      expect(advisorSays()).toContain(finalTexts.copy.passportDone);
    });
  });

  it('буфер отказал или его нет — советник говорит, что не вышло, игра идёт', async () => {
    stubClipboard(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    renderFinal();
    readPassport();
    choose(finalTexts.menu.copy, menu());
    await waitFor(() => {
      expect(advisorSays()).toContain(finalTexts.copy.failed);
    });
    expect(menu()).toBeInTheDocument();

    stubClipboard(undefined);
    fireEvent.click(
      within(screen.getByRole('complementary', { name: uiScreens.advisor.name })).getByRole(
        'button',
        { name: uiScreens.advisor.ok },
      ),
    );
    choose(finalTexts.menu.copy, menu());
    await waitFor(() => {
      expect(advisorSays()).toContain(finalTexts.copy.failed);
    });
  });

  it('отзыв: оценка 1–5 и «Что улучшить?» → прогресс; «Скопировать отзыв»', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    const { progressNow } = renderFinal();
    readPassport();
    choose(finalTexts.menu.feedback, menu());
    expect(dialogSays()).toBe(finalTexts.feedback.rate);

    fireEvent.click(screen.getByRole('button', { name: finalTexts.feedback.rateLabel(4) }));
    expect(progressNow().feedback.rating).toBe(4);
    expect(dialogSays()).toBe(finalTexts.feedback.comment);

    const field = screen.getByRole('textbox');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'Больше уровней про собеседование' } });
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    expect(progressNow().feedback).toEqual({
      rating: 4,
      text: 'Больше уровней про собеседование',
    });

    const thanks = group(finalTexts.feedback.thanks);
    choose(finalTexts.feedback.copy, thanks);
    expect(writeText).toHaveBeenCalledWith(feedbackText(progressNow()));
    await waitFor(() => {
      expect(advisorSays()).toContain(finalTexts.copy.feedbackDone);
    });
  });

  it('оценка клавишей, пустой комментарий допустим, «К паспорту» — снова меню', () => {
    const { progressNow } = renderFinal();
    readPassport();
    choose(finalTexts.menu.feedback, menu());
    fireEvent.keyDown(document.body, { key: '5' });
    expect(progressNow().feedback.rating).toBe(5);
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    expect(progressNow().feedback).toEqual({ rating: 5, text: '' });
    choose(finalTexts.feedback.back, group(finalTexts.feedback.thanks));
    expect(menu()).toBeInTheDocument();
  });

  it('«Сыграть снова» — прогресс стёрт, игра со «Старта»', () => {
    const { progressNow } = renderFinal();
    readPassport();
    choose(finalTexts.menu.again, menu());
    // Сначала подтверждение: «Нет» — назад в меню, прогресс цел.
    choose(finalTexts.confirm.no, group(finalTexts.confirm.prompt));
    expect(progressNow().stage).toBe('final');
    choose(finalTexts.menu.again, menu());
    choose(finalTexts.confirm.yes, group(finalTexts.confirm.prompt));
    expect(progressNow().stage).toBe('start');
    expect(progressNow().plan).toBeUndefined();
    expect(progressNow().levels).toEqual({});
    // Реестр в тесте — только финал: «Старт» — заглушка dev.
    expect(dialogSays()).toBe(uiGame.stub.text(stageName('start')));
  });
});
