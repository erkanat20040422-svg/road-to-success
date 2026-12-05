// Механика «письмо из блоков» (уровень 1, T-18): типы настроек и чистые функции — сборка письма,
// счёт, заготовка отзыва на случай сбоя ИИ. Тексты блоков и отзыва — в data/levels/level1.ts.
import { LETTER_SLOTS, type LetterSlot } from '@/ai/requests';
import type { MechanicResult, Mood, Tpl } from '@/engine/types';
import { wrapText } from '@/ui/text';

export { LETTER_SLOTS, type LetterSlot };

/** Вариант блока письма. */
export interface LetterOption {
  /** Текст варианта в зоне ответа. */
  text: Tpl;
  /** Что встанет в письмо, если отличается от `text` (например, пустая тема). */
  letter?: Tpl;
  correct: boolean;
  /** Объяснение советника, если вариант неверный. */
  advisor?: { text: Tpl; mood?: Mood };
  /** Что поправить — для заготовки отзыва на письмо (у неверного варианта). */
  fix?: Tpl;
}

/** Слот письма: тема, обращение, кто я, зачем пишу, подпись. */
export interface LetterSlotDef {
  slot: LetterSlot;
  /** Подпись слота в письме на экране: «Тема», «Обращение». */
  label: Tpl;
  /** Инструкция в диалоге: «Выбери тему письма.» */
  prompt: Tpl;
  /** 2–4 варианта, один верный. */
  options: readonly LetterOption[];
  /** Что получилось, если блок верный, — для заготовки отзыва: «понятная тема». */
  good: Tpl;
}

/** Тексты заготовки отзыва на письмо (шаг ai при сбое ИИ). */
export interface LetterFeedbackTexts {
  /** Все блоки верные. */
  allGood: Tpl;
  /** «Звучит уверенно: понятная тема, вежливое обращение.» */
  good: (parts: string) => string;
  /** «Поправь: …» */
  fix: (parts: string) => string;
  /** Ни одного верного блока: вступление перед списком правок. */
  noneGood: Tpl;
}

export interface LetterConfig {
  /** Слоты в порядке LETTER_SLOTS. */
  slots: readonly LetterSlotDef[];
  /** Письмо собрано: инструкция перед отправкой. */
  ready: Tpl;
  /** Подпись письма на экране для скринридера: «Письмо». */
  title: Tpl;
}

/** Письмо: тексты выбранных блоков по слотам (уже без подстановок). */
export type Letter = Partial<Record<LetterSlot, string>>;

/** Что встаёт в письмо от варианта. */
export function letterText(option: LetterOption): Tpl {
  return option.letter ?? option.text;
}

/** Выбранный вариант слота `i` или undefined. */
function picked(config: LetterConfig, picks: readonly number[], i: number) {
  const index = picks[i];
  return index === undefined ? undefined : config.slots[i]?.options[index];
}

/** Письмо по номерам выбранных вариантов (по порядку слотов). */
export function assembleLetter(
  config: LetterConfig,
  picks: readonly number[],
  tpl: (text: Tpl) => string,
): Letter {
  const letter: Letter = {};
  config.slots.forEach((slot, i) => {
    const option = picked(config, picks, i);
    if (option) letter[slot.slot] = tpl(letterText(option));
  });
  return letter;
}

/** Очки: верный блок — 1, из числа слотов. */
export function scoreLetter(
  config: LetterConfig,
  picks: readonly number[],
): { score: number; max: number } {
  const score = config.slots.filter((_, i) => picked(config, picks, i)?.correct === true).length;
  return { score, max: config.slots.length };
}

/** Результат механики: очки и письмо по слотам. */
export function letterResult(
  config: LetterConfig,
  picks: readonly number[],
  tpl: (text: Tpl) => string,
): MechanicResult {
  return { ...scoreLetter(config, picks), answers: assembleLetter(config, picks, tpl) };
}

function isLetterSlot(key: string): key is LetterSlot {
  return (LETTER_SLOTS as readonly string[]).includes(key);
}

/** Письмо из ответов уровня (`answers.letter`): только известные слоты со строками. */
export function readLetter(value: unknown): Letter {
  const letter: Letter = {};
  if (typeof value !== 'object' || value === null) return letter;
  for (const [key, text] of Object.entries(value)) {
    if (isLetterSlot(key) && typeof text === 'string') letter[key] = text;
  }
  return letter;
}

/**
 * Заготовка отзыва на письмо: что получилось и что поправить — по тому, какие блоки выбраны.
 * Блок узнаётся по тексту в письме; не найденный или пропущенный слот в отзыв не попадает.
 */
export function letterFeedbackFallback(
  config: LetterConfig,
  letter: Letter,
  texts: LetterFeedbackTexts,
  tpl: (text: Tpl) => string,
): string {
  const good: string[] = [];
  const fix: string[] = [];
  for (const slot of config.slots) {
    const text = letter[slot.slot];
    if (text === undefined) continue;
    const option = slot.options.find((o) => tpl(letterText(o)) === text);
    if (!option) continue;
    if (option.correct) good.push(tpl(slot.good));
    else if (option.fix !== undefined) fix.push(tpl(option.fix));
  }
  if (fix.length === 0) return tpl(texts.allGood);
  const head = good.length > 0 ? texts.good(good.join(', ')) : tpl(texts.noneGood);
  return `${head} ${texts.fix(fix.join('; '))}`;
}

// ── Письмо на сцене ──

/** Поля листа слева и справа: рамка 1 + отступ 4. */
export const SHEET_PAD_X = 5;
/** Строк на листе: сцена 96 = рамки 2 + отступы 4 + черта под темой 1 + 7 × 12 + запас 5. */
export const SHEET_LINES = 7;

/** Ширина строки письма при ширине зоны сцены (320 или 224). */
export function sheetTextWidth(zoneWidth: number): number {
  return zoneWidth - 2 * SHEET_PAD_X;
}

/** Блок письма на листе: заполнен, выбирается сейчас или ещё впереди. */
export interface SheetRow {
  slot: LetterSlot;
  state: 'done' | 'current' | 'todo';
  /** Строки после переноса. Пустой блок (письмо без обращения) — без строк. */
  lines: string[];
}

/**
 * Лист письма: тема всегда строкой «Тема: …», остальные блоки — текстом, а пока не выбраны —
 * подписью в скобках («[Кто я]»). `current` — номер слота, который выбирается сейчас.
 */
export function sheetRows(
  config: LetterConfig,
  letter: Letter,
  current: number,
  width: number,
  tpl: (text: Tpl) => string,
): SheetRow[] {
  return config.slots.map((slot, i) => {
    const state = i < current ? 'done' : i === current ? 'current' : 'todo';
    const label = tpl(slot.label);
    const value = letter[slot.slot];
    let text: string;
    if (slot.slot === 'subject') text = `${label}: ${value ?? ''}`;
    else if (value === undefined) text = `[${label}]`;
    else text = value;
    return { slot: slot.slot, state, lines: text === '' ? [] : wrapText(text, width) };
  });
}
