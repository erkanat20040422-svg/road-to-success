// Уровень 5 «Большой день» (T-19): питч в лифте, портфолио, собеседование с HR.
// ТЗ — docs/spec.md, «Уровень 5»; вопросы HR (ivQs), реакции и оценка — docs/prompts.md.
// Звёзды — по средней оценке HR (HR_RULE): ИИ или heurEval, если ИИ недоступен.
import {
  AI_LIMITS,
  findProfession,
  hintRequest,
  hrReactionRequest,
  interviewEvalRequest,
  pitchFeedbackRequest,
  type QuestionIndex,
} from '@/ai';
import { INTERVIEW_CRITERIA } from '@/data/fallbacks';
import type { PickOption } from '@/data/clusters/types';
import { mechanicStep, type LevelDef, type SceneDef } from '@/engine/types';
import { clusterContent } from '@/logic/cluster';
import { average, HR_RULE } from '@/logic/stars';
import { Interview } from '@/mechanics/interview';
import { PickN } from '@/mechanics/pickN';
import { Pitch } from '@/mechanics/pitch';
import type { InterviewEval, Progress } from '@/state';
import { words } from '@/ui/text';

// ── питч в лифте: заготовка отзыва (pitch_feedback без ИИ) ──

/** Секунд на питч (ТЗ). */
export const PITCH_SECONDS = 60;
/** Меньше стольких слов — «коротковато». */
export const PITCH_SHORT_WORDS = 15;
/** Больше стольких слов — длинновато для минуты (≈ 130–150 слов в минуту вслух). */
export const PITCH_LONG_WORDS = 150;
/** «Отправить» до конца времени — не меньше стольких слов. */
export const PITCH_MIN_WORDS = 5;

/**
 * Три части питча: кто я, что умею, чего хочу. Ищут и внутри слов («учусь», «умею», «хочу»).
 * Без `\b`: без флага `u` граница слова не знает кириллицу.
 */
export const pitchParts = {
  who: /зовут|учусь|учился|училась|студент|выпускни|оканчиваю|окончил|закончил|изучаю|по образованию|по специальности|колледж|универ|курс/i,
  can: /умею|могу|навык|опыт|практик|проект|сделал|делал|работал|знаю|владею|разбираюсь|научил|получается/i,
  want: /хочу|ищу|интерес|мечтаю|стремлюсь|планирую|готов|хотел|цель|буду рад/i,
};

/** Отзыв советника на питч без ИИ: что получилось, главное, что добавить, наводящий вопрос. */
export const pitchFallbackTexts = {
  empty:
    'Время вышло, а питч так и не прозвучал. Это нормально: в первый раз теряются многие. Попробуй три фразы: кто ты, что умеешь и чего хочешь. С чего ты начнёшь знакомство в следующий раз?',
  short:
    'Начало есть, но для минуты в лифте мало. Раскрой три части: кто ты, что умеешь и чего хочешь. Какой случай из учёбы или практики покажет, что ты умеешь?',
  noWho:
    'Хорошо, что ты говоришь о деле. Но собеседник пока не понял, кто ты: начни с имени и того, чему учишься. Как ты представишься одной фразой?',
  noCan:
    'Понятно, кто ты, — хорошее начало. Не хватает главного: что ты уже умеешь. Назови навык и пример, где он пригодился. Что у тебя получилось лучше всего за последний год?',
  noWant:
    'Ты рассказываешь, кто ты и что умеешь, — это сильная часть. Добавь, чего ты хочешь: какую работу ищешь и почему здесь. Чем тебя привлекает эта компания?',
  long: 'Всё нужное есть: кто ты, что умеешь и чего хочешь. Но для лифта длинновато: оставь 4–5 предложений. Какая одна мысль о тебе должна запомниться?',
  good: 'Хороший питч: понятно, кто ты, что умеешь и чего хочешь. Чтобы запомниться, добавь один конкретный пример. Какой случай лучше всего покажет твою сильную сторону?',
};

/**
 * pitch_feedback без ИИ: правила по порядку, срабатывает первое. Пусто → коротко
 * (< PITCH_SHORT_WORDS) → нет «кто я» → нет «что умею» → нет «чего хочу» → длинно → хорошо.
 */
export function pitchFallback(pitch: string): string {
  const t = pitchFallbackTexts;
  const n = words(pitch);
  if (n === 0) return t.empty;
  if (n < PITCH_SHORT_WORDS) return t.short;
  if (!pitchParts.who.test(pitch)) return t.noWho;
  if (!pitchParts.can.test(pitch)) return t.noCan;
  if (!pitchParts.want.test(pitch)) return t.noWant;
  if (n > PITCH_LONG_WORDS) return t.long;
  return t.good;
}

