import { describe, expect, it } from 'vitest';
import prompts from '../../../docs/prompts.md?raw';
import professions from '../../../shared/professions.json';
import {
  ADVISOR_MONEY_RE,
  advisorChatTexts,
  fallbackPlanTexts,
  heurEvalNotes,
  heurEvalPatterns,
  hintText,
  HR_EXPERIENCE_RE,
  hrReactionTexts,
  INTERVIEW_CRITERIA,
  profileNoteText,
  whyFeedbackText,
} from '@/data/fallbacks';
import type { RiasecKey } from '@/state/types';
import { hasGlyph } from '@/ui/text/measure';
import {
  advisorChatFallback,
  fallbackPlan,
  heurEval,
  hintFallback,
  hrReactionFallback,
  profileNoteFallback,
  whyFeedbackFallback,
} from './fallbacks';

function profession(id: string) {
  const found = professions.find((p) => p.id === id);
  if (!found) throw new Error(`нет профессии ${id}`);
  return found;
}

const dev = profession('dev');
const mech = profession('mech');

/** n слов «слово». */
const filler = (n: number) => Array.from({ length: n }, () => 'слово').join(' ');

describe('тексты символ в символ как в docs/prompts.md', () => {
  it('profile_note — длинный вариант', () => {
    expect(prompts).toContain(
      profileNoteText({
        type1: '{{type1.nameLower}}',
        type2: '{{type2.nameLower}}',
        interests1: '{{type1.interests}}',
        interests2: '{{type2.interests}}',
      }),
    );
  });

  it('why_feedback', () => {
    expect(prompts).toContain(
      whyFeedbackText({
        dutyLower: '{{profession.dutyLower}}',
        skills2: '{{profession.skills2}}',
      }),
    );
  });

  it('hr_reaction — 3 заготовки и регэксп', () => {
    for (const text of Object.values(hrReactionTexts)) expect(prompts).toContain(`«${text}»`);
    expect(prompts).toContain(`\`${HR_EXPERIENCE_RE.toString()}\``);
  });

  it('hint', () => {
    expect(prompts).toContain(hintText);
  });

  it('advisor_chat', () => {
    expect(prompts).toContain(`${advisorChatTexts.prefix}{{tail}}`);
    expect(prompts).toContain(`«${advisorChatTexts.money}»`);
    expect(prompts).toContain(`\`${ADVISOR_MONEY_RE.toString()}\``);
  });

  it('heurEval — регэкспы, критерии, сильные стороны и что улучшить', () => {
    for (const re of Object.values(heurEvalPatterns)) {
      expect(prompts).toContain(`\`${re.toString()}\``);
    }
    for (const criterion of INTERVIEW_CRITERIA) expect(prompts).toContain(`| ${criterion} |`);
    for (const note of Object.values(heurEvalNotes)) {
      expect(prompts).toContain(`| ${note.strength} | ${note.improve} |`);
    }
  });

  it('fallbackPlan', () => {
    const t = fallbackPlanTexts;
    const strings = [
      t.foundation.period,
      t.foundation.title,
      t.foundation.learn('{{sk.first2}}'),
      t.foundation.practice,
      t.foundation.portfolio,
      t.firstJob.period,
      t.firstJob.title('{{grow.0}}'),
      t.firstJob.apply('{{where.first}}'),
      '{{step2.action2}}',
      t.firstJob.review,
      t.nextStep.period,
      t.nextStep.title('{{grow.1}}'),
      t.nextStep.lead,
      t.nextStep.certify,
      '{{step3.action3}}',
      ...t.risks,
    ];
    for (const s of strings) expect(prompts).toContain(`"${s}"`);
    expect(prompts).toContain(`"first_step": "${t.firstStep('{{profession.name}}')}"`);
    expect(prompts).toContain(`${t.firstJob.develop('{{sk.rest}}')} (`);
    expect(prompts).toContain(`иначе — ${t.firstJob.mentor} |`);
    expect(prompts).toContain(
      `${t.nextStep.checkGoal('{{goal}}')}, иначе — ${t.nextStep.checkNoGoal} |`,
    );
  });

  it('все символы есть в пиксельном шрифте', () => {
    const plan = fallbackPlan(dev, ['Тайм-менеджмент'], 'цель');
    const texts = [
      profileNoteFallback(['R', 'I', 'A', 'S', 'E', 'C']),
      whyFeedbackFallback(dev),
      ...Object.values(hrReactionTexts),
      hintText,
      advisorChatFallback('зарплата', ''),
      ...heurEval(dev.name, ['', '', '']).improve,
      ...heurEval(dev.name, [filler(40), filler(40), filler(40)]).strengths,
      ...INTERVIEW_CRITERIA,
      ...plan.steps.flatMap((s) => [s.period, s.title, ...s.actions]),
      ...plan.risks,
      plan.first_step,
    ];
    const missing = new Set<string>();
    for (const text of texts) {
      for (const ch of text.replace(/\n/g, '')) if (!hasGlyph(ch)) missing.add(ch);
    }
    expect([...missing]).toEqual([]);
  });
});

