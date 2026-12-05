import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import professions from '../../../../shared/professions.json';
import { AiPortContext, offlineAiPort } from '@/ai/port';
import { findProfession } from '@/ai';
import { heurEvalNotes, hintText, hrReactionTexts, INTERVIEW_CRITERIA } from '@/data/fallbacks';
import { uiControls } from '@/data/uiControls';
import { uiGame } from '@/data/uiGame';
import { uiScreens } from '@/data/uiScreens';
import { GameScreen } from '@/engine/GameScreen';
import { LevelRunner } from '@/engine/LevelRunner';
import { checkLevel } from '@/engine/levelCheck';
import { levelsOpen, storageWith } from '@/engine/testing';
import {
  dialogSays,
  enter,
  option,
  ProgressProbe,
  progressSpy,
  stubReducedMotion,
} from '@/engine/testingDom';
import type { MechanicStep } from '@/engine/types';
import { clusterVars, companyName } from '@/logic/cluster';
import { heurEval } from '@/logic/fallbacks';
import { HR_RULE, starsFor } from '@/logic/stars';
import { tpl } from '@/logic/tpl';
import type { InterviewConfig } from '@/mechanics/interview';
import type { PickNConfig } from '@/mechanics/pickN';
import type { PitchConfig } from '@/mechanics/pitch';
import { ProgressProvider, type InterviewEval } from '@/state';
import { DIALOG_LINES, dialogTextWidth } from '@/ui/DialogBox';
import { MAIN_W_WITH_SIDE } from '@/ui/layout';
import { hasGlyph, layoutText, words } from '@/ui/text';
import {
  interviewQuestions,
  interviewReport,
  level5,
  PITCH_LONG_WORDS,
  pitchFallback,
  pitchFallbackTexts,
  pitchHintFallback,
  portfolioOptions,
} from './level5';

const ids = professions.map((p) => p.id);

/** Поле ответа игрока (в окне советника есть ещё поле «Спросить»). */
function answerField(): HTMLElement {
  const field = document.querySelector<HTMLElement>('.ti__field');
  if (!field) throw new Error('no answer field');
  return field;
}

function mechanic(id: string): MechanicStep {
  const step = level5.parts.flatMap((part) => part.steps).find((s) => s.id === id);
  if (step?.kind !== 'mechanic') throw new Error(`no mechanic step ${id}`);
  return step;
}

const pitch = mechanic('pitch').config as PitchConfig;
const portfolio = mechanic('portfolio').config as PickNConfig;
const interview = mechanic('interview').config as InterviewConfig;

/** Символы, которых нет в шрифте. */
function missingGlyphs(text: string): string[] {
  return [...new Set(Array.from(text).filter((ch) => ch !== '\n' && !hasGlyph(ch)))];
}

const sampleEval: InterviewEval = {
  scores: {
    Полнота: 4,
    Аргументация: 3,
    'Примеры из опыта': 5,
    Уверенность: 4,
    'Соответствие профессии': 3,
  },
  strengths: ['Конкретные примеры'],
  improve: ['Говори короче'],
  verdict: 'Ты на верном пути.',
  src: 'ai',
};

