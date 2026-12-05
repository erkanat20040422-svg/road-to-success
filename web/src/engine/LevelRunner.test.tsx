import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_COMPANY, DEMO_FALLBACK, demoAiAnswer, demoLevel } from '../../dev/level.data';
import { AiPortContext, offlineAiPort, type AiPort } from '@/ai/port';
import { ui } from '@/data/ui';
import { uiControls } from '@/data/uiControls';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { ProgressProvider, useProgress, type Progress } from '@/state';
import { GameScreen } from './GameScreen';
import { LevelRunner } from './LevelRunner';
import { checkLevel } from './levelCheck';
import { delayedAiPort, readyForLevels, storageWith } from './testing';

// Без анимаций: текст печатается сразу, onTyped — сразу (так же у игрока с prefers-reduced-motion).
function stubReducedMotion() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function ProgressProbe({ onProgress }: { onProgress: (p: Progress) => void }) {
  const { progress } = useProgress();
  useEffect(() => {
    onProgress(progress);
  });
  return null;
}

interface Options {
  port?: AiPort;
  progress?: Progress;
}

function renderDemo({ port = offlineAiPort, progress = readyForLevels('journ') }: Options = {}) {
  const onDone = vi.fn();
  const onMap = vi.fn();
  const onRestart = vi.fn();
  const seen = vi.fn<(p: Progress) => void>();
  render(
    <ProgressProvider storage={storageWith(progress)}>
      <AiPortContext.Provider value={port}>
        <GameScreen onMap={onMap} onRestart={onRestart}>
          <LevelRunner def={demoLevel} company={DEMO_COMPANY} onDone={onDone} />
          <ProgressProbe onProgress={seen} />
        </GameScreen>
      </AiPortContext.Provider>
    </ProgressProvider>,
  );
  const progressNow = (): Progress => {
    const last = seen.mock.lastCall?.[0];
    if (!last) throw new Error('no progress yet');
    return last;
  };
  return { onDone, onMap, onRestart, progressNow };
}

const enter = () => {
  fireEvent.keyDown(document.body, { key: 'Enter' });
};

/** Текст в зоне диалога целиком: «Имя: реплика» (скрытая строка для экранного диктора). */
const dialogSays = () =>
  document.querySelector('.gs-dialog .pt > .visually-hidden')?.textContent ?? '';

const squash = (text: string) => text.replace(/\s+/g, '');

/** Вариант ответа по тексту: в имени кнопки ещё номер («1.») и переносы строк. */
function option(text: string, scope: Pick<typeof screen, 'getByRole'> = screen) {
  return scope.getByRole('button', { name: (name) => squash(name).endsWith(squash(text)) });
}

const advisorPanel = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });

function skipIntro() {
  fireEvent.click(screen.getByRole('dialog', { name: /Уровень 1/ }));
}

/** Первая часть до шага ввода: реплика, выбор с ошибкой или без, короткий выбор. */
function playCallChoices({ greetWrong }: { greetWrong: boolean }) {
  skipIntro();
  expect(dialogSays()).toContain(`Компания «${DEMO_COMPANY}», слушаю вас.`);
  enter();

  expect(dialogSays()).toContain('Как начать разговор?');
  const greet = screen.getByRole('group', { name: 'Как начать разговор?' });
  fireEvent.click(
    option(
      greetWrong
        ? 'Алло, кто это?'
        : 'Здравствуйте! Ищу работу: журналист / контент-менеджер. К кому обратиться?',
      within(greet),
    ),
  );
  expect(dialogSays()).toContain(
    greetWrong
      ? 'Это приёмная. Вы по какому вопросу?'
      : 'Здравствуйте! Соединю вас с отделом кадров.',
  );
  enter();

  const phone = screen.getByRole('group', { name: 'Оставите номер для связи?' });
  fireEvent.click(option('Да', within(phone)));
  enter();
}

