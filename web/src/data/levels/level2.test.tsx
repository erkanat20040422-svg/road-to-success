import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import professions from '../../../../shared/professions.json';
import { AiPortContext, offlineAiPort } from '@/ai/port';
import { ACQUAINTANCES } from '@/data/clusters/types';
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
import { clusterContent, clusterVars, companyName } from '@/logic/cluster';
import { tpl } from '@/logic/tpl';
import { ProgressProvider } from '@/state';
import { choiceFits } from '@/ui/ChoicesLayout';
import { hasGlyph } from '@/ui/text';
import { BRIDGE, CAFE_QUESTIONS, level2, specialistFallback } from './level2';
import { LEVELS } from './index';

const ids = professions.map((p) => p.id);

const missingGlyphs = (text: string) =>
  [...new Set(Array.from(text).filter((ch) => ch !== '\n' && !hasGlyph(ch)))].join(' ');

describe('уровень 2: данные', () => {
  it('в реестре уровней', () => {
    expect(LEVELS.level2).toBe(level2);
  });

  it.each(ids)('checkLevel пуст для профессии %s', (id) => {
    expect(checkLevel(level2, clusterVars(id))).toEqual([]);
  });

  it.each(ids)('цепочка %s: подписи помещаются, тексты — символы шрифта', (id) => {
    const vars = clusterVars(id);
    const expand = (text: string) => tpl(text, vars);
    const bridge = clusterContent(id).bridge;
    const who = (k: (typeof ACQUAINTANCES)[number]) => expand(BRIDGE.who[k]);
    for (const k of ACQUAINTANCES) expect(choiceFits(who(k))).toBe(true);
    const person = (p: typeof bridge.middle) => ({
      name: p.name,
      role: expand(p.role),
      hint: expand(p.hint),
    });
    const texts = [
      BRIDGE.reminder(ACQUAINTANCES.map((k) => ({ who: who(k), hint: expand(bridge.hints[k]) }))),
      ...BRIDGE.chain(who(bridge.via), person(bridge.middle), person(bridge.specialist)),
      ...ACQUAINTANCES.map((k) => BRIDGE.wrong(who(k), who(bridge.via))),
    ];
    for (const text of texts) expect(missingGlyphs(text)).toBe('');
  });

  it('кофейня: 8 вопросов, 4 удачных, ловушки ТЗ; вопросы помещаются, у всех есть ответ', () => {
    expect(CAFE_QUESTIONS).toHaveLength(8);
    expect(CAFE_QUESTIONS.filter((q) => q.good)).toHaveLength(4);
    const bad = CAFE_QUESTIONS.filter((q) => !q.good).map((q) => q.text);
    expect(bad).toContain('Возьмёте меня к себе на работу?');
    expect(bad).toContain('Сколько вы получаете?');
    for (const q of CAFE_QUESTIONS) {
      expect(choiceFits(q.text)).toBe(true);
      expect(missingGlyphs(q.text + q.feedback + q.answer)).toBe('');
    }
  });
});

/** «Дальше», пока в диалоге не появится текст: длинные реплики листаются по страницам. */
function advanceUntil(text: string) {
  for (let i = 0; i < 10 && !dialogSays().includes(text); i += 1) enter();
  expect(dialogSays()).toContain(text);
}

describe('уровень 2 на офлайн-порту', () => {
  beforeEach(() => {
    stubReducedMotion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('верная цепочка и 3 удачных вопроса: 4 из 4 → 3★, ответы специалиста — заготовки', async () => {
    const { seen, now } = progressSpy();
    const onDone = vi.fn();
    render(
      <ProgressProvider storage={storageWith(levelsOpen('mech'))}>
        <AiPortContext.Provider value={offlineAiPort}>
          <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
            <LevelRunner def={level2} company={companyName('mech')} onDone={onDone} />
            <ProgressProbe onProgress={seen} />
          </GameScreen>
        </AiPortContext.Provider>
      </ProgressProvider>,
    );
    const vars = clusterVars('mech');
    const expand = (text: string) => tpl(text, vars);
    const bridge = clusterContent('mech').bridge;
    const panel = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });

    fireEvent.click(screen.getByRole('dialog', { name: /Уровень 2/ }));
    expect(panel()).toHaveTextContent('Сеть связей');
    fireEvent.click(within(panel()).getByRole('button', { name: 'Дальше' }));
    fireEvent.click(within(panel()).getByRole('button', { name: uiScreens.advisor.ok }));

    // Карта знакомых: четверо по очереди, выбрать того, кто ближе к профессии, — цепочка.
    expect(dialogSays()).toContain('вот твои знакомые');
    enter();
    for (const k of ACQUAINTANCES) {
      expect(dialogSays()).toContain(expand(bridge.hints[k]));
      enter();
    }
    expect(dialogSays()).toContain('Через кого начать?');
    fireEvent.click(option(expand(BRIDGE.who[bridge.via])));
    expect(dialogSays()).toContain(bridge.middle.name);
    advanceUntil(bridge.specialist.name);
    advanceUntil('Встреча назначена');
    enter();

    // Кофейня: 3 удачных вопроса, ответы специалиста — по страницам в диалоге.
    expect(dialogSays()).toContain('Спрашивайте, что интересно');
    enter();
    const good = CAFE_QUESTIONS.filter((q) => q.good).slice(0, 3);
    for (const q of good) fireEvent.click(option(q.text));
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(panel()).toHaveTextContent(good[0]?.feedback ?? '');

    const answer = specialistFallback(
      good.map((q) => q.text),
      expand,
    );
    await waitFor(() => {
      expect(dialogSays()).toContain(good[0]?.answer ?? '');
    });
    expect(dialogSays()).toContain('Специалист');
    advanceUntil('Полчаса пролетели');
    enter();

    const saved = now().levels.level2;
    expect(saved).toMatchObject({ stars: 3, score: 4, max: 4, done: true });
    expect(saved?.answers).toMatchObject({
      chain: { picked: bridge.via, via: bridge.via },
      questions: good.map((q) => q.text),
      answers: answer,
    });
    expect(dialogSays()).toContain(level2.result.advisor[3]);
    const result = screen.getByRole('group', { name: uiGame.result.prompt });
    fireEvent.click(option(uiGame.result.next, within(result)));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