describe('данные уровня 5', () => {
  it.each(ids)('checkLevel пуст: %s', (id) => {
    expect(checkLevel(level5, clusterVars(id))).toEqual([]);
  });

  it('тексты механик и заготовок — только символы шрифта', () => {
    const texts = [
      ...Object.values(pitch.texts).filter((t): t is string => typeof t === 'string'),
      pitch.texts.floor(12),
      ...Object.values(interview.texts).filter((t): t is string => typeof t === 'string'),
      portfolio.done,
      portfolio.counter(3, 3),
      portfolio.feedback('Работа', 'Почему.'),
      ...Object.values(pitchFallbackTexts),
      pitchHintFallback,
      ...interviewReport(sampleEval),
      ...interviewReport(heurEval('Врач', ['не знаю', '', ''])),
      ...ids.flatMap((id) => interviewQuestions(id)),
    ];
    expect(texts.flatMap((t) => missingGlyphs(t).map((ch) => `${ch} in "${t}"`))).toEqual([]);
  });

  it('вопросы HR — ivQs: второй свой у каждой профессии', () => {
    for (const id of ids) {
      const p = findProfession(id);
      const [first, second, third] = interviewQuestions(id);
      expect(first).toContain(`«${p.name}»`);
      expect(second).toBe(p.interviewQuestion);
      expect(third).toContain('раскритиковал');
    }
  });

  it('портфолио: 6 работ кластера, 3 удачные, удачные не идут подряд в начале', () => {
    for (const id of ids) {
      const options = portfolioOptions(id);
      expect(options).toHaveLength(6);
      expect(options.filter((o) => o.good)).toHaveLength(3);
      expect(options.slice(0, 3).every((o) => o.good)).toBe(false);
      for (const o of options) {
        expect(tpl(o.text, clusterVars(id))).toBe(o.text);
      }
    }
    expect(portfolio.n).toBe(3);
  });

  it('фраза итога влезает в одно окно диалога и при открытом советнике (3 строки при 204)', () => {
    const width = dialogTextWidth(MAIN_W_WITH_SIDE);
    for (const n of [1, 2, 3] as const) {
      const text = level5.result.advisor[n];
      expect(layoutText(text, width).length, text).toBeLessThanOrEqual(DIALOG_LINES);
    }
  });

  it('звёзды — по средней оценке HR', () => {
    expect(level5.stars).toEqual(HR_RULE);
  });
});

describe('pitchFallback', () => {
  const t = pitchFallbackTexts;
  const full =
    'Меня зовут Аня, учусь на третьем курсе. Умею чертить и считать, был проект по станкам. Хочу работать на заводе инженером.';

  it('правила по порядку', () => {
    expect(pitchFallback('')).toBe(t.empty);
    expect(pitchFallback('   ')).toBe(t.empty);
    expect(pitchFallback('Меня зовут Аня, хочу работать')).toBe(t.short);
    expect(
      pitchFallback(
        'Я очень люблю технику и умею чинить разные механизмы своими руками. Хочу работать на большом заводе.',
      ),
    ).toBe(t.noWho);
    expect(
      pitchFallback(
        'Меня зовут Аня, я студентка третьего курса колледжа. Хочу работать в большой компании рядом с домом.',
      ),
    ).toBe(t.noCan);
    expect(
      pitchFallback(
        'Меня зовут Аня, я студентка третьего курса. Умею чертить детали и считать нагрузки на балки.',
      ),
    ).toBe(t.noWant);
    expect(pitchFallback(full)).toBe(t.good);
    expect(pitchFallback(`${full} ${' и ещё слово'.repeat(60)}`)).toBe(t.long);
    expect(words(`${full} ${' и ещё слово'.repeat(60)}`)).toBeGreaterThan(PITCH_LONG_WORDS);
  });

  it('отзывы короткие: до 70 слов, как в промпте pitch_feedback', () => {
    for (const text of [...Object.values(t), pitchHintFallback]) {
      expect(words(text)).toBeLessThanOrEqual(70);
    }
  });
});

describe('interviewReport', () => {
  it('ИИ: средняя, вердикт, критерии по порядку, сильные стороны и что улучшить', () => {
    const [head, criteria, good, improve, ...rest] = interviewReport(sampleEval);
    expect(head).toBe('Оценка HR: 3,8 из 5 — оценка ИИ-HR.\nТы на верном пути.');
    expect(criteria?.split('\n')).toEqual(
      INTERVIEW_CRITERIA.map((c) => `${c}: ${String(sampleEval.scores[c])} из 5`),
    );
    expect(good).toBe('Что получилось:\n— Конкретные примеры');
    expect(improve).toBe('Что улучшить:\n— Говори короче');
    expect(rest).toEqual([]);
  });

  it('без ИИ: подпись правил, без вердикта, пустых списков нет', () => {
    const lines = interviewReport({ ...heurEval('Врач', ['да', 'нет', 'не знаю']), strengths: [] });
    expect(lines[0]).toMatch(/^Оценка HR: \d,\d из 5 — оценка по упрощённым правилам/);
    expect(lines[0]).not.toContain('\n');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toContain(heurEvalNotes.fullness.improve);
  });
});

