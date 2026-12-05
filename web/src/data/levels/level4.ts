// Уровень 4 «Резюме» (T-22, ТЗ «Уровень 4»): общий для всех профессий, на обычных шагах движка.
// Часть 1 — три персонажа просят подобрать вид резюме (3 шага choice). Часть 2 — своё резюме:
// на каждый блок «оставить» или «убрать» (шаг choice на блок), потом «проверка рекрутера» —
// шаг ai (resume_review) с оставленными блоками. Порядок блоков не собираем (решение тикета).
import { resumeReviewRequest } from '@/ai/requests';
import type { AiContext, AiStepRequest, ChoiceStep, LevelDef } from '@/engine/types';
import { RATIO_RULE } from '@/logic/stars';

// ── виды резюме ──

const KINDS = {
  functional: 'Функциональное',
  chrono: 'Хронологическое',
  combined: 'Комбинированное',
};

const KINDS_HINT =
  'Функциональное — про навыки и проекты, хронологическое — опыт по годам, комбинированное — навыки и опыт вместе.';

// ── своё резюме ──

/** Блок резюме: оставить или убрать. */
export interface ResumeBlock {
  id: string;
  /** Подпись блока: «Навыки». */
  label: string;
  text: string;
  /** Нужен в резюме. */
  keep: boolean;
  /** Как назвать блок в отзыве без ИИ, со строчной: «хобби». */
  name: string;
  /** Советник при ошибке. */
  why: string;
}

/** 8 блоков, 4 лишних — ловушки ТЗ: хобби, личные данные, несерьёзная почта, 3 страницы. */
export const RESUME_BLOCKS: readonly ResumeBlock[] = [
  {
    id: 'contacts',
    label: 'Контакты',
    text: 'Алекс Ким, +7 700 000 00 00, alex.kim@mail.kz',
    keep: true,
    name: 'контакты',
    why: 'Без контактов рекрутер не сможет тебе позвонить. Имя, телефон и деловая почта нужны всегда.',
  },
  {
    id: 'hobby',
    label: 'Хобби',
    text: 'Сериалы, компьютерные игры, долгий сон по выходным',
    keep: false,
    name: 'хобби',
    why: 'Хобби без связи с работой рекрутеру не интересно и только занимает место.',
  },
  {
    id: 'position',
    label: 'Должность',
    text: '{profession}, стажёр или начинающий специалист',
    keep: true,
    name: 'должность',
    why: 'Рекрутер должен сразу видеть, на какую должность резюме. Без этого его отложат.',
  },
  {
    id: 'personal',
    label: 'Личное',
    text: 'Дата рождения, семейное положение, номер удостоверения личности',
    keep: false,
    name: 'личные данные',
    why: 'Личные данные сверх контактов в резюме не нужны, а номер документа опасно показывать.',
  },
  {
    id: 'education',
    label: 'Образование',
    text: 'Последний курс по профильной специальности, учебная практика',
    keep: true,
    name: 'образование',
    why: 'Для выпускника образование и практика — главное в резюме. Убирать их нельзя.',
  },
  {
    id: 'email',
    label: 'Почта для связи',
    text: 'kotik2005@mail.ru',
    keep: false,
    name: 'почта kotik2005@',
    why: 'Почта вида kotik2005@ выглядит несерьёзно. Хватит деловой почты в контактах.',
  },
  {
    id: 'skills',
    label: 'Навыки',
    text: 'Знания по специальности, учебные проекты, работа в команде',
    keep: true,
    name: 'навыки',
    why: 'Навыки показывают, что ты умеешь. Их рекрутер ищет в первую очередь.',
  },
  {
    id: 'bio',
    label: 'О себе',
    text: 'Подробная биография на 3 страницы: со школы и до сегодняшнего дня',
    keep: false,
    name: 'биография на 3 страницы',
    why: 'На резюме смотрят секунд 10. У выпускника резюме — одна страница, без биографии.',
  },
];

/** Варианты блока: 0 — оставить, 1 — убрать. */
export const KEEP = 0;
const KEEP_TEXT = 'Оставить';
const DROP_TEXT = 'Убрать';

/** Шаг choice для блока: в диалоге — сам блок, варианты — «Оставить» и «Убрать». */
function blockStep(block: ResumeBlock): ChoiceStep {
  const advisor = { text: block.why };
  return {
    kind: 'choice',
    id: block.id,
    prompt: `${block.label}: ${block.text}`,
    hint: 'Оставь то, что нужно рекрутеру: контакты, должность, образование, навыки. Убери то, что не о работе.',
    options: [
      { text: KEEP_TEXT, correct: block.keep, advisor: block.keep ? undefined : advisor },
      { text: DROP_TEXT, correct: !block.keep, advisor: block.keep ? advisor : undefined },
    ],
  };
}

/** Оставленные игроком блоки по порядку. */
export function keptBlocks(answers: Readonly<Record<string, unknown>>): ResumeBlock[] {
  return RESUME_BLOCKS.filter((b) => answers[b.id] === KEEP);
}

/** Отзыв без ИИ: лишнее, чего не хватает, или «чисто». */
export const REVIEW_TEXTS = {
  clean:
    'Чисто и по делу: контакты, должность, образование и навыки. За 10 секунд рекрутер увидит главное.',
  extra: (names: string) =>
    `Рекрутер сразу заметит лишнее: ${names}. Убери это — резюме станет чище.`,
  missing: (names: string) =>
    `Не хватает: ${names}. Без этого непонятно, кто ты и как с тобой связаться.`,
};

