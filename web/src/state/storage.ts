// Сохранение прогресса в localStorage. Любой сбой хранилища (приватный режим, квота, мусор в ключе)
// не роняет игру: читаем пустой прогресс, запись молча пропускаем.
import {
  HOLLAND_QUESTION_COUNT,
  MAX_PLAN_SKILLS,
  isHeroLook,
  isKnownProfession,
  isLevelId,
  isRating,
  isRecord,
  isRiasecKey,
  isStageId,
  isStars,
  isStringArray,
} from './guards';
import { initialProgress } from './reducer';
import { canEnterStage, nextIncompleteStage } from './selectors';
import type { CareerPlan, LevelId, LevelState, Progress } from './types';

export const PROGRESS_KEY = 'career-game:v1';
export const SAVE_DELAY_MS = 300;

/** localStorage или null, если браузер его не даёт (доступ к свойству тоже может бросить). */
export function getStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function parseLevel(raw: unknown): LevelState | null {
  if (!isRecord(raw)) return null;
  const { stars, score, max, done, answers } = raw;
  if (
    !isStars(stars) ||
    typeof score !== 'number' ||
    !Number.isFinite(score) ||
    typeof max !== 'number' ||
    !Number.isFinite(max) ||
    typeof done !== 'boolean' ||
    !isRecord(answers)
  ) {
    return null;
  }
  return { stars, score, max, done, answers };
}

function parseLevels(raw: unknown): Progress['levels'] | null {
  if (!isRecord(raw)) return null;
  const levels: Partial<Record<LevelId, LevelState>> = {};
  for (const [id, value] of Object.entries(raw)) {
    const level = parseLevel(value);
    if (!isLevelId(id) || level === null) return null;
    levels[id] = level;
  }
  return levels;
}

function parseCareerPlan(raw: unknown): CareerPlan | null {
  if (!isRecord(raw)) return null;
  const { steps, risks, first_step } = raw;
  if (!Array.isArray(steps) || !isStringArray(risks) || typeof first_step !== 'string') return null;
  const parsed: CareerPlan['steps'] = [];
  for (const step of steps) {
    if (
      !isRecord(step) ||
      typeof step.period !== 'string' ||
      typeof step.title !== 'string' ||
      !isStringArray(step.actions)
    ) {
      return null;
    }
    parsed.push({ period: step.period, title: step.title, actions: [...step.actions] });
  }
  return { steps: parsed, risks: [...risks], first_step };
}

function parseWhy(raw: unknown): Progress['why'] | null {
  if (!isRecord(raw) || typeof raw.text !== 'string') return null;
  if (raw.feedback === undefined) return { text: raw.text };
  return typeof raw.feedback === 'string' ? { text: raw.text, feedback: raw.feedback } : null;
}

function parsePlan(raw: unknown): Progress['plan'] | null {
  if (!isRecord(raw)) return null;
  const { goal, skills, result } = raw;
  if (typeof goal !== 'string' || !isStringArray(skills) || skills.length > MAX_PLAN_SKILLS) {
    return null;
  }
  if (result === undefined) return { goal, skills: [...skills] };
  const parsed = parseCareerPlan(result);
  return parsed === null ? null : { goal, skills: [...skills], result: parsed };
}

/**
 * Проверяет сохранённый прогресс целиком. Любое несоответствие схеме или чужая версия → null.
 * Лишние поля отбрасываются.
 */
export function parseProgress(raw: unknown): Progress | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  const { consent, hero, stage, holland, professionId, why, levels, plan, feedback, settings } =
    raw;

  if (
    typeof consent !== 'boolean' ||
    !isRecord(hero) ||
    !isHeroLook(hero.look) ||
    !isStageId(stage) ||
    !isRecord(holland) ||
    !Array.isArray(holland.answers) ||
    holland.answers.length > HOLLAND_QUESTION_COUNT ||
    !holland.answers.every(isRiasecKey) ||
    (professionId !== undefined && !isKnownProfession(professionId)) ||
    !isRecord(feedback) ||
    !isRating(feedback.rating) ||
    typeof feedback.text !== 'string' ||
    !isRecord(settings) ||
    typeof settings.sound !== 'boolean'
  ) {
    return null;
  }

  const parsedLevels = parseLevels(levels);
  const parsedWhy = why === undefined ? undefined : parseWhy(why);
  const parsedPlan = plan === undefined ? undefined : parsePlan(plan);
  if (parsedLevels === null || parsedWhy === null || parsedPlan === null) return null;

  const progress: Progress = {
    version: 1,
    consent,
    hero: { look: hero.look },
    stage,
    holland: { answers: [...holland.answers] },
    levels: parsedLevels,
    feedback: { rating: feedback.rating, text: feedback.text },
    settings: { sound: settings.sound },
  };
  if (professionId !== undefined) progress.professionId = professionId;
  if (parsedWhy !== undefined) progress.why = parsedWhy;
  if (parsedPlan !== undefined) progress.plan = parsedPlan;

  // Сохранённый этап недоступен (данные правили руками) — ведём на первый незавершённый.
  if (!canEnterStage(progress, progress.stage)) progress.stage = nextIncompleteStage(progress);
  return progress;
}

/** Читает прогресс; при любой проблеме — пустой прогресс. */
export function loadProgress(storage: Storage | null): Progress {
  if (storage === null) return initialProgress();
  try {
    const raw = storage.getItem(PROGRESS_KEY);
    if (raw === null) return initialProgress();
    return parseProgress(JSON.parse(raw)) ?? initialProgress();
  } catch {
    return initialProgress();
  }
}

/** Удаляет сохранённый прогресс («Начать заново»). */
export function clearProgress(storage: Storage | null): void {
  try {
    storage?.removeItem(PROGRESS_KEY);
  } catch {
    // Хранилище недоступно — стирать нечего.
  }
}

function writeProgress(storage: Storage | null, progress: Progress): void {
  try {
    storage?.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Квота или приватный режим: игра идёт дальше без сохранения.
  }
}

const pristineJson = JSON.stringify(initialProgress());

/** Прогресс не отличается от нового: хранить нечего. */
export function isPristine(progress: Progress): boolean {
  return JSON.stringify(progress) === pristineJson;
}

export interface ProgressSaver {
  /** Запланировать запись. Пустой прогресс сразу стирает ключ. */
  save(progress: Progress): void;
  /** Записать отложенное прямо сейчас (уход со страницы, размонтирование). */
  flush(): void;
  /** Отменить отложенную запись. */
  cancel(): void;
}

/**
 * Отложенная запись: первое изменение запускает таймер, следующие только обновляют то,
 * что будет записано. Так при наборе текста пишем не чаще раза в `delayMs`, но и не теряем запись.
 */
export function createProgressSaver(
  storage: Storage | null,
  delayMs: number = SAVE_DELAY_MS,
): ProgressSaver {
  let pending: Progress | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
  };

  const flush = () => {
    const progress = pending;
    cancel();
    if (progress !== null) writeProgress(storage, progress);
  };

  const save = (progress: Progress) => {
    if (isPristine(progress)) {
      cancel();
      clearProgress(storage);
      return;
    }
    pending = progress;
    timer ??= setTimeout(flush, delayMs);
  };

  return { save, flush, cancel };
}
