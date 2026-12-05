import { describe, expect, it } from 'vitest';
import apiDoc from '../../../docs/api.md?raw';
import { hrReactionTexts, hintText, INTERVIEW_CRITERIA } from '@/data/fallbacks';
import { HINTS } from '@/data/hints';
import { fallbackPlan, heurEval, whyFeedbackFallback } from '@/logic/fallbacks';
import type { RiasecKey } from '@/state/types';
import {
  advisorChatRequest,
  AI_LIMITS,
  careerPlanRequest,
  clip,
  findProfession,
  hintRequest,
  hrReactionRequest,
  infoInterviewRequest,
  interviewEvalRequest,
  letterFeedbackRequest,
  parseCareerPlan,
  parseInterviewEval,
  pitchFeedbackRequest,
  profileNoteRequest,
  resumeReviewRequest,
  whyFeedbackRequest,
} from './requests';

const holland: RiasecKey[] = ['R', 'I', 'R', 'S', 'E', 'C'];
const levelFallback = () => 'заготовка уровня';
const wire = (r: { type: string; data: unknown }) => ({ type: r.type, data: r.data });
const long = (ch: string, n: number) => ch.repeat(n);

/** Примеры запросов `{ "type", "data" }` из docs/api.md, которые разбираются как JSON. */
function apiExamples(): { type: string; data: unknown }[] {
  const result: { type: string; data: unknown }[] = [];
  for (const m of apiDoc.matchAll(/```json\n([\s\S]*?)```/g)) {
    try {
      const value: unknown = JSON.parse(m[1] ?? '');
      if (typeof value === 'object' && value !== null && 'type' in value && 'data' in value) {
        result.push(value as { type: string; data: unknown });
      }
    } catch {
      // `{ … }` в заголовке — не JSON, пропускаем
    }
  }
  return result;
}

describe('примеры из docs/api.md', () => {
  const examples = apiExamples();

  it('в документе есть примеры profile_note и letter_feedback', () => {
    expect(examples.map((e) => e.type)).toEqual(['profile_note', 'letter_feedback']);
  });

  it('profile_note', () => {
    expect(wire(profileNoteRequest(['R', 'I', 'R', 'S', 'E', 'C']))).toEqual(examples[0]);
  });

  it('letter_feedback', () => {
    const request = letterFeedbackRequest({
      professionId: 'dev',
      letter: {
        subject: 'Стажировка в отделе разработки',
        greeting: 'Здравствуйте, Айгерим!',
        about: 'Меня зовут Данияр, я студент 3 курса…',
        purpose: 'Хочу узнать, есть ли у вас летняя стажировка…',
        signature: 'Данияр, daniyar.s@mail.kz',
      },
      fallback: levelFallback,
    });
    expect(wire(request)).toEqual(examples[1]);
  });
});