describe('уровень 5 проходится целиком на офлайн-порту', () => {
  beforeEach(() => {
    stubReducedMotion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('питч → портфолио → собеседование → звёзды по heurEval записаны', async () => {
    const { seen, now } = progressSpy();
    const onDone = vi.fn();
    render(
      <ProgressProvider storage={storageWith(levelsOpen('mech'))}>
        <AiPortContext.Provider value={offlineAiPort}>
          <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
            <LevelRunner def={level5} company={companyName('mech')} onDone={onDone} />
            <ProgressProbe onProgress={seen} />
          </GameScreen>
        </AiPortContext.Provider>
      </ProgressProvider>,
    );
    const vars = clusterVars('mech');
    fireEvent.click(screen.getByRole('dialog', { name: /Уровень 5/ }));

    // Вступление советника: две фразы.
    const panel = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });
    expect(panel()).toHaveTextContent(`собеседование в ${vars.company}`);
    fireEvent.click(within(panel()).getByRole('button', { name: 'Дальше' }));
    fireEvent.click(within(panel()).getByRole('button', { name: uiScreens.advisor.ok }));

    // Лифт: реплика HR, питч.
    expect(dialogSays()).toContain('Доброе утро!');
    enter();
    expect(screen.getByRole('timer')).toHaveTextContent('Этаж 1');
    const pitchText =
      'Меня зовут Аня, учусь на третьем курсе. Умею чертить и считать, был проект по станкам. Хочу работать на заводе инженером.';
    fireEvent.change(answerField(), { target: { value: pitchText } });
    fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
    await waitFor(() => {
      expect(panel()).toHaveTextContent(pitchFallbackTexts.good);
    });

    // Переговорная: портфолио, советник окном — закрыть и выбрать 3 удачные работы.
    expect(dialogSays()).toContain('покажите портфолио');
    enter();
    fireEvent.click(screen.getByRole('button', { name: uiScreens.advisor.ok }));
    const good = portfolioOptions('mech').filter((o) => o.good);
    for (const o of good) fireEvent.click(option(o.text));
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(panel()).toHaveTextContent(good[0]?.feedback ?? '');

    // Собеседование.
    expect(dialogSays()).toContain('у меня три вопроса');
    enter();
    const answers = [
      'Я учусь на инженера-механика, потому что люблю технику. Например, на практике я собирал редуктор и проверял его.',
      'Сначала найду, можно ли временно заменить деталь, затем договорюсь с поставщиком, чтобы ускорить доставку.',
      'Спокойно выслушаю, потому что критика помогает расти, а потом исправлю ошибки и покажу результат.',
    ];
    for (const text of answers) {
      fireEvent.change(answerField(), { target: { value: text } });
      fireEvent.click(screen.getByRole('button', { name: uiControls.input.submit }));
      await waitFor(() => {
        expect(dialogSays()).toMatch(
          new RegExp(
            [hrReactionTexts.short, hrReactionTexts.experience, hrReactionTexts.other]
              .map((r) => r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
              .join('|'),
          ),
        );
      });
      enter();
    }
    await waitFor(() => {
      expect(dialogSays()).toContain('Спасибо за встречу!');
    });
    expect(panel()).toHaveTextContent('Оценка HR:');
    enter();

    // Итог: звёзды по средней оценке HR (heurEval), ответы всех трёх механик.
    const evaluation = heurEval(findProfession('mech').name, answers);
    const hrScores = INTERVIEW_CRITERIA.map((c) => evaluation.scores[c] ?? 0);
    const stars = starsFor(HR_RULE, { score: 0, max: 0, hrScores });
    const saved = now().levels.level5;
    expect(saved).toMatchObject({
      stars,
      score: 3 + hrScores.reduce((a, b) => a + b, 0),
      max: 3 + 25,
    });
    expect(saved?.answers).toMatchObject({
      pitch: pitchText,
      portfolio: good.map((o) => o.text),
      interview: { answers, evaluation },
    });
    expect(dialogSays()).toContain(level5.result.advisor[stars]);
    const result = screen.getByRole('group', { name: uiGame.result.prompt });
    fireEvent.click(option(uiGame.result.next, within(result)));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('заготовка подсказки STAR — у шагов собеседования, своя — у питча', () => {
    const progress = levelsOpen('mech');
    const t = (text: string) => text;
    expect(interview.hint({ progress, tpl: t, index: 0, draft: '' }).fallback()).toBe(hintText);
    expect(pitch.hint({ progress, tpl: t, text: '' }).fallback()).toBe(pitchHintFallback);
  });
});