describe('profileNoteFallback', () => {
  it('названия типов строчными и интересы после «: »', () => {
    expect(profileNoteFallback(['R', 'I', 'R', 'S', 'E', 'C'])).toBe(
      'Твои ведущие типы — реалистический и исследовательский. Это значит, что тебе может подойти работа, где сочетаются техника, работа руками, осязаемый результат и разбираться, как всё устроено, решать задачи. Это отправная точка: посмотри профессии на следующей станции и сравни их со своими ожиданиями.',
    );
  });

  it('берёт код по правилам holland.ts', () => {
    const answers: RiasecKey[] = ['C', 'C', 'E', 'E', 'A', 'R'];
    expect(profileNoteFallback(answers)).toContain('— предприимчивый и конвенциональный.');
  });
});

describe('whyFeedbackFallback', () => {
  it('обязанности строчными и два первых навыка', () => {
    expect(whyFeedbackFallback(dev)).toBe(
      'Хорошо, что ты объясняешь выбор своими словами. Сравни свои ожидания с реальными обязанностями: пишет серверную часть приложений, работает с базами данных, исправляет ошибки и ускоряет систему.\n\nВопросы для размышления:\n— Какие задачи в этой профессии тебе было бы интересно делать каждый день?\n— Что из ключевых навыков (Язык программирования (Go, Python, Java), SQL и базы данных) у тебя уже есть, а что придётся развивать?',
    );
  });
});

describe('hrReactionFallback', () => {
  it('меньше 12 слов — коротковато, даже если есть пример', () => {
    expect(hrReactionFallback(`например ${filler(10)}`)).toBe(hrReactionTexts.short);
    expect(hrReactionFallback('')).toBe(hrReactionTexts.short);
  });

  it('от 12 слов и слова об опыте — опора на опыт', () => {
    expect(hrReactionFallback(`Однажды ${filler(11)}`)).toBe(hrReactionTexts.experience);
    // ищет и внутри слов, без учёта регистра
    expect(hrReactionFallback(`Я СДЕЛАЛА ${filler(10)}`)).toBe(hrReactionTexts.experience);
    expect(hrReactionFallback(`${filler(11)} была`)).toBe(hrReactionTexts.experience);
  });

  it('от 12 слов без опыта — «Понятно»', () => {
    expect(hrReactionFallback(filler(12))).toBe(hrReactionTexts.other);
  });

  it('слова считаются как words(): пробелы по краям и подряд не мешают', () => {
    expect(hrReactionFallback(`  ${filler(12).replace(/ /g, '   ')}  `)).toBe(
      hrReactionTexts.other,
    );
  });
});

describe('hintFallback', () => {
  it('заготовка STAR', () => {
    expect(hintFallback()).toBe(hintText);
  });
});