describe('data всех 11 типов по таблицам docs/api.md', () => {
  it('profile_note', () => {
    expect(wire(profileNoteRequest(holland))).toEqual({
      type: 'profile_note',
      data: { hollandAnswers: holland },
    });
  });

  it('why_feedback', () => {
    const r = whyFeedbackRequest({
      professionId: 'dev',
      why: '  Люблю задачи  ',
      hollandAnswers: holland,
    });
    expect(wire(r)).toEqual({
      type: 'why_feedback',
      data: { professionId: 'dev', why: 'Люблю задачи', hollandAnswers: holland },
    });
  });

  it('letter_feedback: нет слота — пустая строка, тест не пройден — поля нет', () => {
    const r = letterFeedbackRequest({
      professionId: 'mech',
      letter: { greeting: 'Привет!', signature: 'kotik2005@mail.ru' },
      hollandAnswers: ['R', 'I'],
      fallback: levelFallback,
    });
    expect(wire(r)).toEqual({
      type: 'letter_feedback',
      data: {
        professionId: 'mech',
        letter: {
          subject: '',
          greeting: 'Привет!',
          about: '',
          purpose: '',
          signature: 'kotik2005@mail.ru',
        },
      },
    });
  });

  it('letter_feedback: пройденный тест уходит', () => {
    const r = letterFeedbackRequest({
      professionId: 'mech',
      letter: { subject: 'Тема' },
      hollandAnswers: holland,
      fallback: levelFallback,
    });
    expect(r.data.hollandAnswers).toEqual(holland);
  });

  it('info_interview', () => {
    const r = infoInterviewRequest({
      professionId: 'doc',
      questions: [
        'Как выглядит ваш обычный день?',
        'Что важно уметь новичку?',
        'Как вы пришли в профессию?',
      ],
      fallback: levelFallback,
    });
    expect(wire(r)).toEqual({
      type: 'info_interview',
      data: {
        professionId: 'doc',
        questions: [
          'Как выглядит ваш обычный день?',
          'Что важно уметь новичку?',
          'Как вы пришли в профессию?',
        ],
      },
    });
  });

  it('resume_review', () => {
    const r = resumeReviewRequest({
      professionId: 'design',
      resume: ['Контакты', 'Образование', 'Портфолио'],
      fallback: levelFallback,
    });
    expect(wire(r)).toEqual({
      type: 'resume_review',
      data: { professionId: 'design', resume: ['Контакты', 'Образование', 'Портфолио'] },
    });
  });

  it('pitch_feedback', () => {
    const r = pitchFeedbackRequest({
      professionId: 'mkt',
      pitch: 'Меня зовут Аружан…',
      hollandAnswers: holland,
      fallback: levelFallback,
    });
    expect(wire(r)).toEqual({
      type: 'pitch_feedback',
      data: { professionId: 'mkt', pitch: 'Меня зовут Аружан…', hollandAnswers: holland },
    });
  });

  it('hr_reaction', () => {
    const r = hrReactionRequest({
      professionId: 'hr',
      questionIndex: 2,
      answer: 'Спокойно выслушаю',
    });
    expect(wire(r)).toEqual({
      type: 'hr_reaction',
      data: { professionId: 'hr', questionIndex: 2, answer: 'Спокойно выслушаю' },
    });
  });

  it('hint: interview — с questionIndex', () => {
    const r = hintRequest({
      step: 'interview',
      professionId: 'dev',
      questionIndex: 1,
      draft: 'Я бы…',
    });
    expect(wire(r)).toEqual({
      type: 'hint',
      data: { step: 'interview', professionId: 'dev', questionIndex: 1, draft: 'Я бы…' },
    });
  });

  it('hint: pitch, why, goal — без questionIndex; пустой черновик — поля нет', () => {
    for (const step of ['pitch', 'why', 'goal'] as const) {
      expect(wire(hintRequest({ step, professionId: 'acc', draft: '   ' }))).toEqual({
        type: 'hint',
        data: { step, professionId: 'acc' },
      });
    }
  });

  it('interview_eval', () => {
    const r = interviewEvalRequest({
      professionId: 'log',
      interviewAnswers: ['один', 'два', 'три'],
    });
    expect(wire(r)).toEqual({
      type: 'interview_eval',
      data: { professionId: 'log', interviewAnswers: ['один', 'два', 'три'] },
    });
  });

  it('career_plan', () => {
    const r = careerPlanRequest({
      professionId: 'dev',
      goal: 'Стать тимлидом',
      skills: ['Алгоритмы', 'Тайм-менеджмент'],
    });
    expect(wire(r)).toEqual({
      type: 'career_plan',
      data: {
        professionId: 'dev',
        goal: 'Стать тимлидом',
        skills: ['Алгоритмы', 'Тайм-менеджмент'],
      },
    });
  });

  it('advisor_chat: все поля', () => {
    const r = advisorChatRequest({
      stage: 'level1',
      history: [
        { role: 'advisor', text: 'Привет!' },
        { role: 'player', text: 'Что писать в теме?' },
      ],
      professionId: 'dev',
      hollandAnswers: holland,
      goal: 'Стать тимлидом',
    });
    expect(wire(r)).toEqual({
      type: 'advisor_chat',
      data: {
        stage: 'level1',
        history: [
          { role: 'advisor', text: 'Привет!' },
          { role: 'player', text: 'Что писать в теме?' },
        ],
        professionId: 'dev',
        hollandAnswers: holland,
        goal: 'Стать тимлидом',
      },
    });
  });

  it('advisor_chat: только обязательные поля, если профессии, теста и цели нет', () => {
    const r = advisorChatRequest({
      stage: 'start',
      history: [{ role: 'player', text: 'Как играть?' }],
      hollandAnswers: [],
      goal: '',
    });
    expect(wire(r)).toEqual({
      type: 'advisor_chat',
      data: { stage: 'start', history: [{ role: 'player', text: 'Как играть?' }] },
    });
  });

  it('advisor_chat: неизвестная профессия не уходит', () => {
    const r = advisorChatRequest({
      stage: 'self',
      history: [{ role: 'player', text: '?' }],
      professionId: 'astronaut',
    });
    expect(r.data).not.toHaveProperty('professionId');
  });

  it('неизвестная профессия у остальных типов — ошибка программы', () => {
    expect(() => findProfession('astronaut')).toThrow('astronaut');
    expect(() =>
      hrReactionRequest({ professionId: 'astronaut', questionIndex: 0, answer: 'да' }),
    ).toThrow();
  });
});

