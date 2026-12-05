import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import professions from '../../../../shared/professions.json';
import { AiPortContext, offlineAiPort, type AiPort, type AiTextRequest } from '@/ai';
import { Game } from '@/app/Game';
import { professionScreen as t } from '@/data/screens/profession';
import { stageName } from '@/data/stages';
import { ui } from '@/data/ui';
import { uiControls } from '@/data/uiControls';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { progressAfter, storageWith } from '@/engine/testing';
import {
  dialogSays,
  enter,
  option,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import { whyFeedbackFallback } from '@/logic/fallbacks';
import { matches } from '@/logic/holland';
import { ProgressProvider, type ProgressAction, type RiasecKey } from '@/state';

const ANSWERS: RiasecKey[] = ['I', 'I', 'R', 'A', 'S', 'C'];
const RANKED = matches(ANSWERS, professions);
const WHY = 'Мне нравится разбираться в сложных задачах и писать код';

function at(n: number) {
  const match = RANKED[n];
  if (!match) throw new Error('no match');
  return match;
}

function renderProfession(port: AiPort = offlineAiPort) {
  const { seen, now } = progressSpy();
  const progress = progressAfter([
    { type: 'setConsent', consent: true },
    ...ANSWERS.map((answer): ProgressAction => ({ type: 'answerHolland', answer })),
    { type: 'goToStage', stage: 'profession' },
  ]);
  render(
    <ProgressProvider storage={storageWith(progress)}>
      <AiPortContext.Provider value={port}>
        <Game levels={{}} />
        <ProgressProbe onProgress={seen} />
      </AiPortContext.Provider>
    </ProgressProvider>,
  );
  return { progressNow: now };
}

const onMap = () => screen.queryByRole('group', { name: uiScreens.route.label }) !== null;
const advisor = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });
const boardOption = (n: number) =>
  option(t.board.option(at(n).profession.name, at(n).percent, false));

/** Листать реплику мышью (▼), пока она не кончится. */
function readDialog() {
  for (let i = 0; i < 20; i++) {
    const next = document.querySelector<HTMLElement>('.gs-dialog .pt__next');
    if (!next) return;
    fireEvent.click(next);
  }
}

/** Поле «почему» (у советника есть своё поле «Спросить»). */
const whyField = () =>
  screen.getByRole('textbox', { name: (name) => name.startsWith(t.why.prompt('').slice(0, 8)) });

function write(text: string) {
  fireEvent.change(whyField(), { target: { value: text } });
}

/** Текст в DOM без переносов строк: так его сравнивает getByText. */
const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