describe('advisorChatFallback', () => {
  it('про деньги и вакансии — отсылка к enbek.kz и hh.kz', () => {
    for (const q of [
      'Какая зарплата?',
      'Сколько ЗАРАБАТЫВАЮТ?',
      'Где вакансии',
      'оклад',
      'доход',
    ]) {
      expect(advisorChatFallback(q, 'подсказка')).toBe(
        'Сейчас ИИ недоступен, поэтому отвечу коротко. Зарплаты и вакансии я не придумываю: актуальные данные смотри на enbek.kz и hh.kz.',
      );
    }
  });

  it('иначе — подсказка этапа', () => {
    expect(advisorChatFallback('Что дальше?', 'Подсказка этапа.')).toBe(
      'Сейчас ИИ недоступен, поэтому отвечу коротко. Подсказка этапа.',
    );
  });
});

describe('heurEval', () => {
  const score = (answers: string[], name = mech.name) => heurEval(name, answers).scores;

  it('пустые ответы', () => {
    expect(heurEval(mech.name, ['', '', ''])).toEqual({
      scores: {
        Полнота: 1,
        Аргументация: 1,
        'Примеры из опыта': 1,
        Уверенность: 4,
        'Соответствие профессии': 2,
      },
      strengths: ['Звучишь уверенно'],
      improve: [
        'Раскрывай ответы подробнее: 4–6 предложений на вопрос',
        'Опирайся на конкретные случаи: ситуация → действие → результат',
        'Объясняй, почему поступаешь именно так',
      ],
      verdict: '',
      src: 'rules',
    });
  });

  it('критерии в порядке docs/api.md', () => {
    expect(Object.keys(score(['', '', '']))).toEqual([...INTERVIEW_CRITERIA]);
  });

  it('Полнота: слов во всех ответах / 3 / 8, половина вверх', () => {
    // 60 / 24 = 2,5 → 3; 108 / 24 = 4,5 → 5; 300 / 24 → 5 (не больше 5)
    expect(score([filler(20), filler(20), filler(20)]).Полнота).toBe(3);
    expect(score([filler(36), filler(36), filler(36)]).Полнота).toBe(5);
    expect(score([filler(100), filler(100), filler(100)]).Полнота).toBe(5);
    expect(score([filler(10), filler(10), filler(10)]).Полнота).toBe(1);
  });

  it('Аргументация: 1 + 1,3 × ответов с аргументом', () => {
    const r = 'я так решил, потому что это важно';
    expect(score([r, '', '']).Аргументация).toBe(2); // 2,3
    expect(score([r, 'чтобы успеть', '']).Аргументация).toBe(4); // 3,6
    expect(score([r, 'Во-первых', 'в итоге']).Аргументация).toBe(5); // 4,9
  });

  it('Примеры из опыта: 1 + 1,3 × ответов с примером', () => {
    expect(score(['на практике я чинил станок', '', ''])['Примеры из опыта']).toBe(2);
    expect(score(['опыт', 'в проекте', 'в школе'])['Примеры из опыта']).toBe(5);
  });

  it('особенность прототипа: «был» на кириллице не считается примером', () => {
    expect(score(['я был старостой', 'была стажировка', 'было дело'])['Примеры из опыта']).toBe(1);
  });

  it('Уверенность: 5 − 1,5 × неуверенных − 1 за короткий ответ', () => {
    const long = filler(8);
    expect(score([long, long, long]).Уверенность).toBe(5);
    expect(score([`${long} наверное`, long, long]).Уверенность).toBe(4); // 3,5 → 4
    expect(score([`${long} не знаю`, `${long} может быть`, long]).Уверенность).toBe(2);
    expect(score([`${long} не знаю`, filler(7), long]).Уверенность).toBe(3); // 2,5 → 3
    expect(score(['не знаю', 'наверное', 'без понятия']).Уверенность).toBe(1); // −0,5 → 1
  });

  it('Соответствие профессии: 2 + название в первом ответе + 20 слов и аргумент во втором', () => {
    const second = `${filler(19)} потому`;
    expect(score(['Хочу стать инженером', second, ''])['Соответствие профессии']).toBe(5);
    expect(score(['Хочу стать инженером', '', ''])['Соответствие профессии']).toBe(3);
    expect(score(['', filler(20), ''])['Соответствие профессии']).toBe(3);
    expect(score(['', 'потому', ''])['Соответствие профессии']).toBe(3);
    // первые 5 символов первого слова названия: «HR-менеджер» → «hr-ме»
    expect(score(['Я HR-менеджер', '', ''], 'HR-менеджер')['Соответствие профессии']).toBe(3);
    expect(
      score(['Я журналист', '', ''], 'Журналист / контент-менеджер')['Соответствие профессии'],
    ).toBe(3);
  });

  it('сильные стороны и что улучшить — по порогам 4, 3, 3, 4', () => {
    const answers = [
      `${filler(30)} инженер, например на практике, потому что`,
      `${filler(30)} когда, чтобы`,
      `${filler(30)} опыт, так как`,
    ];
    const result = heurEval(mech.name, answers);
    expect(result.strengths).toEqual([
      'Ответы развёрнутые',
      'Есть примеры из опыта',
      'Объясняешь свои решения',
      'Звучишь уверенно',
    ]);
    expect(result.improve).toEqual([]);
  });

  it('меньше трёх ответов не падает', () => {
    expect(heurEval(mech.name, []).src).toBe('rules');
  });
});

