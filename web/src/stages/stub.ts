// Что делает «Дальше» на заглушке этапа (только dev): данные, без которых этап не пройден.
import professions from '../../../shared/professions.json';
import { uiGame } from '@/data/uiGame';
import {
  HOLLAND_QUESTION_COUNT,
  isStageComplete,
  RIASEC_KEYS,
  type Progress,
  type ProgressAction,
  type StageId,
} from '@/state';

/** Действия, после которых этап пройден. Пройденный этап — пусто. Финал не проходится. */
export function stubActions(progress: Progress, stage: StageId): ProgressAction[] {
  if (isStageComplete(progress, stage)) return [];
  switch (stage) {
    case 'start':
      return [{ type: 'setConsent', consent: true }];
    case 'self':
      return Array.from(
        { length: HOLLAND_QUESTION_COUNT - progress.holland.answers.length },
        (_, i): ProgressAction => ({
          type: 'answerHolland',
          answer: RIASEC_KEYS[i % RIASEC_KEYS.length] ?? 'R',
        }),
      );
    case 'profession':
      return [
        ...(progress.professionId === undefined
          ? [{ type: 'pickProfession', professionId: professions[0]?.id ?? '' } as const]
          : []),
        { type: 'setWhyText', text: uiGame.stub.why },
        { type: 'setWhyFeedback', feedback: uiGame.stub.whyFeedback },
      ];
    case 'level1':
    case 'level2':
    case 'level3':
    case 'level4':
    case 'level5':
      return [
        { type: 'startLevel', level: stage },
        { type: 'completeLevel', level: stage, stars: 1, score: 0, max: 0, answers: {} },
      ];
    case 'plan':
      return [
        { type: 'setPlanDraft', goal: uiGame.stub.goal, skills: [] },
        { type: 'setPlanResult', result: uiGame.stub.plan },
      ];
    case 'final':
      return [];
  }
}
