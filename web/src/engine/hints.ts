// Подсказка этапа для «?», когда у шага нет своей, и заготовка ответа «Спросить» без ИИ.
// HINTS из docs/prompts.md и заготовку advisor_chat переносит T-17 (data/hints.ts,
// logic/fallbacks.ts); пока здесь подпись-заглушка из data/uiGame.ts. При слиянии с T-17
// эти две функции переключаются на его данные — больше ничего менять не нужно.
import { uiGame } from '@/data/uiGame';
import type { StageId } from '@/state';

/** Подсказки этапов (T-17 заполнит из data/hints.ts). */
const STAGE_HINTS: Partial<Record<StageId, string>> = {};

export function stageHint(stage: StageId): string {
  return STAGE_HINTS[stage] ?? uiGame.advisor.hintStub;
}

export function chatFallback(stage: StageId): string {
  return `${uiGame.advisor.chatStub} ${stageHint(stage)}`;
}