describe('лимиты обрезаются до отправки', () => {
  it('clip: пробелы по краям, кодовые точки, суррогатные пары не рвутся', () => {
    expect(clip('  абв  ', 10)).toBe('абв');
    expect(clip('абвгд', 3)).toBe('абв');
    expect(clip('😀😀😀', 2)).toBe('😀😀');
    expect(Array.from(clip(long('😀', 2000), 1500))).toHaveLength(1500);
  });

  it('текст игрока — 1500', () => {
    const text = long('я', 2000);
    const n = (v: unknown) => (typeof v === 'string' ? v.length : -1);
    expect(
      n(whyFeedbackRequest({ professionId: 'dev', why: text, hollandAnswers: holland }).data.why),
    ).toBe(1500);
    expect(
      n(
        pitchFeedbackRequest({ professionId: 'dev', pitch: text, fallback: levelFallback }).data
          .pitch,
      ),
    ).toBe(1500);
    expect(
      n(hrReactionRequest({ professionId: 'dev', questionIndex: 0, answer: text }).data.answer),
    ).toBe(1500);
    expect(n(hintRequest({ step: 'why', professionId: 'dev', draft: text }).data.draft)).toBe(1500);
    expect(
      n(careerPlanRequest({ professionId: 'dev', goal: text, skills: ['Алгоритмы'] }).data.goal),
    ).toBe(1500);
    expect(
      n(
        advisorChatRequest({ stage: 'plan', history: [{ role: 'player', text: '?' }], goal: text })
          .data.goal,
      ),
    ).toBe(1500);
    const answers = interviewEvalRequest({
      professionId: 'dev',
      interviewAnswers: [text, text, text],
    }).data.interviewAnswers as string[];
    expect(answers.map((a) => a.length)).toEqual([1500, 1500, 1500]);
  });

  it('ровно 1500 не режется', () => {
    const text = long('я', 1500);
    expect(
      hrReactionRequest({ professionId: 'dev', questionIndex: 0, answer: text }).data.answer,
    ).toBe(text);
  });

  it('слот письма — 300', () => {
    const r = letterFeedbackRequest({
      professionId: 'dev',
      letter: { about: long('б', 400) },
      fallback: levelFallback,
    });
    expect((r.data.letter as Record<string, string>).about).toHaveLength(300);
  });

  it('резюме — блоки по 300, не больше 8, пустые не уходят', () => {
    const blocks = ['', ...Array.from({ length: 10 }, (_, i) => `${String(i)}${long('р', 400)}`)];
    const resume = resumeReviewRequest({
      professionId: 'dev',
      resume: blocks,
      fallback: levelFallback,
    }).data.resume as string[];
    expect(resume).toHaveLength(AI_LIMITS.resumeBlocks);
    expect(resume.every((b) => b.length === 300)).toBe(true);
    expect(resume[0]?.startsWith('0')).toBe(true);
  });

  it('info_interview — ровно 3 вопроса по 300', () => {
    const questions = infoInterviewRequest({
      professionId: 'dev',
      questions: ['один', ' ', 'два', long('т', 400), 'четыре', 'пять'],
      fallback: levelFallback,
    }).data.questions as string[];
    expect(questions).toHaveLength(3);
    expect(questions.slice(0, 2)).toEqual(['один', 'два']);
    expect(questions[2]).toHaveLength(300);
  });

  it('interview_eval — не больше 3 ответов', () => {
    const r = interviewEvalRequest({ professionId: 'dev', interviewAnswers: ['1', '2', '3', '4'] });
    expect(r.data.interviewAnswers).toEqual(['1', '2', '3']);
  });

  it('career_plan — навыки без повторов, не больше 4', () => {
    const r = careerPlanRequest({
      professionId: 'dev',
      goal: 'цель',
      skills: [
        'Алгоритмы',
        'Алгоритмы',
        'SQL и базы данных',
        'Тайм-менеджмент',
        'Английский язык',
        'Работа в команде',
      ],
    });
    expect(r.data.skills).toEqual([
      'Алгоритмы',
      'SQL и базы данных',
      'Тайм-менеджмент',
      'Английский язык',
    ]);
  });

  it('advisor_chat — 6 последних непустых реплик по 500', () => {
    const history = Array.from({ length: 9 }, (_, i) => ({
      role: i % 2 === 0 ? ('player' as const) : ('advisor' as const),
      text: `${String(i)}${long('ч', 600)}`,
    }));
    history.splice(7, 0, { role: 'advisor', text: '   ' });
    const sent = advisorChatRequest({ stage: 'level5', history }).data.history as {
      role: string;
      text: string;
    }[];
    expect(sent).toHaveLength(AI_LIMITS.chatHistory);
    expect(sent.map((l) => l.text[0])).toEqual(['3', '4', '5', '6', '7', '8']);
    expect(sent.every((l) => l.text.length === 500)).toBe(true);
    expect(sent.at(-1)?.role).toBe('player');
  });
});