describe('fallbackPlan', () => {
  it('без выбранных навыков и без цели', () => {
    expect(fallbackPlan(mech, [], '')).toEqual({
      steps: [
        {
          period: '0–1 год',
          title: 'Фундамент',
          actions: [
            'Освоить: Инженерная графика (CAD), Технические расчёты',
            'Пройти практику или стажировку по профилю',
            'Собрать первые работы или кейсы в портфолио',
          ],
        },
        {
          period: '1–3 года',
          title: 'Первая работа: Инженер',
          actions: [
            'Устроиться: заводы или похожая организация',
            'Найти наставника в компании',
            'Раз в полгода обсуждать с руководителем свой рост',
          ],
        },
        {
          period: '3–5 лет',
          title: 'Следующая ступень: ведущий инженер',
          actions: [
            'Взять на себя ответственность за проект или участок',
            'Получить профильный сертификат или поступить в магистратуру',
            'Сверить прогресс с целью',
          ],
        },
      ],
      risks: [
        'Нехватка опыта на старте: решается практикой и стажировками',
        'Выгорание: важно планировать отдых и не браться за всё сразу',
      ],
      first_step: 'Найти 3 вакансии «Инженер-механик» на enbek.kz или hh.kz и выписать требования',
    });
  });

  it('больше двух навыков — «Развивать: остальные»; цель — в последнем действии', () => {
    const plan = fallbackPlan(
      dev,
      ['SQL и базы данных', 'Алгоритмы', 'Тайм-менеджмент', 'Английский язык'],
      '  Стать тимлидом  ',
    );
    expect(plan.steps[0]?.actions[0]).toBe('Освоить: SQL и базы данных, Алгоритмы');
    expect(plan.steps[1]?.title).toBe('Первая работа: Junior');
    expect(plan.steps[1]?.actions.slice(0, 2)).toEqual([
      'Устроиться: it-компании или похожая организация',
      'Развивать: Тайм-менеджмент, Английский язык',
    ]);
    expect(plan.steps[2]?.title).toBe('Следующая ступень: Middle');
    expect(plan.steps[2]?.actions[2]).toBe('Сверить прогресс с целью: Стать тимлидом');
  });

  it('один выбранный навык — только он, без навыков профессии', () => {
    expect(fallbackPlan(dev, ['Алгоритмы'], '').steps[0]?.actions[0]).toBe('Освоить: Алгоритмы');
  });

  it('одна ступень роста — она же следующая', () => {
    const plan = fallbackPlan({ ...dev, grow: 'Стажёр' }, [], '');
    expect(plan.steps[1]?.title).toBe('Первая работа: Стажёр');
    expect(plan.steps[2]?.title).toBe('Следующая ступень: Стажёр');
  });

  it('у каждой профессии ровно 3 периода с непустыми полями', () => {
    for (const p of professions) {
      const plan = fallbackPlan(p, [], '');
      expect(plan.steps).toHaveLength(3);
      for (const step of plan.steps) {
        expect(step.title.trim()).not.toBe('');
        expect(step.actions.every((a) => a.trim() !== '')).toBe(true);
      }
    }
  });
});
