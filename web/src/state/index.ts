// Публичный API состояния игры.
export * from './types';
export { initialProgress, progressReducer, type ProgressAction } from './reducer';
export {
  canEnterStage,
  currentStage,
  isHollandComplete,
  isStageComplete,
  levelStars,
  nextIncompleteStage,
  totalStars,
} from './selectors';
export { HOLLAND_QUESTION_COUNT, MAX_PLAN_SKILLS } from './guards';
export { PROGRESS_KEY, clearProgress, loadProgress } from './storage';
export { SESSION_KEY, getSessionId } from './session';
export { ProgressProvider } from './ProgressProvider';
export { useProgress } from './useProgress';
export type { ProgressContextValue } from './context';
