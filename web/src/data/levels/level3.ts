// Уровень 3 «Охота за вакансиями» (T-21, ТЗ «Уровень 3»): карточки вакансий в три стопки
// (mechanics/cards) и ярмарка вакансий (mechanics/fair). ИИ не нужен: признаки мошенничества —
// заготовленный текст советника, ссылки только enbek.kz и hh.kz.
// Карточки «подходит» и стенды — из контента кластера (T-23), «не моё» и «подозрительно» —
// общие, здесь. Ловушки ТЗ: «доход от 1 млн без опыта», плата за обучение, данные карты,
// вакансия без названия компании.
import { FAIR_TIME_POINTS } from '@/data/clusters/types';
import { mechanicStep, type LevelDef } from '@/engine/types';
import { clusterContent, lowerFirst } from '@/logic/cluster';
import { RATIO_RULE } from '@/logic/stars';
import { Cards, type CardsConfig, type SortCard } from '@/mechanics/cards';
import { Fair, type FairConfig } from '@/mechanics/fair';
import type { Progress } from '@/state';

// ── карточки ──

/** Честные вакансии, но не по профессии: ни одна из 15 профессий игры. */
export const OTHER_CARDS: readonly SortCard[] = [
  {
    pile: 'other',
    source: 'site',
    sourceName: 'enbek.kz',
    title: 'Повар в школьную столовую',
    employer: '«Таза Ас»',
    body: 'Готовить обеды для учеников начальной школы. Нужен диплом повара и медкнижка. Официальное оформление.',
    why: 'Вакансия честная: компания и условия названы. Но это работа повара, а не твоя профессия.',
  },
  {
    pile: 'other',
    source: 'paper',
    sourceName: 'газета «Работа рядом»',
    title: 'Водитель грузовика',
    employer: '«Жол Транс»',
    body: 'Междугородние рейсы. Нужны права категории C и стаж вождения от трёх лет. Оформление по договору.',
    why: 'Вакансия настоящая, но нужны права и опыт вождения. К твоей профессии она не ведёт.',
  },
  {
    pile: 'other',
    source: 'telegram',
    sourceName: 'телеграм-канал «Спорт и работа»',
    title: 'Тренер по плаванию',
    employer: 'Бассейн «Дельфин»',
    body: 'Занятия с детьми от 7 до 12 лет. Нужно спортивное образование и разряд по плаванию.',
    why: 'Всё честно: бассейн назван, требования понятны. Только профессия другая.',
  },
];

/** Подозрительные вакансии: признаки обмана из ТЗ. `employer: ''` — компания не указана. */
export const SCAM_CARDS: readonly SortCard[] = [
  {
    pile: 'scam',
    source: 'telegram',
    sourceName: 'телеграм-канал «Лёгкий заработок»',
    title: 'Доход от 1 млн в месяц без опыта!',
    employer: '',
    body: 'Работа из дома, 2 часа в день. Опыт и образование не нужны. Подробности — только в личных сообщениях.',
    why: 'Миллион без опыта, нет названия компании, всё «в личку» — так выглядит приманка мошенников.',
  },
  {
    pile: 'scam',
    source: 'paper',
    sourceName: 'газета «Вакансии недели»',
    title: 'Менеджер по продажам',
    employer: '«Голд Старт»',
    body: 'Опыт не нужен, всему научим. Обучение платное: 30 000 тенге, деньги вернём с первой зарплатой.',
    why: 'Честный работодатель не берёт денег за обучение. Плата вперёд — главный признак обмана.',
  },
  {
    pile: 'scam',
    source: 'telegram',
    sourceName: 'телеграм-канал «Работа сегодня»',
    title: 'Оператор на удалёнке',
    employer: '',
    body: 'Зарплата каждый день! Для оформления пришли фото банковской карты с двух сторон и код из СМС.',
    why: 'Данные карты и коды из СМС не нужны ни одному работодателю: так крадут деньги со счёта.',
  },
];

/** Карточки по порядку: «подходит» из кластера вперемешку с общими. */
export function sortCards(professionId: string): SortCard[] {
  const fit = clusterContent(professionId).vacancies.map((v): SortCard => ({ ...v, pile: 'fit' }));
  const [f0, f1, f2] = fit;
  const [o0, o1, o2] = OTHER_CARDS;
  const [s0, s1, s2] = SCAM_CARDS;
  return [f0, o0, s0, f1, s1, o1, s2, o2, f2].filter((c): c is SortCard => c !== undefined);
}

