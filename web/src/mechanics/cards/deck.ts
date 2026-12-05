// Карточки вакансий уровня 3 (T-21): типы, строки карточки на сцене, счёт. Компонент — Cards.tsx.
// Файл не cards.ts: на macOS без учёта регистра «./Cards» нашёл бы его вместо Cards.tsx.
import type { VacancyCard } from '@/data/clusters/types';
import type { Tpl } from '@/engine/types';
import type { Progress } from '@/state';
import { wrapText } from '@/ui/text';

/** Стопки: подходит, не моё, подозрительно. */
export const PILES = ['fit', 'other', 'scam'] as const;
export type Pile = (typeof PILES)[number];

/** Карточка для раскладки: вакансия и верная стопка. `employer: ''` — компания не указана. */
export interface SortCard extends VacancyCard {
  pile: Pile;
}

export interface CardsConfig {
  /** Карточки по порядку показа. */
  cards: (progress: Progress) => readonly SortCard[];
  /** Подписи стопок — кнопки ответа. */
  piles: Readonly<Record<Pile, Tpl>>;
  /** Очки за верную стопку: подозрительные весят больше. */
  weight: Readonly<Record<Pile, number>>;
  /** Стопки, где советник объясняет и верный ответ (признаки обмана). */
  explain: readonly Pile[];
  /** Инструкция в диалоге: номер карточки и сколько всего. */
  prompt: (n: number, total: number) => string;
  /** Строка работодателя, если компания не указана. */
  noEmployer: Tpl;
  /** Советник при ошибке: подпись верной стопки и почему (уже раскрыты). */
  wrong: (pile: string, why: string) => string;
}

/** Поля карточки по бокам: рамка 2 + отступ 3. */
export const CARD_PAD_X = 5;
/** Строк на карточке: 7 × 12 = 84 из 96 px сцены. */
export const CARD_LINES = 7;

export function cardTextWidth(zoneWidth: number): number {
  return zoneWidth - 2 * CARD_PAD_X;
}

export interface CardLine {
  part: 'source' | 'title' | 'employer' | 'body';
  text: string;
}

/** Строки карточки: источник, заголовок, работодатель, текст объявления с переносом. */
export function cardLines(
  card: SortCard,
  width: number,
  tpl: (text: Tpl) => string,
  noEmployer: Tpl,
): CardLine[] {
  const employer = card.employer === '' ? noEmployer : card.employer;
  const lines = (part: CardLine['part'], text: string): CardLine[] =>
    wrapText(tpl(text), width).map((line) => ({ part, text: line }));
  return [
    ...lines('source', card.sourceName),
    ...lines('title', card.title),
    ...lines('employer', employer),
    ...lines('body', card.body),
  ];
}

/** Сколько очков можно набрать за карточки. */
export function cardsMax(cards: readonly SortCard[], weight: CardsConfig['weight']): number {
  return cards.reduce((sum, card) => sum + weight[card.pile], 0);
}