describe('фолбэки запросов', () => {
  it('profile_note и why_feedback — заготовки прототипа', () => {
    expect(profileNoteRequest(holland).fallback()).toMatch(
      /^Твои ведущие типы — реалистический и исследовательский\./,
    );
    expect(
      whyFeedbackRequest({ professionId: 'dev', why: 'x', hollandAnswers: holland }).fallback(),
    ).toBe(whyFeedbackFallback(findProfession('dev')));
  });

  it('уровни 1, 2, 4, 5 — заготовка, которую передал уровень', () => {
    const p = { professionId: 'dev', fallback: levelFallback };
    expect(letterFeedbackRequest({ ...p, letter: {} }).fallback()).toBe('заготовка уровня');
    expect(infoInterviewRequest({ ...p, questions: [] }).fallback()).toBe('заготовка уровня');
    expect(resumeReviewRequest({ ...p, resume: [] }).fallback()).toBe('заготовка уровня');
    expect(pitchFeedbackRequest({ ...p, pitch: '' }).fallback()).toBe('заготовка уровня');
  });

  it('hr_reaction — правило по исходному ответу', () => {
    expect(
      hrReactionRequest({ professionId: 'dev', questionIndex: 0, answer: 'коротко' }).fallback(),
    ).toBe(hrReactionTexts.short);
  });

  it('hint — STAR по умолчанию, шаг может дать свою', () => {
    expect(
      hintRequest({ step: 'interview', professionId: 'dev', questionIndex: 0 }).fallback(),
    ).toBe(hintText);
    expect(
      hintRequest({ step: 'goal', professionId: 'dev', fallback: () => 'своя' }).fallback(),
    ).toBe('своя');
  });

  it('interview_eval — heurEval по тем же ответам, src: rules', () => {
    const answers = [
      'Хочу стать программистом',
      'Сначала найду причину, потому что важно',
      'Выслушаю',
    ];
    const value = interviewEvalRequest({
      professionId: 'dev',
      interviewAnswers: answers,
    }).fallback();
    expect(value).toEqual(heurEval('Программист (backend)', answers));
    expect(value.src).toBe('rules');
  });

  it('career_plan — fallbackPlan с теми же навыками и целью', () => {
    const r = careerPlanRequest({
      professionId: 'dev',
      goal: 'Стать тимлидом',
      skills: ['Алгоритмы'],
    });
    expect(r.fallback()).toEqual(
      fallbackPlan(findProfession('dev'), ['Алгоритмы'], 'Стать тимлидом'),
    );
  });

  it('advisor_chat — подсказка этапа, своя подсказка шага, про деньги', () => {
    const ask = (text: string, hint?: string) =>
      advisorChatRequest({
        stage: 'plan',
        history: [
          { role: 'player', text },
          { role: 'advisor', text: 'ответ' },
        ],
        ...(hint ? { hint } : {}),
      }).fallback();
    expect(ask('Что дальше?')).toBe(`Сейчас ИИ недоступен, поэтому отвечу коротко. ${HINTS.plan}`);
    expect(ask('Что дальше?', 'Подсказка шага.')).toBe(
      'Сейчас ИИ недоступен, поэтому отвечу коротко. Подсказка шага.',
    );
    expect(ask('Какая зарплата?')).toContain('enbek.kz');
  });
});