export const CARDS: CardsConfig = {
  cards: (progress: Progress) => sortCards(progress.professionId ?? ''),
  piles: { fit: 'Подходит', other: 'Не моё', scam: 'Подозрительно' },
  weight: { fit: 1, other: 1, scam: 2 },
  explain: ['scam'],
  prompt: (n, total) => `Карточка ${String(n)} из ${String(total)}. В какую стопку её положить?`,
  noEmployer: 'Компания не указана',
  wrong: (pile, why) => `Эта карточка — в стопку «${pile}». ${why}`,
};

// ── ярмарка ──

/** «1 очко», «2 очка», «3 очка», «0 очков». */
export function pointsWord(n: number): string {
  if (n === 1) return '1 очко';
  if (n >= 2 && n <= 4) return `${String(n)} очка`;
  return `${String(n)} очков`;
}

export const FAIR: FairConfig = {
  points: FAIR_TIME_POINTS,
  stands: (progress: Progress) => clusterContent(progress.professionId ?? '').fairStands,
  introduce: (s) => `${s.about} Очередь: ${pointsWord(s.cost)}.`,
  choose: (points) => `Осталось ${pointsWord(points)} времени. К какому стенду подойти?`,
  option: (s) => `${s.name} (${pointsWord(s.cost)})`,
  leave: 'Уйти с ярмарки',
  ask: (stand) => `${stand}: что спросить у представителя?`,
  reminder: (stands) =>
    stands.map((s) => `${s.name}: ${lowerFirst(s.about)} ${pointsWord(s.cost)}.`).join('\n'),
};

// ── сам уровень ──

export const level3: LevelDef = {
  id: 'level3',
  intro: [
    { text: 'Охота за вакансиями: сначала разбери объявления, потом сходи на ярмарку.' },
    {
      text: 'Не всё, что обещает лёгкие деньги, — работа. Подозрительные карточки замечай особенно.',
      mood: 'hint',
    },
  ],
  parts: [
    {
      id: 'cards',
      scene: {
        bg: 'bg-laptop-screen',
        actors: [{ who: 'hero', sprite: 'hero-1', x: 0.18 }],
      },
      steps: [
        {
          kind: 'line',
          speaker: 'narrator',
          text: 'Вечер за ноутбуком: вакансии с сайтов, из газет и телеграм-каналов. Разложи их по трём стопкам.',
        },
        mechanicStep({
          id: 'cards',
          hint: 'Подходит — твоя профессия и честные условия. Подозрительно — деньги вперёд, данные карты, нет компании, золотые горы без опыта.',
          component: Cards,
          config: CARDS,
        }),
        {
          kind: 'line',
          speaker: 'advisor',
          text: 'Признаки обмана: огромный доход без опыта, плата за обучение, просьба о данных карты, нет названия компании. Настоящие вакансии ищи на enbek.kz и hh.kz.',
        },
      ],
    },
    {
      id: 'fair',
      scene: {
        bg: 'bg-job-fair',
        actors: [{ who: 'hero', sprite: 'hero-1', x: 0.2 }],
      },
      steps: [
        {
          kind: 'line',
          speaker: 'narrator',
          text: 'Ярмарка вакансий! У тебя 3 очка времени: очередь к стенду стоит 1 или 2 очка. Сначала посмотри, кто кого ищет.',
        },
        mechanicStep({
          id: 'fair',
          hint: 'Подходи к стендам, где ищут людей твоей профессии, и спрашивай о самой работе: стажировки, задачи, что уметь новичку.',
          component: Fair,
          config: FAIR,
        }),
        {
          kind: 'line',
          speaker: 'narrator',
          text: 'Ярмарка закрывается. Теперь ты знаешь, где тебя ждут и о чём спрашивать.',
        },
      ],
    },
  ],
  stars: RATIO_RULE,
  result: {
    advisor: {
      1: 'Вакансии бывают коварными. Перечитай признаки обмана и попробуй ещё раз.',
      2: 'Хорошо! Большинство карточек на месте. Внимательнее к подозрительным — и будет отлично.',
      3: 'Отлично: ты отличаешь честную вакансию от обмана и тратишь время на ярмарке с толком.',
    },
  },
};
