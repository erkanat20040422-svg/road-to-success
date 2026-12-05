// Уровень 2 «Сеть связей» (T-20, ТЗ «Уровень 2»): цепочка знакомых до специалиста и
// информационное интервью в кофейне. Цепочка — механика mechanics/bridge (ответ зависит от
// кластера профессии), вопросы — PickN, ответы специалиста — шаг ai (info_interview).
// Специалист говорит на «вы» и без глаголов прошедшего времени: в разных кластерах это то
// мужчина, то женщина.
import { infoInterviewRequest } from '@/ai/requests';
import type { PickOption } from '@/data/clusters/types';
import { mechanicStep, type AiContext, type AiStepRequest, type LevelDef } from '@/engine/types';
import { clusterContent, lowerFirst } from '@/logic/cluster';
import { RATIO_RULE } from '@/logic/stars';
import { Bridge, type BridgeConfig } from '@/mechanics/bridge';
import { PickN, type PickNConfig } from '@/mechanics/pickN';
import type { Progress } from '@/state';

// ── цепочка ──

export const BRIDGE: BridgeConfig = {
  bridge: (progress: Progress) => clusterContent(progress.professionId ?? '').bridge,
  who: {
    classmate: 'Одногруппник',
    teacher: 'Преподаватель',
    relative: 'Родственник',
    mentor: 'Руководитель практики',
  },
  reminder: (people) => people.map((p) => `${p.who}: ${lowerFirst(p.hint)}`).join('\n'),
  wrong: (who, via) =>
    `${who} — не самый короткий путь: связи с твоей профессией тут не видно. Короче всего через знакомого «${via}».`,
  chain: (via, middle, specialist) => [
    `${via}: «Есть человек, который поможет». Контакт: ${middle.name}, ${middle.role}. ${middle.hint}`,
    `${middle.name} знакомит со специалистом: ${specialist.name}, ${specialist.role}. ${specialist.hint}`,
  ],
};

// ── кофейня: вопросы информационного интервью ──

/** Вопрос для кофейни: вариант PickN и ответ специалиста без ИИ. */
export interface CafeQuestion extends PickOption {
  /** Ответ специалиста на «вы», 1–2 предложения: заготовка info_interview. */
  answer: string;
}

/** 8 вопросов, 4 удачных. Ловушки ТЗ: «Возьмёте меня к себе?», «Сколько вы получаете?». */
export const CAFE_QUESTIONS: readonly CafeQuestion[] = [
  {
    text: 'Как выглядит ваш обычный день?',
    good: true,
    feedback: 'Отличный вопрос: так ты узнаешь, из чего на деле состоит работа.',
    answer:
      'С утра — планёрка, потом основная работа и немного бумаг. Дни разные, поэтому скучно не бывает.',
  },
  {
    text: 'Возьмёте меня к себе на работу?',
    good: false,
    feedback:
      'Информационное интервью — не собеседование. Просьба о работе ставит собеседника в неловкое положение.',
    answer:
      'Решения о найме принимаю не я, да и встреча у нас о другом. Давайте лучше о самой профессии.',
  },
  {
    text: 'Что важно уметь новичку?',
    good: true,
    feedback: 'Удачно: ответ подскажет, что подтянуть уже сейчас.',
    answer:
      'Новичку важно не бояться спрашивать и доводить дело до конца. Остальному научат на месте.',
  },
  {
    text: 'Сколько вы получаете?',
    good: false,
    feedback: 'О чужой зарплате спрашивать невежливо. Уровень зарплат смотри на enbek.kz и hh.kz.',
    answer: 'Это личный вопрос. Зарплаты в профессии лучше посмотреть на enbek.kz и hh.kz.',
  },
  {
    text: 'Что в вашей работе самое трудное?',
    good: true,
    feedback: 'Хорошо: честный ответ покажет профессию без прикрас.',
    answer:
      'Самое трудное — отвечать за результат, когда сроки поджимают. Выручают команда и привычка планировать.',
  },
  {
    text: 'Порекомендуете меня своему начальнику?',
    good: false,
    feedback: 'Рано: вы знакомы полчаса. Сначала узнай о профессии, а связь сохрани на будущее.',
    answer:
      'Рекомендовать человека после получаса знакомства я не могу. Давайте сначала поговорим о деле.',
  },
  {
    text: 'Где лучше искать первую работу?',
    good: true,
    feedback: 'Полезный вопрос: опытный человек знает, где ищут новичков.',
    answer:
      'Смотрите стажировки на enbek.kz и hh.kz и спрашивайте у преподавателей. Многие находят первое место через знакомых.',
  },
  {
    text: 'Какие у вас проблемы с начальством?',
    good: false,
    feedback: 'Сплетни — неудачная тема: собеседник закроется. Спрашивай о работе, а не о людях.',
    answer: 'Об этом говорить не буду: это внутренние дела команды. Спросите лучше о работе.',
  },
];