function submitPitch(text = 'Меня зовут Алекс, учусь на журналиста и пишу для студгазеты.') {
  const field = screen.getByRole('textbox', { name: /Отдел кадров на линии/ });
  fireEvent.change(field, { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
}

function pickQuestions(texts: readonly string[]) {
  for (const text of texts) {
    fireEvent.click(option(text));
  }
}

describe('LevelRunner на демо-уровне', () => {
  beforeEach(() => {
    stubReducedMotion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('данные демо-уровня проходят checkLevel', () => {
    expect(checkLevel(demoLevel)).toEqual([]);
  });

  it('заставка → вступление советника → первая реплика; startLevel', () => {
    const { progressNow } = renderDemo();
    expect(screen.getByRole('dialog', { name: /Уровень 1/ })).toBeInTheDocument();
    expect(progressNow().stage).toBe('level1');
    expect(progressNow().levels.level1).toBeDefined();
    skipIntro();
    expect(
      within(advisorPanel()).getByText('Это демо движка: две части и все виды шагов.'),
    ).toBeInTheDocument();
    // Советник открылся сам и не забрал фокус.
    expect(advisorPanel()).not.toContainElement(document.activeElement as HTMLElement);
    expect(dialogSays()).toContain('Секретарь');
  });

  it('всё верно: очки 4 из 4 → 3★ → completeLevel, итог с фразой советника, «Дальше»', async () => {
    const { progressNow, onDone } = renderDemo();
    playCallChoices({ greetWrong: false });

    submitPitch();
    expect(await within(advisorPanel()).findByText(DEMO_FALLBACK.pitch)).toBeInTheDocument();

    expect(dialogSays()).toContain(
      'Привет! Слышал, ты хочешь в профессию «Журналист / контент-менеджер». Спрашивай.',
    );
    enter();

    // Механика заняла сцену (доска) и диалог (инструкция со счётчиком).
    expect(dialogSays()).toContain('Выбери 2 вопроса специалисту. (0 из 2)');
    expect(screen.getByText('Мои вопросы')).toBeInTheDocument();
    pickQuestions(['Каким был ваш первый год?']);
    expect(dialogSays()).toContain('Выбери 2 вопроса специалисту. (1 из 2)');
    pickQuestions(['Что важно уметь новичку?']);

    // Шаг ai: отвечает специалист в диалоге, «дальше» по ▼.
    await waitFor(() => {
      expect(dialogSays()).toContain(DEMO_FALLBACK.interview);
    });
    expect(dialogSays()).toContain('Специалист');
    enter();
    expect(dialogSays()).toContain('Спасибо! Это очень помогло.');
    enter();

    const level1 = progressNow().levels.level1;
    expect(level1).toMatchObject({ stars: 3, score: 4, max: 4 });
    expect(level1?.answers).toMatchObject({
      greet: 0,
      phone: 0,
      pitch: 'Меня зовут Алекс, учусь на журналиста и пишу для студгазеты.',
      questions: [0, 2],
      answer: DEMO_FALLBACK.interview,
    });
    expect(screen.getByRole('img', { name: ui.topBar.stars(3, 3) })).toBeInTheDocument();

    expect(dialogSays()).toContain('Отлично: ты знаешь, как говорить и о чём спрашивать.');
    const next = screen.getByRole('group', { name: uiGame.result.prompt });
    fireEvent.click(option(uiGame.result.next, within(next)));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('ошибки: советник объясняет, звёзд меньше; переигрывание начинает с заставки', async () => {
    const { progressNow } = renderDemo();
    playCallChoices({ greetWrong: true });
    // Объяснение советника на неверный вариант (окно открылось само).
    expect(
      within(advisorPanel()).getByText('Ты звонишь сам: начни с приветствия и цели звонка.'),
    ).toBeInTheDocument();

    submitPitch();
    await within(advisorPanel()).findByText(DEMO_FALLBACK.pitch);
    enter();
    pickQuestions(['Сколько вы получаете?']);
    expect(
      within(advisorPanel()).getByText(
        'Про деньги спрашивай про рынок, а не лично: см. enbek.kz и hh.kz.',
      ),
    ).toBeInTheDocument();
    pickQuestions(['Возьмёте меня к себе?']);
    await waitFor(() => {
      expect(dialogSays()).toContain(DEMO_FALLBACK.interview);
    });
    enter();
    enter();

    // 1 из 4 = 0,25 → 1★: пройденный уровень всегда хотя бы со звездой.
    expect(progressNow().levels.level1).toMatchObject({ stars: 1, score: 1, max: 4 });
    expect(dialogSays()).toContain('Уровень пройден. Сыграй ещё раз: с подсказками выйдет лучше.');

    fireEvent.click(option(uiGame.result.replay));
    expect(screen.getByRole('dialog', { name: /Уровень 1/ })).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: uiScreens.advisor.name })).toBeNull();
    skipIntro();
    expect(dialogSays()).toContain(`Компания «${DEMO_COMPANY}», слушаю вас.`);
    // Лучший результат не теряется до нового completeLevel.
    expect(progressNow().levels.level1?.stars).toBe(1);
  });

  it('ввод + ИИ через порт с задержкой: поле занято, советник думает, потом ответ модели', async () => {
    const port = delayedAiPort(30, demoAiAnswer);
    renderDemo({ port });
    playCallChoices({ greetWrong: false });

    submitPitch();
    expect(screen.getByRole('textbox', { name: /Отдел кадров на линии/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(within(advisorPanel()).getByText(uiScreens.advisor.thinking)).toBeInTheDocument();
    expect(
      await within(advisorPanel()).findByText('Модель: коротко и по делу. Добавь, чем ты полезен.'),
    ).toBeInTheDocument();
    enter();
    pickQuestions(['Каким был ваш первый год?', 'Что важно уметь новичку?']);

    // Пока специалист «думает» — многоточие, потом ответ модели.
    expect(dialogSays()).toContain(uiGame.step.speakerWait);
    await waitFor(() => {
      expect(dialogSays()).toContain(
        'Модель: первый год — это учёба на ходу. Не бойся спрашивать.',
      );
    });
  });

  it('«?» показывает подсказку шага; второй клик закрывает окно', () => {
    renderDemo();
    skipIntro();
    enter();
    const help = screen.getByRole('button', { name: ui.topBar.help });
    fireEvent.click(help);
    expect(
      within(advisorPanel()).getByText('Поздоровайся, представься и скажи, зачем звонишь.'),
    ).toBeInTheDocument();
    fireEvent.click(help);
    expect(screen.queryByRole('complementary', { name: uiScreens.advisor.name })).toBeNull();
  });

  it('Esc — пауза; «Начать заново» с подтверждением сбрасывает прогресс и зовёт onRestart', () => {
    const { onRestart, onMap, progressNow } = renderDemo();
    skipIntro();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    const pause = screen.getByRole('dialog', { name: uiScreens.pause.title });
    fireEvent.click(within(pause).getByRole('button', { name: uiScreens.pause.restart }));
    fireEvent.click(screen.getByRole('button', { name: uiScreens.pause.confirmYes }));
    expect(onRestart).toHaveBeenCalledTimes(1);
    expect(onMap).not.toHaveBeenCalled();
    expect(progressNow().stage).toBe('start');
    expect(progressNow().professionId).toBeUndefined();
  });

  it('пауза → «Карта» зовёт onMap, игра остаётся', () => {
    const { onMap, onRestart } = renderDemo();
    skipIntro();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: uiScreens.pause.map }));
    expect(onMap).toHaveBeenCalledTimes(1);
    expect(onRestart).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: uiScreens.pause.title })).toBeNull();
  });
});
