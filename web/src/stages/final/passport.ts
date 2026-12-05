// Чистая логика финала: карьерный паспорт и отзыв текстом, страницы паспорта, копирование.
import professions from '../../../../shared/professions.json';
import { finalTexts } from '@/data/screens/final';
import { levelName } from '@/data/stages';
import { ui } from '@/data/ui';
import { code, HOLLAND_TYPES } from '@/logic/holland';
import { isHollandComplete, LEVEL_IDS, type LevelId, type Progress, type Stars } from '@/state';
import { planPages } from '../plan/plan';

/** Звёзд за уровень. */
export const MAX_STARS = 3;

/** Профессия игрока по id; не выбрана или неизвестна — undefined. */
export function professionName(progress: Progress): string | undefined {
  const { professionId } = progress;
  return professions.find((p) => p.id === professionId)?.name;
}

/** Код Холланда «IR» или undefined, если тест не пройден. */
export function hollandCode(progress: Progress): string | undefined {
  return isHollandComplete(progress) ? code(progress.holland.answers).join('') : undefined;
}

/** Звёзды по пяти уровням; непройденный — 0. */
export function levelStars(progress: Progress): { level: LevelId; stars: Stars }[] {
  return LEVEL_IDS.map((level) => ({ level, stars: progress.levels[level]?.stars ?? 0 }));
}

/** Что не влезло в карточку: цель, навыки, план, риски, первый шаг — по странице. */
export function passportPages(progress: Progress): string[] {
  const t = finalTexts.pages;
  const plan = progress.plan;
  if (!plan) return [];
  const pages: string[] = [];
  if (plan.goal.trim()) pages.push(t.goal(plan.goal));
  if (plan.skills.length > 0) pages.push(t.skills(plan.skills));
  if (plan.result) pages.push(...planPages(plan.result).map((page) => page.text));
  return pages;
}

/** Текст паспорта для «Скопировать текстом». */
export function passportText(progress: Progress): string {
  const t = finalTexts.passportText;
  const lines: string[] = [t.title(ui.title)];
  if (isHollandComplete(progress)) {
    const letters = code(progress.holland.answers);
    const names = letters.map((key) => HOLLAND_TYPES[key].name).join(t.typesSeparator);
    lines.push(t.profile(letters.join(''), names));
  } else {
    lines.push(t.noProfile);
  }
  const profession = professionName(progress);
  if (profession !== undefined) lines.push(t.profession(profession));

  lines.push('', t.starsTitle);
  for (const { level, stars } of levelStars(progress)) {
    lines.push(t.level(levelName(level), stars, MAX_STARS));
  }

  const plan = progress.plan;
  if (plan) {
    lines.push('');
    if (plan.goal.trim()) lines.push(t.goal(plan.goal));
    if (plan.skills.length > 0) lines.push(t.skills(plan.skills));
    const result = plan.result;
    if (result) {
      lines.push('', t.planTitle);
      for (const step of result.steps) {
        lines.push(t.step(step.period, step.title), ...step.actions.map(t.action));
      }
      if (result.risks.length > 0) lines.push('', t.risksTitle, ...result.risks.map(t.risk));
      lines.push('', t.firstStep(result.first_step));
    }
  }
  return lines.join('\n');
}

/** Текст отзыва для «Скопировать отзыв». На сервер отзыв не уходит. */
export function feedbackText(progress: Progress): string {
  const t = finalTexts.feedbackText;
  const profession = professionName(progress);
  return [
    t.title(ui.title),
    t.rating(progress.feedback.rating),
    profession === undefined ? t.noProfession : t.profession(profession),
    t.comment(progress.feedback.text.trim()),
  ].join('\n');
}

/** Что нужно от буфера обмена: в тестах подменяется. */
export interface ClipboardLike {
  writeText: (text: string) => Promise<void>;
}

/**
 * Буфер обмена браузера. В небезопасном контексте (http не на localhost) и в старых браузерах
 * его нет, хотя тип DOM говорит обратное, — отсюда приведение к необязательному полю.
 */
export function browserClipboard(): ClipboardLike | undefined {
  return (navigator as { clipboard?: ClipboardLike }).clipboard;
}

/** Копирует текст. true — скопировано; нет буфера или отказ — false, без исключений. */
export async function copyText(
  text: string,
  clipboard: ClipboardLike | undefined = browserClipboard(),
): Promise<boolean> {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