export const CAFE: PickNConfig = {
  n: 3,
  options: CAFE_QUESTIONS,
  counter: (picked, n) => `Выбрано: ${String(picked)} из ${String(n)}.`,
  done: 'Готово',
  feedback: (question, why) => `«${question}» ${why}`,
};

/** Выбранные вопросы из ответов механики PickN: тексты по порядку выбора. */
export function pickedQuestions(answer: unknown): string[] {
  return Array.isArray(answer) ? answer.filter((q): q is string => typeof q === 'string') : [];
}

/** Ответ специалиста без ИИ: заготовки выбранных вопросов, абзацы через пустую строку. */
export function specialistFallback(questions: readonly string[], tpl: (text: string) => string) {
  const answers = questions.flatMap((text) => {
    const question = CAFE_QUESTIONS.find((q) => tpl(q.text) === text);
    return question ? [tpl(question.answer)] : [];
  });
  return answers.join('\n\n');
}

/** Шаг ai: специалист отвечает на выбранные вопросы репликой в диалоге. */
export function specialistRequest(ctx: AiContext): AiStepRequest {
  const questions = pickedQuestions(ctx.answers.questions);
  const fallback = () => specialistFallback(questions, ctx.tpl);
  const { professionId } = ctx.progress;
  // Уровни открыты только после выбора профессии; если её нет — сервер ответит 400, будет заготовка.
  if (professionId === undefined) {
    return { type: 'info_interview', data: {}, fallback, speaker: 'specialist' };
  }
  return {
    ...infoInterviewRequest({ professionId, questions, fallback }),
    speaker: 'specialist',
  };
}

// ── сам уровень ──

export const level2: LevelDef = {
  id: 'level2',
  speakers: { specialist: 'Специалист' },
  intro: [
    { text: 'Сеть связей: через знакомых найди специалиста по профессии «{profession}».' },
    {
      text: 'Потом информационное интервью. Это не собеседование: ты не просишь работу, а узнаёшь, как устроена профессия изнутри.',
      mood: 'hint',
    },
  ],
  parts: [
    {
      id: 'contacts',
      scene: {
        bg: 'bg-contacts-map',
        actors: [
          { who: 'hero', sprite: 'hero-1', x: 0.1 },
          { who: 'classmate', sprite: 'npc-classmate', x: 0.3 },
          { who: 'teacher', sprite: 'npc-teacher', x: 0.5 },
          { who: 'relative', sprite: 'npc-relative', x: 0.7 },
          { who: 'mentor', sprite: 'npc-supervisor', x: 0.9 },
        ],
      },
      steps: [
        {
          kind: 'line',
          speaker: 'narrator',
          text: 'Нужен человек, который работает по профессии. Начни с тех, кого знаешь сам: вот твои знакомые.',
        },
        mechanicStep({
          id: 'chain',
          prompt: 'Через кого начать? Выбери знакомого, который ближе всех к профессии.',
          hint: 'Ищи знакомого со связями в твоей профессии: через него цепочка до специалиста короче.',
          component: Bridge,
          config: BRIDGE,
        }),
        {
          kind: 'line',
          speaker: 'narrator',
          text: 'Встреча назначена: кофейня, полчаса. Подготовь вопросы.',
        },
      ],
    },
    {
      id: 'cafe',
      scene: {
        bg: 'bg-cafe',
        actors: [
          { who: 'hero', sprite: 'hero-1', x: 0.3 },
          { who: 'specialist', sprite: 'npc-specialist', x: 0.7 },
        ],
      },
      steps: [
        {
          kind: 'line',
          speaker: 'specialist',
          text: 'Здравствуйте! У меня есть полчаса. Спрашивайте, что интересно о профессии.',
        },
        mechanicStep({
          id: 'questions',
          prompt: 'Выбери 3 вопроса для информационного интервью.',
          hint: 'Спрашивай о самой профессии: каким бывает день, что важно уметь, где начинать. О работе для себя и о чужой зарплате не спрашивают.',
          component: PickN,
          config: CAFE,
        }),
        { kind: 'ai', id: 'answers', request: specialistRequest },
        {
          kind: 'line',
          speaker: 'narrator',
          text: 'Полчаса пролетели. Теперь у тебя есть знакомый в профессии и ответы из первых рук.',
        },
      ],
    },
  ],
  stars: RATIO_RULE,
  result: {
    advisor: {
      1: 'Связь есть, но путь вышел длинным, а вопросы — неудачными. Перечитай мои советы и попробуй ещё.',
      2: 'Хорошо! Специалист найден, разговор получился. Чуть точнее с вопросами — и будет отлично.',
      3: 'Отлично: короткая цепочка и вопросы по делу. Так и заводят полезные знакомства.',
    },
  },
};
