import { describe, expect, it } from 'vitest';
import professions from '../../../../shared/professions.json';
import skillsJson from '../../../../shared/skills.json';
import { planTexts, SOFT_SKILLS } from '@/data/screens/plan';
import { SAMPLE_PLAN } from '@/state/testing';
import { planPages, skillOptions, toggleSkill } from './plan';

describe('навыки плана', () => {
  it('общие навыки — канон shared/skills.json (сервер принимает только их и навыки профессии)', () => {
    expect(SOFT_SKILLS).toEqual(skillsJson.soft);
  });

  it('сначала навыки профессии, потом общие, без повторов', () => {
    const teach = professions.find((p) => p.id === 'teach');
    expect(teach?.skills).toContain('Публичные выступления');
    const options = skillOptions(teach?.skills ?? []);
    expect(options.slice(0, 4)).toEqual(teach?.skills);
    expect(options.filter((s) => s === 'Публичные выступления')).toHaveLength(1);
    expect(options).toHaveLength(8);
  });

  it('выбор с отменой: не больше четырёх', () => {
    let picked: string[] = [];
    for (const skill of ['a', 'b', 'c', 'd']) {
      const next = toggleSkill(picked, skill);
      expect(next.tooMany).toBe(false);
      picked = next.selected;
    }
    expect(picked).toEqual(['a', 'b', 'c', 'd']);

    const fifth = toggleSkill(picked, 'e');
    expect(fifth).toEqual({ selected: ['a', 'b', 'c', 'd'], tooMany: true });

    const undo = toggleSkill(picked, 'b');
    expect(undo).toEqual({ selected: ['a', 'c', 'd'], tooMany: false });
    expect(toggleSkill(undo.selected, 'e').selected).toEqual(['a', 'c', 'd', 'e']);
  });
});

describe('страницы плана', () => {
  it('периоды, риски, первый шаг на этой неделе', () => {
    const pages = planPages(SAMPLE_PLAN);
    expect(pages.map((p) => p.label)).toEqual([
      '0–1 год',
      '1–3 года',
      planTexts.show.risksLabel,
      planTexts.show.firstStepLabel,
    ]);
    expect(pages[0]?.text).toBe('0–1 год · Старт\n- Курс по основам\n- Учебный проект');
    expect(pages[2]?.text).toBe('Возможные трудности:\n- Выгорание');
    expect(pages[3]?.text).toBe('Первый шаг на этой неделе: Записаться на курс');
  });

  it('без рисков — страницы рисков нет', () => {
    const pages = planPages({ ...SAMPLE_PLAN, risks: [] });
    expect(pages.map((p) => p.label)).not.toContain(planTexts.show.risksLabel);
  });
});
