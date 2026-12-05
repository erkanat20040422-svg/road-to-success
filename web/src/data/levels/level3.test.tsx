import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import professions from '../../../../shared/professions.json';
import { AiPortContext, offlineAiPort } from '@/ai/port';
import { FAIR_TIME_POINTS } from '@/data/clusters/types';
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
import { CARD_LINES, cardLines, cardTextWidth, PILES } from '@/mechanics/cards';
import { ProgressProvider } from '@/state';
import { choiceFits } from '@/ui/ChoicesLayout';
import { SCREEN_W } from '@/ui/layout';
import { hasGlyph } from '@/ui/text';
import { CARDS, FAIR, level3, pointsWord, sortCards } from './level3';
import { LEVELS } from './index';

const ids = professions.map((p) => p.id);

const missingGlyphs = (text: string) =>
  [...new Set(Array.from(text).filter((ch) => ch !== '\n' && !hasGlyph(ch)))].join(' ');

describe('уровень 3: данные', () => {
  it('в реестре уровней', () => {
    expect(LEVELS.level3).toBe(level3);
  });

  it.each(ids)('checkLevel пуст для профессии %s', (id) => {
    expect(checkLevel(level3, clusterVars(id))).toEqual([]);
  });

  it.each(ids)('карточки %s: 9 штук по 3 в стопке, влезают в сцену, символы шрифта', (id) => {
    const expand = (text: string) => tpl(text, clusterVars(id));
    const cards = sortCards(id);
    expect(cards).toHaveLength(9);
    for (const pile of PILES) expect(cards.filter((c) => c.pile === pile)).toHaveLength(3);
    for (const card of cards) {
      const lines = cardLines(card, cardTextWidth(SCREEN_W), expand, CARDS.noEmployer);
      expect(lines.length).toBeLessThanOrEqual(CARD_LINES);
      const wrong = CARDS.wrong(expand(CARDS.piles[card.pile]), expand(card.why));
      expect(missingGlyphs(lines.map((l) => l.text).join('') + wrong)).toBe('');
    }
  });

  it('ловушки ТЗ: миллион без опыта, плата за обучение, данные карты, нет компании', () => {
    const scam = sortCards('mech').filter((c) => c.pile === 'scam');
    const text = JSON.stringify(scam);
    expect(text).toContain('от 1 млн');
    expect(text).toContain('Обучение платное');
    expect(text).toContain('банковской карты');
    expect(scam.filter((c) => c.employer === '').length).toBeGreaterThan(0);
  });

  it.each(ids)('ярмарка %s: варианты помещаются, релевантные стенды — в 3 очка', (id) => {
    const expand = (text: string) => tpl(text, clusterVars(id));
    const stands = clusterContent(id).fairStands;
    const info = stands.map((s) => ({
      name: expand(s.name),
      about: expand(s.about),
      cost: s.cost,
    }));
    for (const s of info) expect(choiceFits(FAIR.option(s))).toBe(true);
    expect(choiceFits(FAIR.leave)).toBe(true);
    const relevant = stands.filter((s) => s.relevant);
    expect(relevant.reduce((sum, s) => sum + s.cost, 0)).toBeLessThanOrEqual(FAIR_TIME_POINTS);
    const texts = [
      FAIR.reminder(info),
      FAIR.choose(FAIR_TIME_POINTS),
      ...info.map((s) => FAIR.introduce(s) + FAIR.ask(s.name)),
    ];
    for (const text of texts) expect(missingGlyphs(text)).toBe('');
  });

  it('очки по-русски', () => {
    expect([0, 1, 2, 3].map(pointsWord)).toEqual(['0 очков', '1 очко', '2 очка', '3 очка']);
  });
});

/** «Дальше», пока в диалоге не появится текст: длинные реплики листаются по страницам. */
function advanceUntil(text: string) {
  for (let i = 0; i < 10 && !dialogSays().includes(text); i += 1) enter();
  expect(dialogSays()).toContain(text);
}

describe('уровень 3 на офлайн-порту', () => {
  beforeEach(() => {
    stubReducedMotion();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('все карточки верно и два релевантных стенда: 14 из 14 → 3★', async () => {
    const { seen, now } = progressSpy();
    const onDone = vi.fn();
    render(
      <ProgressProvider storage={storageWith(levelsOpen('mech'))}>
        <AiPortContext.Provider value={offlineAiPort}>
          <GameScreen onMap={vi.fn()} onRestart={vi.fn()}>
            <LevelRunner def={level3} company={companyName('mech')} onDone={onDone} />
            <ProgressProbe onProgress={seen} />
          </GameScreen>
        </AiPortContext.Provider>
      </ProgressProvider>,
    );
    const expand = (text: string) => tpl(text, clusterVars('mech'));
    const panel = () => screen.getByRole('complementary', { name: uiScreens.advisor.name });

    fireEvent.click(screen.getByRole('dialog', { name: /Уровень 3/ }));
    fireEvent.click(within(panel()).getByRole('button', { name: 'Дальше' }));
    fireEvent.click(within(panel()).getByRole('button', { name: uiScreens.advisor.ok }));

    // Карточки: каждая — на сцене, стопка — кнопкой; подозрительную советник объясняет.
    advanceUntil('Разложи их по трём стопкам');
    enter();
    const cards = sortCards('mech');
    cards.forEach((card, i) => {
      expect(dialogSays()).toContain(`Карточка ${String(i + 1)} из 9`);
      expect(screen.getByRole('region', { name: expand(card.title) })).toBeInTheDocument();
      fireEvent.click(option(CARDS.piles[card.pile]));
      if (card.pile !== 'scam') return;
      // Советник окном поверх карточки: объяснение и «Понятно».
      const modal = screen.getByRole('dialog', { name: uiScreens.advisor.name });
      expect(modal).toHaveTextContent(card.why);
      fireEvent.click(within(modal).getByRole('button', { name: uiScreens.advisor.ok }));
    });
    advanceUntil('Признаки обмана');
    enter();

    // Ярмарка: четыре стенда, потом два релевантных и удачный вопрос у каждого.
    advanceUntil('Ярмарка вакансий!');
    enter();
    const stands = clusterContent('mech').fairStands;
    for (const s of stands) {
      expect(dialogSays()).toContain(expand(s.about));
      enter();
    }
    const visits: { stand: string; question: string }[] = [];
    for (const s of stands.filter((x) => x.relevant)) {
      const info = { name: expand(s.name), about: expand(s.about), cost: s.cost };
      expect(dialogSays()).toContain('К какому стенду подойти?');
      fireEvent.click(option(FAIR.option(info)));
      expect(panel()).toHaveTextContent(s.why);
      const good = s.questions.find((q) => q.good);
      expect(dialogSays()).toContain(FAIR.ask(info.name));
      fireEvent.click(option(expand(good?.text ?? '')));
      visits.push({ stand: info.name, question: expand(good?.text ?? '') });
    }
    advanceUntil('Ярмарка закрывается');
    enter();

    await waitFor(() => {
      expect(now().levels.level3).toMatchObject({ stars: 3, score: 14, max: 14, done: true });
    });
    expect(now().levels.level3?.answers).toMatchObject({
      cards: cards.map((c) => c.pile),
      fair: visits,
    });
    expect(dialogSays()).toContain(level3.result.advisor[3]);
    const result = screen.getByRole('group', { name: uiGame.result.prompt });
    fireEvent.click(option(uiGame.result.next, within(result)));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