describe('Выбор профессии', () => {
  beforeEach(() => {
    stubReducedMotion();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('доска: 3 подходящие с процентом, «Показать все» по три, обратно к подходящим', () => {
    renderProfession();
    expect(dialogSays()).toBe(t.board.matches('IR'));
    for (const n of [0, 1, 2]) expect(boardOption(n)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: (name) => name.includes(at(3).profession.name) }),
    ).toBeNull();

    fireEvent.click(option(t.board.showAll(professions.length)));
    const pages = Math.ceil(professions.length / 3);
    expect(dialogSays()).toBe(t.board.all(1, pages));
    for (let page = 2; page <= pages; page++) {
      fireEvent.click(option(t.board.more));
      expect(dialogSays()).toBe(t.board.all(page, pages));
    }
    expect(boardOption(professions.length - 1)).toBeInTheDocument();
    fireEvent.click(option(t.board.onlyMatches));
    expect(dialogSays()).toBe(t.board.matches('IR'));
  });

  it('мышью: карточка → «Выбрать» → «почему» → отзыв советника (заготовка) → «Дальше» → карта', async () => {
    const { progressNow } = renderProfession();
    const { profession } = at(0);

    fireEvent.click(boardOption(0));
    expect(dialogSays().startsWith(`${profession.name}: `)).toBe(true);
    expect(dialogSays()).toContain(profession.duty);
    expect(dialogSays()).toContain(profession.grow);
    readDialog();
    fireEvent.click(option(t.card.back));
    expect(dialogSays()).toBe(t.board.matches('IR'));

    fireEvent.click(boardOption(0));
    readDialog();
    fireEvent.click(option(t.card.pick));
    expect(progressNow().professionId).toBe(profession.id);
    expect(dialogSays()).toBe(t.why.prompt(profession.name));

    // «?» на шаге «почему» — наводящий вопрос; без ИИ — своя заготовка шага.
    fireEvent.click(screen.getByRole('button', { name: ui.topBar.help }));
    expect(within(advisor()).getByText(t.why.hintFallback)).toBeInTheDocument();

    write('Нравится');
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    expect(screen.getByRole('alert')).toHaveTextContent(t.why.tooShort);
    expect(progressNow().why).toBeUndefined();

    write(WHY);
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    const feedback = whyFeedbackFallback(profession);
    expect(await within(advisor()).findByText(flat(feedback))).toBeInTheDocument();
    expect(progressNow().why).toEqual({ text: WHY, feedback });

    expect(dialogSays()).toBe(t.feedback.prompt);
    fireEvent.click(option(t.feedback.next));
    expect(onMap()).toBe(true);
    expect(dialogSays()).toBe(uiGame.map.next(stageName('level1')));
  });

  it('после отзыва: «Написать заново» и «Выбрать другую профессию»', async () => {
    const { progressNow } = renderProfession();
    fireEvent.click(boardOption(0));
    readDialog();
    fireEvent.click(option(t.card.pick));
    write(WHY);
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    await within(advisor()).findByText(flat(whyFeedbackFallback(at(0).profession)));

    fireEvent.click(option(t.feedback.rewrite));
    expect(dialogSays()).toBe(t.why.prompt(at(0).profession.name));
    expect(whyField()).toHaveValue('');
    write(`${WHY} и помогать людям`);
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    await screen.findByText(t.feedback.prompt, { selector: '.gs-dialog .visually-hidden' });
    expect(progressNow().why?.text).toBe(`${WHY} и помогать людям`);

    fireEvent.click(option(t.feedback.other));
    expect(dialogSays()).toBe(t.board.matches('IR'));
    // Советник открыт, зона уже — текст доски на две страницы: варианты после дочитывания.
    readDialog();
    // Выбранная отмечена на доске.
    expect(option(t.board.option(at(0).profession.name, at(0).percent, true))).toBeInTheDocument();
    fireEvent.click(boardOption(1));
    readDialog();
    fireEvent.click(option(t.card.pick));
    expect(progressNow().professionId).toBe(at(1).profession.id);
    // Другая профессия сбрасывает «почему».
    expect(progressNow().why).toBeUndefined();
  });

  it('клавиатурой: 1 — карточка, Enter листает, 1 — «Выбрать», Enter в поле — отправить', async () => {
    const { progressNow } = renderProfession();
    fireEvent.keyDown(document.body, { key: '2' });
    expect(dialogSays().startsWith(`${at(1).profession.name}: `)).toBe(true);
    for (let i = 0; i < 20 && document.querySelector('.gs-dialog .pt__next'); i++) enter();
    fireEvent.keyDown(document.body, { key: '1' });
    expect(progressNow().professionId).toBe(at(1).profession.id);

    const field = whyField();
    write(WHY);
    fireEvent.keyDown(field, { key: 'Enter' });
    await within(advisor()).findByText(flat(whyFeedbackFallback(at(1).profession)));
    fireEvent.keyDown(document.body, { key: '1' });
    expect(onMap()).toBe(true);
  });

  it('ИИ: hint со step why и своей заготовкой, why_feedback с ответами теста', async () => {
    const requests: AiTextRequest[] = [];
    const port: AiPort = {
      text(request) {
        requests.push(request);
        return offlineAiPort.text(request);
      },
      json: (request) => offlineAiPort.json(request),
    };
    renderProfession(port);
    fireEvent.click(boardOption(0));
    readDialog();
    fireEvent.click(option(t.card.pick));

    const hint = requests.find((r) => r.type === 'hint');
    expect(hint?.data).toEqual({ step: 'why', professionId: at(0).profession.id });
    expect(hint?.fallback()).toBe(t.why.hintFallback);

    write(WHY);
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    await within(advisor()).findByText(flat(whyFeedbackFallback(at(0).profession)));
    expect(requests.find((r) => r.type === 'why_feedback')?.data).toEqual({
      professionId: at(0).profession.id,
      why: WHY,
      hollandAnswers: ANSWERS,
    });
  });
});