/** hint для шага `pitch` без ИИ: наводящие вопросы, без готовых формулировок. */
export const pitchHintFallback =
  'Представь, что лифт едет минуту. Кто ты: чему учишься или чем занимаешься? Какое дело у тебя уже получилось? Какую работу ты ищешь и почему?';

// ── портфолио ──

/**
 * Порядок работ кластера на экране: в данных T-23 сначала 3 удачные, потом 3 неудачные,
 * здесь они перемешаны (одинаково для всех, чтобы прохождение воспроизводилось).
 */
export const PORTFOLIO_ORDER = [3, 0, 4, 1, 2, 5] as const;

export function portfolioOptions(professionId: string): readonly PickOption[] {
  const all = clusterContent(professionId).portfolio;
  if (all.length !== PORTFOLIO_ORDER.length) return all;
  return PORTFOLIO_ORDER.flatMap((i) => all[i] ?? []);
}

// ── собеседование ──

/** Вопросы HR по порядку (ivQs, docs/prompts.md): второй — свой у каждой профессии. */
export function interviewQuestions(professionId: string): readonly [string, string, string] {
  const p = findProfession(professionId);
  return [
    `Расскажите немного о себе. Почему вас интересует профессия «${p.name}»?`,
    p.interviewQuestion,
    'Руководитель раскритиковал вашу работу при коллегах. Как вы отреагируете и что сделаете дальше?',
  ];
}

/** Ответ на собеседовании — не меньше стольких слов (как в прототипе). */
export const INTERVIEW_MIN_WORDS = 3;

/** «3,8» — средняя оценка с одним знаком и запятой. */
function decimal(value: number): string {
  return value.toFixed(1).replace('.', ',');
}

/** Оценка HR в окне советника: итог и вердикт, критерии, что получилось, что улучшить. */
export function interviewReport(evaluation: InterviewEval): string[] {
  const scores = INTERVIEW_CRITERIA.map((c) => evaluation.scores[c]);
  const avg = average(scores.filter((s): s is number => typeof s === 'number')) ?? 1;
  const source =
    evaluation.src === 'ai' ? 'оценка ИИ-HR' : 'оценка по упрощённым правилам (ИИ недоступен)';
  const head = `Оценка HR: ${decimal(avg)} из 5 — ${source}.`;
  const lines = [
    evaluation.verdict ? `${head}\n${evaluation.verdict}` : head,
    INTERVIEW_CRITERIA.map((c, i) => `${c}: ${String(scores[i] ?? '-')} из 5`).join('\n'),
  ];
  const list = (title: string, items: readonly string[]) =>
    `${title}\n${items.map((item) => `— ${item}`).join('\n')}`;
  if (evaluation.strengths.length > 0) lines.push(list('Что получилось:', evaluation.strengths));
  if (evaluation.improve.length > 0) lines.push(list('Что улучшить:', evaluation.improve));
  return lines;
}

/** Номер вопроса для запросов к ИИ: 0, 1 или 2. */
function questionIndex(index: number): QuestionIndex {
  if (index === 0 || index === 1 || index === 2) return index;
  throw new Error(`level5: no interview question ${String(index)}`);
}

// ── сам уровень ──

const professionIdOf = (progress: Progress): string => progress.professionId ?? '';

const HR = 'HR-менеджер';

export const elevatorScene: SceneDef = {
  bg: 'bg-elevator',
  actors: [
    { who: 'hero', sprite: 'hero-1', x: 0.4 },
    { who: 'hr', sprite: 'npc-hr', x: 0.6 },
  ],
};

export const meetingScene: SceneDef = {
  bg: 'bg-meeting-room',
  actors: [
    { who: 'hero', sprite: 'hero-1', x: 0.3 },
    { who: 'hr', sprite: 'npc-hr', x: 0.7 },
  ],
};