describe('parseInterviewEval', () => {
  const valid = {
    scores: {
      'Соответствие профессии': 3,
      Полнота: 4,
      Аргументация: 3,
      'Примеры из опыта': 2,
      Уверенность: 4,
      Лишний: 5,
    },
    strengths: ['Есть пример'],
    improve: [],
    verdict: 'Хорошее начало!',
    extra: true,
  };

  it('годный ответ → InterviewEval с src: ai, критерии по порядку, лишнее отброшено', () => {
    const result = parseInterviewEval(valid);
    expect(result).toEqual({
      scores: {
        Полнота: 4,
        Аргументация: 3,
        'Примеры из опыта': 2,
        Уверенность: 4,
        'Соответствие профессии': 3,
      },
      strengths: ['Есть пример'],
      improve: [],
      verdict: 'Хорошее начало!',
      src: 'ai',
    });
    expect(Object.keys(result?.scores ?? {})).toEqual([...INTERVIEW_CRITERIA]);
  });

  it('4.0 из JSON — целое, годится', () => {
    const raw: unknown = JSON.parse(JSON.stringify(valid).replace('"Полнота":4', '"Полнота":4.0'));
    expect(parseInterviewEval(raw)?.scores.Полнота).toBe(4);
  });

  it.each([
    ['не объект', 'текст'],
    ['null', null],
    ['нет scores', { ...valid, scores: undefined }],
    ['нет критерия', { ...valid, scores: { Полнота: 4 } }],
    ['дробная оценка', { ...valid, scores: { ...valid.scores, Полнота: 3.5 } }],
    ['оценка 0', { ...valid, scores: { ...valid.scores, Уверенность: 0 } }],
    ['оценка 6', { ...valid, scores: { ...valid.scores, Уверенность: 6 } }],
    ['оценка строкой', { ...valid, scores: { ...valid.scores, Уверенность: '4' } }],
    ['strengths не массив', { ...valid, strengths: 'да' }],
    ['пустая строка в improve', { ...valid, improve: [''] }],
    ['нет verdict', { ...valid, verdict: undefined }],
    ['пустой verdict', { ...valid, verdict: '  ' }],
  ])('%s → null', (_, raw) => {
    expect(parseInterviewEval(raw)).toBeNull();
  });
});

describe('parseCareerPlan', () => {
  const step = (period: string) => ({ period, title: 'Шаг', actions: ['Действие'], extra: 1 });
  const valid = {
    steps: [step('0–1 год'), step('1–3 года'), step('3–5 лет')],
    risks: ['Риск'],
    first_step: 'Найти вакансии',
    extra: 'x',
  };

  it('годный ответ → CareerPlan без лишних полей', () => {
    expect(parseCareerPlan(valid)).toEqual({
      steps: [
        { period: '0–1 год', title: 'Шаг', actions: ['Действие'] },
        { period: '1–3 года', title: 'Шаг', actions: ['Действие'] },
        { period: '3–5 лет', title: 'Шаг', actions: ['Действие'] },
      ],
      risks: ['Риск'],
      first_step: 'Найти вакансии',
    });
  });

  it('пустые риски допустимы', () => {
    expect(parseCareerPlan({ ...valid, risks: [] })?.risks).toEqual([]);
  });

  it.each([
    ['не объект', 42],
    ['2 шага (в прототипе хватало, у нас нет)', { ...valid, steps: valid.steps.slice(0, 2) }],
    ['4 шага', { ...valid, steps: [...valid.steps, step('5+')] }],
    ['шаг без title', { ...valid, steps: [step('a'), step('b'), { period: 'c', actions: ['x'] }] }],
    ['пустой period', { ...valid, steps: [step(''), step('b'), step('c')] }],
    [
      'пустые actions',
      { ...valid, steps: [step('a'), step('b'), { period: 'c', title: 't', actions: [] }] },
    ],
    [
      'пустое действие',
      { ...valid, steps: [step('a'), step('b'), { period: 'c', title: 't', actions: [''] }] },
    ],
    ['нет risks', { ...valid, risks: undefined }],
    ['нет first_step', { ...valid, first_step: '' }],
  ])('%s → null', (_, raw) => {
    expect(parseCareerPlan(raw)).toBeNull();
  });
});
