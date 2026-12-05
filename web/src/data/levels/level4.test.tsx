import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import professions from '../../../../shared/professions.json';
import { AiPortContext, offlineAiPort } from '@/ai/port';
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
import { clusterVars, companyName } from '@/logic/cluster';
import { tpl } from '@/logic/tpl';
import { ProgressProvider } from '@/state';
import { hasGlyph } from '@/ui/text';
import { KEEP, level4, RESUME_BLOCKS, REVIEW_TEXTS, reviewFallback } from './level4';
import { LEVELS } from './index';

const ids = professions.map((p) => p.id);

const missingGlyphs = (text: string) =>
  [...new Set(Array.from(text).filter((ch) => ch !== '\n' && !hasGlyph(ch)))].join(' ');

describe('уровень 4: данные', () => {
  it('в реестре уровней', () => {
    expect(LEVELS.level4).toBe(level4);
  });

  it.each(ids)('checkLevel пуст для профессии %s', (id) => {
    expect(checkLevel(level4, clusterVars(id))).toEqual([]);
  });

  it('виды резюме: студент — функциональное, специалист — хронологическое, смена — комбинированное', () => {
    const kinds = level4.parts[0]?.steps.flatMap((s) =>
      s.kind === 'choice' ? [s.options.find((o) => o.correct)?.text] : [],
    );
    expect(kinds).toEqual(['Функциональное', 'Хронологическое', 'Комбинированное']);
  });

  it('блоки резюме: 8, 4 лишних — ловушки ТЗ; отзыв без ИИ — символы шрифта', () => {
    expect(RESUME_BLOCKS).toHaveLength(8);
    const extra = RESUME_BLOCKS.filter((b) => !b.keep).map((b) => b.label + b.text);
    expect(extra).toHaveLength(4);
    expect(extra.join()).toMatch(/Хобби/);
    expect(extra.join()).toMatch(/семейное положение/);
    expect(extra.join()).toMatch(/kotik2005@/);
    expect(extra.join()).toMatch(/3 страницы/);
    expect(missingGlyphs(reviewFallback(RESUME_BLOCKS.slice(1)))).toBe('');
  });

  it('отзыв без ИИ: чисто, лишнее, чего не хватает', () => {
    const good = RESUME_BLOCKS.filter((b) => b.keep);
    expect(reviewFallback(good)).toBe(REVIEW_TEXTS.clean);
    const withHobby = RESUME_BLOCKS.filter((b) => b.keep || b.id === 'hobby');
    expect(reviewFallback(withHobby)).toBe(REVIEW_TEXTS.extra('хобби'));
    const noSkills = good.filter((b) => b.id !== 'skills');
    expect(reviewFallback(noSkills)).toBe(REVIEW_TEXTS.missing('навыки'));
  });
});

describe('уровень 4 на офлайн-порту', () => {
  beforeEach(() => {
    stubReducedMotion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('всё верно: 11 из 11 → 3★, в ответах оставленные блоки и отзыв', async () => {
    const { seen, now } = progressSpy();
    const onDone = vi.fn();
    render(
      <ProgressProvider storage={storageWith(levelsOpen('mech'))}>
        <AiPortContext.Provider value={offlineAiPort}>
          <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
            <LevelRunner def={level4} company={companyName('mech')} onDone={onDone} />
            <ProgressProbe onProgress={seen} />
          </GameScreen>
        </AiPortContext.Provider>
      </ProgressProvider>,
    );
    const expand = (text: string) => tpl(text, clusterVars('mech'));
    const panel = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });

    fireEvent.click(screen.getByRole('dialog', { name: /Уровень 4/ }));
    fireEvent.click(within(panel()).getByRole('button', { name: 'Дальше' }));
    fireEvent.click(within(panel()).getByRole('button', { name: uiScreens.advisor.ok }));

    // Виды резюме: три персонажа.
    for (const [who, kind] of [
      ['Студент', 'Функциональное'],
      ['Специалист', 'Хронологическое'],
      ['Бывший бухгалтер', 'Комбинированное'],
    ] as const) {
      expect(dialogSays()).toContain(who);
      fireEvent.click(option(kind));
    }

    // Своё резюме: каждый блок — оставить или убрать.
    expect(dialogSays()).toContain('реши: оставить или убрать');
    enter();
    for (const block of RESUME_BLOCKS) {
      expect(dialogSays()).toContain(expand(block.text));
      fireEvent.click(option(block.keep ? 'Оставить' : 'Убрать'));
    }
    expect(await within(panel()).findByText(REVIEW_TEXTS.clean)).toBeInTheDocument();
    expect(dialogSays()).toContain('Резюме на одну страницу готово');
    enter();

    await waitFor(() => {
      expect(now().levels.level4).toMatchObject({ stars: 3, score: 11, max: 11, done: true });
    });
    const answers = now().levels.level4?.answers ?? {};
    expect(answers).toMatchObject({ review: REVIEW_TEXTS.clean, contacts: KEEP, hobby: 1 });
    expect(dialogSays()).toContain(level4.result.advisor[3]);
    const result = screen.getByRole('group', { name: uiGame.result.prompt });
    fireEvent.click(option(uiGame.result.next, within(result)));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