export const level5: LevelDef = {
  id: 'level5',
  speakers: { hr: HR },
  intro: [
    {
      text: 'Большой день: собеседование в {company}. Сначала питч в лифте, потом портфолио и три вопроса HR.',
    },
    {
      text: 'Отвечай своими словами. Кнопка «Подсказка» на сцене — мой наводящий вопрос, но готовых ответов не будет.',
      mood: 'hint',
    },
  ],
  parts: [
    {
      id: 'elevator',
      scene: elevatorScene,
      steps: [
        {
          kind: 'line',
          speaker: 'hr',
          text: 'Доброе утро! Вы к нам на собеседование? Я его и проведу. Расскажите о себе, пока едем.',
        },
        mechanicStep({
          id: 'pitch',
          prompt: `Питч в лифте: кто ты, что умеешь и чего хочешь. ${String(PITCH_SECONDS)} секунд пойдут с первой буквы.`,
          hint: 'Три части питча: кто ты, что умеешь, чего хочешь. «Подсказка» в углу сцены — мой вопрос к твоему черновику.',
          component: Pitch,
          config: {
            scene: elevatorScene,
            seconds: PITCH_SECONDS,
            floors: [1, 12],
            minWords: PITCH_MIN_WORDS,
            maxChars: AI_LIMITS.playerText,
            texts: {
              placeholder: 'Кто ты, что умеешь и чего хочешь',
              tooShort: `Коротковато для питча: напиши хотя бы ${String(PITCH_MIN_WORDS)} слов.`,
              floor: (n: number) => `Этаж ${String(n)}`,
              hint: 'Подсказка',
              sent: 'Двери открываются. Советник читает твой питч…',
              timeUp: 'Время вышло: лифт приехал. Советник читает твой питч…',
            },
            feedback: ({ progress, text }) =>
              pitchFeedbackRequest({
                professionId: professionIdOf(progress),
                pitch: text,
                hollandAnswers: progress.holland.answers,
                fallback: () => pitchFallback(text),
              }),
            hint: ({ progress, text }) =>
              hintRequest({
                step: 'pitch',
                professionId: professionIdOf(progress),
                draft: text,
                fallback: () => pitchHintFallback,
              }),
          },
        }),
      ],
    },
    {
      id: 'portfolio',
      scene: meetingScene,
      steps: [
        {
          kind: 'line',
          speaker: 'hr',
          text: 'Проходите. Пока я готовлю вопросы, покажите портфолио: три работы под нашу вакансию.',
        },
        mechanicStep({
          id: 'portfolio',
          prompt: 'Выбери 3 работы для портфолио под вакансию «{profession}».',
          hint: 'Бери то, что относится к вакансии и показывает твою работу: учёбу, практику, проекты. Хобби и чужие работы не подойдут.',
          component: PickN,
          config: {
            n: 3,
            options: (progress: Progress) => portfolioOptions(professionIdOf(progress)),
            counter: (picked: number, n: number) => `Выбрано: ${String(picked)} из ${String(n)}.`,
            done: 'Готово',
            feedback: (work: string, why: string) => `«${work}». ${why}`,
          },
        }),
      ],
    },
    {
      id: 'interview',
      scene: meetingScene,
      steps: [
        {
          kind: 'line',
          speaker: 'hr',
          text: 'Спасибо, портфолио посмотрю внимательно. Теперь собеседование: у меня три вопроса.',
        },
        mechanicStep({
          id: 'interview',
          hint: 'Отвечай по методу STAR: ситуация, задача, действие, результат. «Подсказка» в углу сцены — мой вопрос к твоему черновику.',
          component: Interview,
          config: {
            scene: meetingScene,
            hr: { id: 'hr', name: HR },
            questions: ({ progress }) => interviewQuestions(professionIdOf(progress)),
            minWords: INTERVIEW_MIN_WORDS,
            maxChars: AI_LIMITS.playerText,
            texts: {
              placeholder: 'Лучше всего работают примеры: ситуация → действие → результат',
              tooShort: `Ответ слишком короткий: напиши хотя бы ${String(INTERVIEW_MIN_WORDS)} слова.`,
              hint: 'Подсказка',
              wait: '...',
              evaluating: 'Благодарю за ответы. Минуту, подведу итоги.',
              closing: 'Спасибо за встречу! Мы свяжемся с вами в течение недели.',
              report: interviewReport,
            },
            reaction: ({ progress, index, answer }) => ({
              ...hrReactionRequest({
                professionId: professionIdOf(progress),
                questionIndex: questionIndex(index),
                answer,
              }),
              speaker: 'hr',
            }),
            hint: ({ progress, index, draft }) =>
              hintRequest({
                step: 'interview',
                professionId: professionIdOf(progress),
                questionIndex: questionIndex(index),
                draft,
              }),
            evaluate: ({ progress, answers }) =>
              interviewEvalRequest({
                professionId: professionIdOf(progress),
                interviewAnswers: answers,
              }),
          },
        }),
      ],
    },
  ],
  stars: HR_RULE,
  result: {
    advisor: {
      1: 'Собеседование — навык, он растёт с практикой. Перечитай советы HR и попробуй ещё раз.',
      2: 'Неплохо: сильные стороны видны. Добавь конкретных примеров, и будет ещё увереннее.',
      3: 'Отличное собеседование: уверенно и с примерами. С этим можно идти на настоящую встречу.',
    },
  },
};
