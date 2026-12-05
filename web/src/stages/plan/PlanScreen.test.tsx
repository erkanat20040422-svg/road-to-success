import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findProfession } from '@/ai';
import { Game } from '@/app/Game';
import { planTexts } from '@/data/screens/plan';
import { uiControls } from '@/data/uiControls';
import { uiScreens } from '@/data/uiScreens';
import { progressAfter, readyForLevels, storageWith } from '@/engine/testing';
import {
  dialogSays,
  enter,
  option,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import { fallbackPlan } from '@/logic/fallbacks';
import { ProgressProvider } from '@/state';
import { PlanScreen } from './PlanScreen';

const PROFESSION = 'dev';
const squash = (text: string) => text.replace(/\s+/g, '');
const GOAL = 'Стать ведущим backend-разработчиком в финтехе';

function renderPlan() {
  const { seen, now } = progressSpy();
  const progress = progressAfter(
    [{ type: 'goToStage', stage: 'plan' }],
    readyForLevels(PROFESSION),
  );
  render(
    <ProgressProvider storage={storageWith(progress)}>
      <Game dev levels={{}} stages={{ plan: PlanScreen }} />
      <ProgressProbe onProgress={seen} />
    </ProgressProvider>,
  );
  return { progressNow: now };
}

const field = () => screen.getByRole('textbox');
const send = () => {
  fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
};
const skill = (name: string) => screen.getByRole('button', { name });
const makePlan = () => {
  fireEvent.click(screen.getByRole('button', { name: planTexts.skills.done }));
};
const onMap = () => screen.queryByRole('group', { name: uiScreens.route.label }) !== null;

function writeGoal(text = GOAL) {
  fireEvent.focus(field());
  fireEvent.change(field(), { target: { value: text } });
  send();
}

/** Кнопки после плана: «Дальше» и «Пересобрать план». */
const afterPlan = () => screen.queryByRole('group', { name: planTexts.after.prompt });

/** Листать план Enter'ом, пока не появятся кнопки после него. */
function readPlan(): string[] {
  const seen: string[] = [];
  for (let i = 0; i < 40 && afterPlan() === null; i++) {
    seen.push(dialogSays());
    enter();
  }
  seen.push(dialogSays());
  return seen;
}

describe('PlanScreen', () => {
  beforeEach(() => {
    stubReducedMotion();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('цель → навыки → план (офлайн: fallbackPlan) → прогресс → «Дальше» на карту', async () => {
    const { progressNow } = renderPlan();
    expect(dialogSays()).toBe(planTexts.goal.prompt);

    // Одного слова мало.
    writeGoal('Директор');
    expect(screen.getByRole('alert')).toHaveTextContent(planTexts.goal.tooShort);
    writeGoal();

    const profession = findProfession(PROFESSION);
    // Плашка панели рвёт вопрос на строки: имя группы сравниваем без пробелов.
    const prompt = squash(planTexts.skills.prompt(0, 4));
    const group = screen.getByRole('group', { name: (name) => squash(name) === prompt });
    for (const name of profession.skills) expect(within(group).getByText(name)).toBeInTheDocument();
    expect(within(group).getByText('Тайм-менеджмент')).toBeInTheDocument();

    // Без навыков дальше нельзя.
    makePlan();
    expect(screen.getByRole('alert')).toHaveTextContent(planTexts.skills.empty);

    // Не больше четырёх, с отменой.
    const [a = '', b = '', c = '', d = ''] = profession.skills;
    for (const name of [a, b, c, d]) fireEvent.click(skill(name));
    fireEvent.click(skill('Английский язык'));
    expect(screen.getByRole('alert')).toHaveTextContent(planTexts.skills.tooMany);
    expect(skill('Английский язык')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(skill(b));
    fireEvent.click(skill('Английский язык'));
    expect(skill('Английский язык')).toHaveAttribute('aria-pressed', 'true');
    expect(skill(b)).toHaveAttribute('aria-pressed', 'false');
    const chosen = [a, c, d, 'Английский язык'];

    makePlan();
    await waitFor(() => {
      expect(progressNow().plan?.result).toBeDefined();
    });
    const plan = fallbackPlan(profession, chosen, GOAL);
    expect(progressNow().plan).toEqual({ goal: GOAL, skills: chosen, result: plan });

    const pages = readPlan();
    expect(pages.join('\n')).toContain(plan.steps[0]?.title ?? '?');
    expect(pages.join('\n')).toContain(planTexts.show.firstStep(plan.first_step));
    expect(onMap()).toBe(false);

    fireEvent.click(option(planTexts.after.next, within(afterPlan() ?? document.body)));
    expect(onMap()).toBe(true);
  });

  it('«Пересобрать план» — снова цель', async () => {
    const { progressNow } = renderPlan();
    writeGoal();
    fireEvent.click(skill('Английский язык'));
    makePlan();
    await waitFor(() => {
      expect(progressNow().plan?.result).toBeDefined();
    });
    readPlan();
    fireEvent.click(option(planTexts.after.again, within(afterPlan() ?? document.body)));
    expect(dialogSays()).toBe(planTexts.goal.prompt);
  });

  it('«Подсказка советника» на цели: hint с заготовкой шага goal', async () => {
    renderPlan();
    fireEvent.click(screen.getByRole('button', { name: planTexts.goal.hint }));
    const advisor = await screen.findByRole('complementary', { name: uiScreens.advisor.name });
    expect(await within(advisor).findByText(planTexts.goal.hintFallback)).toBeInTheDocument();
  });
});
