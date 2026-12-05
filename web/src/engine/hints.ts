// Подсказка этапа для «?», когда у шага нет своей, и заготовка ответа «Спросить» без ИИ:
// HINTS (data/hints.ts) и advisorChatFallback (logic/fallbacks.ts) из T-17.
import { HINTS } from '@/data/hints';
import { advisorChatFallback } from '@/logic/fallbacks';
import type { StageId } from '@/state';

export function stageHint(stage: StageId): string {
  return HINTS[stage];
}

/** Заготовка advisor_chat: про деньги и вакансии — отсылка к сайтам, иначе подсказка этапа. */
export function chatFallback(stage: StageId, question = ''): string {
  return advisorChatFallback(question, stageHint(stage));
}
