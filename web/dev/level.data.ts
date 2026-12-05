// Демо-уровень T-12: только для разработки и тестов движка, в игру не попадает.
// Две части, все виды шагов, механика «выбери 2 из 4». Пример того, как описывать LevelDef.
import { mechanicStep, type LevelDef } from '@/engine/types';
import { RATIO_RULE } from '@/logic/stars';
import { PickN } from './level.pick';

export const DEMO_COMPANY = 'Медиахолдинг «Новый горизонт»';

/** Ответы «модели» для порта с задержкой (?ai=slow и тесты). */
export function demoAiAnswer(type: string): string | undefined {
  if (type === 'pitch_feedback') return 'Модель: коротко и по делу. Добавь, чем ты полезен.';
  if (type === 'info_interview')
    return 'Модель: первый год — это учёба на ходу. Не бойся спрашивать.';
  return undefined;
}

export const DEMO_FALLBACK = {
  pitch: 'Заготовка: хорошее начало. Скажи, что ты уже умеешь и чем полезен компании.',
  interview: 'Заготовка: первый год самый трудный. Ищи наставника и учись у коллег.',
};

export const demoLevel: LevelDef = {
  id: 'level1',
  speakers: {
    secretary: 'Секретарь',
    specialist: 'Специалист',
  },
  intro: [
    { text: 'Это демо движка: две части и все виды шагов.' },
    { text: 'Ошибайся смело: я объясню, что не так.', mood: 'hint' },
  ],
  parts: [
    {
      id: 'call',
      scene: {
        bg: 'bg-desk-phone',
        actors: [
          { who: 'hero', sprite: 'hero-1', x: 0.3 },
          { who: 'secretary', sprite: 'npc-secretary', x: 0.72 },
        ],
      },
      steps: [
        { kind: 'line', speaker: 'secretary', text: 'Компания «{company}», слушаю вас.' },
        {
          kind: 'choice',
          id: 'greet',
          prompt: 'Как начать разговор?',
          replyBy: 'secretary',
          hint: 'Поздоровайся, представься и скажи, зачем звонишь.',
          options: [
            {
              text: 'Здравствуйте! Ищу работу: {professionLower}. К кому обратиться?',
              correct: true,
              reply: 'Здравствуйте! Соединю вас с отделом кадров.',
            },
            {
              text: 'Алло, кто это?',
              correct: false,
              reply: 'Это приёмная. Вы по какому вопросу?',
              advisor: { text: 'Ты звонишь сам: начни с приветствия и цели звонка.' },
            },
            {
              text: 'Мне срочно нужна работа.',
              correct: false,
              reply: 'Понимаю. Давайте я запишу ваш вопрос.',
              advisor: { text: 'Без приветствия звучит резко. Скажи, кто ты и что ищешь.' },
            },
          ],
        },
        {
          kind: 'choice',
          id: 'phone',
          speaker: 'secretary',
          prompt: 'Оставите номер для связи?',
          options: [
            { text: 'Да', correct: true, reply: 'Записала. Вам перезвонят.' },
            {
              text: 'Нет',
              correct: false,
              reply: 'Хорошо, тогда звоните сами.',
              advisor: { text: 'Номер — шанс на второй звонок. Оставляй контакты.' },
            },
          ],
        },
        {
          kind: 'input',
          id: 'pitch',
          prompt: 'Отдел кадров на линии. Расскажи о себе в двух-трёх предложениях.',
          placeholder: 'Кто ты и чего хочешь',
          minWords: 5,
          maxChars: 300,
          hint: 'Имя, чему учишься и почему тебе интересна профессия {professionLower}.',
          ai: ({ progress, answer }) => ({
            type: 'pitch_feedback',
            data: { professionId: progress.professionId, pitch: answer },
            fallback: () => DEMO_FALLBACK.pitch,
            mood: 'approve',
          }),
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
          text: 'Привет! Слышал, ты хочешь в профессию «{profession}». Спрашивай.',
        },
        mechanicStep({
          id: 'questions',
          prompt: 'Выбери 2 вопроса специалисту.',
          hint: 'Спрашивай о работе и пути в профессию, а не о личном.',
          component: PickN,
          config: {
            n: 2,
            board: 'Мои вопросы',
            counter: (picked: number, n: number) => `(${String(picked)} из ${String(n)})`,
            options: [
              { text: 'Каким был ваш первый год?', good: true, feedback: '' },
              {
                text: 'Сколько вы получаете?',
                good: false,
                feedback: 'Про деньги спрашивай про рынок, а не лично: см. enbek.kz и hh.kz.',
              },
              { text: 'Что важно уметь новичку?', good: true, feedback: '' },
              {
                text: 'Возьмёте меня к себе?',
                good: false,
                feedback: 'Просить работу на первой встрече рано: сначала узнай профессию.',
              },
            ],
          },
        }),
        {
          kind: 'ai',
          id: 'answer',
          request: ({ progress, answers }) => ({
            type: 'info_interview',
            data: { professionId: progress.professionId, questions: answers.questions },
            fallback: () => DEMO_FALLBACK.interview,
            speaker: 'specialist',
          }),
        },
        { kind: 'line', speaker: 'hero', text: 'Спасибо! Это очень помогло.' },
      ],
    },
  ],
  stars: RATIO_RULE,
  result: {
    advisor: {
      1: 'Уровень пройден. Сыграй ещё раз: с подсказками выйдет лучше.',
      2: 'Хорошо! Пара ответов мимо, но ты быстро учишься.',
      3: 'Отлично: ты знаешь, как говорить и о чём спрашивать.',
    },
  },
};