export function reviewFallback(kept: readonly ResumeBlock[]): string {
  const extra = kept.filter((b) => !b.keep).map((b) => b.name);
  const missing = RESUME_BLOCKS.filter((b) => b.keep && !kept.includes(b)).map((b) => b.name);
  const parts = [
    extra.length > 0 ? REVIEW_TEXTS.extra(extra.join(', ')) : '',
    missing.length > 0 ? REVIEW_TEXTS.missing(missing.join(', ')) : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : REVIEW_TEXTS.clean;
}

/** Шаг ai: оставленные блоки уходят в resume_review, ответ — в окне советника. */
export function reviewRequest(ctx: AiContext): AiStepRequest {
  const kept = keptBlocks(ctx.answers);
  const fallback = () => reviewFallback(kept);
  const { professionId } = ctx.progress;
  // Уровни открыты только после выбора профессии; если её нет — сервер ответит 400, будет заготовка.
  if (professionId === undefined) return { type: 'resume_review', data: {}, fallback };
  return resumeReviewRequest({
    professionId,
    resume: kept.map((b) => ctx.tpl(`${b.label}: ${b.text}`)),
    hollandAnswers: ctx.progress.holland.answers,
    fallback,
  });
}

// ── сам уровень ──

export const level4: LevelDef = {
  id: 'level4',
  speakers: { student: 'Студент', expert: 'Специалист', changer: 'Бывший бухгалтер' },
  intro: [
    { text: 'Резюме: сначала помоги трём знакомым выбрать вид резюме, потом собери своё.' },
    { text: 'Помни: рекрутер смотрит резюме секунд 10. Лишнее только мешает.', mood: 'hint' },
  ],
  parts: [
    {
      id: 'kinds',
      scene: {
        bg: 'bg-cards-table',
        actors: [
          { who: 'hero', sprite: 'hero-1', x: 0.14 },
          { who: 'student', sprite: 'npc-student', x: 0.42 },
          { who: 'expert', sprite: 'npc-experienced', x: 0.64 },
          { who: 'changer', sprite: 'npc-career-changer', x: 0.86 },
        ],
      },
      steps: [
        {
          kind: 'choice',
          id: 'student',
          speaker: 'student',
          prompt:
            'Я на последнем курсе. Опыта работы нет, зато есть учебные проекты и практика. Какое резюме мне написать?',
          hint: KINDS_HINT,
          options: [
            {
              text: KINDS.chrono,
              correct: false,
              advisor: {
                text: 'Хронологическое — это опыт работы по годам, а у студента его почти нет. Лучше показать навыки и проекты.',
              },
            },
            { text: KINDS.functional, correct: true },
            {
              text: KINDS.combined,
              correct: false,
              advisor: {
                text: 'Комбинированное — когда есть и стаж, и новые навыки. У студента стажа нет: подойдёт функциональное.',
              },
            },
          ],
        },
        {
          kind: 'choice',
          id: 'expert',
          speaker: 'expert',
          prompt:
            'Восемь лет в логистике: три компании, и в каждой — должность выше. Какое резюме выбрать?',
          hint: KINDS_HINT,
          options: [
            {
              text: KINDS.functional,
              correct: false,
              advisor: {
                text: 'Функциональное прячет опыт за списком навыков, и рекрутер насторожится. Ровный рост лучше показать по годам.',
              },
            },
            {
              text: KINDS.combined,
              correct: false,
              advisor: {
                text: 'Комбинированное — для смены профессии. Здесь опыт в одной сфере: хронологическое покажет рост по годам.',
              },
            },
            { text: KINDS.chrono, correct: true },
          ],
        },
        {
          kind: 'choice',
          id: 'changer',
          speaker: 'changer',
          prompt:
            'Десять лет в бухгалтерии, а теперь хочу в маркетинг. Есть курсы и два своих проекта. Какое резюме мне нужно?',
          hint: KINDS_HINT,
          options: [
            { text: KINDS.combined, correct: true },
            {
              text: KINDS.functional,
              correct: false,
              advisor: {
                text: 'Функциональное скроет десять лет работы, а это ценный опыт. Комбинированное покажет и новые навыки, и стаж.',
              },
            },
            {
              text: KINDS.chrono,
              correct: false,
              advisor: {
                text: 'Хронологическое выставит вперёд бухгалтерию, а не маркетинг. Комбинированное начнёт с новых навыков.',
              },
            },
          ],
        },
      ],
    },
    {
      id: 'resume',
      scene: {
        bg: 'bg-cards-table',
        actors: [{ who: 'hero', sprite: 'hero-1', x: 0.2 }],
      },
      steps: [
        {
          kind: 'line',
          speaker: 'narrator',
          text: 'Теперь твоё резюме на должность «{profession}». Про каждый блок реши: оставить или убрать.',
        },
        ...RESUME_BLOCKS.map(blockStep),
        {
          kind: 'ai',
          id: 'review',
          wait: 'Резюме готово. Советник смотрит на него глазами рекрутера...',
          request: reviewRequest,
        },
        {
          kind: 'line',
          speaker: 'narrator',
          text: 'Резюме на одну страницу готово. С ним уже можно откликаться на вакансии.',
        },
      ],
    },
  ],
  stars: RATIO_RULE,
  result: {
    advisor: {
      1: 'Резюме пока путаное. Перечитай мои советы: какой вид кому подходит и что убрать.',
      2: 'Хорошо! Виды резюме ты различаешь, осталось чуть строже отбирать блоки.',
      3: 'Отлично: верные виды резюме и чистое резюме без лишнего. Рекрутер это оценит.',
    },
  },
};
