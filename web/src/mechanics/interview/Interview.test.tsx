import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiPortContext,
  offlineAiPort,
  type AiJsonRequest,
  type AiPort,
  type AiTextRequest,
} from '@/ai/port';
import { findProfession } from '@/ai';
import { hintText, hrReactionTexts, INTERVIEW_CRITERIA } from '@/data/fallbacks';
import { interviewQuestions, level5, meetingScene } from '@/data/levels/level5';
import { uiControls } from '@/data/uiControls';
import { uiScreens } from '@/data/uiScreens';
import { GameScreen } from '@/engine/GameScreen';
import { LevelRunner } from '@/engine/LevelRunner';
import { levelsOpen, storageWith } from '@/engine/testing';
import {
  dialogSays,
  enter,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import type { LevelDef, Step } from '@/engine/types';
import { heurEval } from '@/logic/fallbacks';
import { HR_RULE, starsFor } from '@/logic/stars';
import { ProgressProvider } from '@/state';

function interviewStep(): Step {
  const step = level5.parts.flatMap((part) => part.steps).find((s) => s.id === 'interview');
  if (!step) throw new Error('no interview step in level5');
  return step;
}

// Только собеседование из данных уровня 5.
const level: LevelDef = {
  ...level5,
  intro: [],
  parts: [{ id: 'interview', scene: meetingScene, steps: [interviewStep()] }],
};

/** Порт без сети: запоминает запросы, отвечает заготовкой через `ms`. */
function recordingPort(ms = 0) {
  const texts: AiTextRequest[] = [];
  const jsons: AiJsonRequest<unknown>[] = [];
  const later = () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  const port: AiPort = {
    text: async (request) => {
      texts.push(request);
      await later();
      return offlineAiPort.text(request);
    },
    json: async (request) => {
      jsons.push(request);
      await later();
      return offlineAiPort.json(request);
    },
  };
  return { port, texts, jsons };
}

function play(port: AiPort = offlineAiPort) {
  const { seen, now } = progressSpy();
  render(
    <ProgressProvider storage={storageWith(levelsOpen('mech'))}>
      <AiPortContext.Provider value={port}>
        <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
          <LevelRunner def={level} onDone={vi.fn()} />
          <ProgressProbe onProgress={seen} />
        </GameScreen>
      </AiPortContext.Provider>
    </ProgressProvider>,
  );
  fireEvent.click(screen.getByRole('dialog', { name: /Уровень 5/ }));
  return now;
}

const questions = interviewQuestions('mech');
const answers = [
  'Я учусь на инженера-механика, потому что люблю разбираться в станках. Например, на практике я чинил конвейер.',
  'Позвоню поставщику и найду замену',
  'Не знаю, наверное расстроюсь',
];

function answer(text: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
}

/** HR сказал реплику (в диалоге, после «...»). */
async function hrSays(text: string) {
  await waitFor(() => {
    expect(dialogSays()).toContain(text);
  });
}

const advisorPanel = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });

describe('Interview на офлайн-порту', () => {
  beforeEach(() => {
    stubReducedMotion();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('3 ответа → реакции HR из заготовок → heurEval → hrScores и звёзды', async () => {
    const progressNow = play();
    expect(dialogSays()).toContain('HR-менеджер');
    expect(dialogSays()).toContain(questions[0]);
    expect(screen.getByRole('textbox', { name: /Расскажите немного о себе/ })).toBeInTheDocument();

    // Меньше 3 слов — не отправляется.
    answer('Да');
    expect(screen.getByText('Ответ слишком короткий: напиши хотя бы 3 слова.')).toBeInTheDocument();

    answer(answers[0] ?? '');
    await hrSays(hrReactionTexts.experience);
    enter();
    expect(dialogSays()).toContain(questions[1]);
    answer(answers[1] ?? '');
    await hrSays(hrReactionTexts.short);
    enter();
    expect(dialogSays()).toContain(questions[2]);
    answer(answers[2] ?? '');
    await hrSays(hrReactionTexts.short);
    enter();

    // Оценка без ИИ — heurEval; советник показывает её окном, HR прощается.
    const expected = heurEval(findProfession('mech').name, answers);
    const hrScores = INTERVIEW_CRITERIA.map((c) => expected.scores[c]);
    await hrSays('Спасибо за встречу!');
    expect(advisorPanel()).toHaveTextContent('оценка по упрощённым правилам (ИИ недоступен)');
    enter();

    const saved = progressNow().levels.level5;
    expect(saved?.stars).toBe(
      starsFor(HR_RULE, { score: 0, max: 0, hrScores: hrScores as number[] }),
    );
    expect(saved?.answers.interview).toEqual({
      answers,
      reactions: [hrReactionTexts.experience, hrReactionTexts.short, hrReactionTexts.short],
      evaluation: expected,
    });
    expect(saved?.max).toBe(25);
  });

  it('пока HR думает — «...»; запросы: номер вопроса, ответы по порядку', async () => {
    vi.useFakeTimers();
    const { port, texts, jsons } = recordingPort(1000);
    play(port);
    for (const [i, text] of answers.entries()) {
      answer(text);
      expect(dialogSays()).toContain('...');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(dialogSays()).not.toContain('...');
      expect(texts[i]).toMatchObject({
        type: 'hr_reaction',
        data: { professionId: 'mech', questionIndex: i, answer: text },
      });
      enter();
    }
    expect(dialogSays()).toContain('Благодарю за ответы.');
    expect(jsons[0]).toMatchObject({
      type: 'interview_eval',
      data: { professionId: 'mech', interviewAnswers: answers },
    });
  });

  it('«Подсказка»: hint со step interview, номером вопроса и черновиком; заготовка STAR', async () => {
    const { port, texts } = recordingPort();
    play(port);
    answer(answers[0] ?? '');
    await hrSays(hrReactionTexts.experience);
    // Пока HR отвечает, подсказки нет.
    expect(screen.getByRole('button', { name: 'Подсказка' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    enter();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Сначала я' } });
    fireEvent.click(screen.getByRole('button', { name: 'Подсказка' }));
    await waitFor(() => {
      expect(advisorPanel()).toHaveTextContent(hintText);
    });
    expect(texts.at(-1)).toMatchObject({
      type: 'hint',
      data: { step: 'interview', professionId: 'mech', questionIndex: 1, draft: 'Сначала я' },
    });
  });
});
