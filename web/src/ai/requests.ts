// Запросы к ИИ по типам: для каждого из 11 типов функция собирает `{ type, data, fallback }`
// (а у JSON-типов ещё `parse`) строго по docs/api.md. Результат отдаётся в AiPort:
//   const answer = await port.text({ ...whyFeedbackRequest({ … }), signal });
// Лимиты длины обрезаются здесь, до отправки, — сервер такой запрос не отвергнет.
import professions from '../../../shared/professions.json';
import { INTERVIEW_CRITERIA } from '@/data/fallbacks';
import { HINTS } from '@/data/hints';
import {
  advisorChatFallback,
  fallbackPlan,
  heurEval,
  hintFallback,
  hrReactionFallback,
  profileNoteFallback,
  whyFeedbackFallback,
} from '@/logic/fallbacks';
import { isRecord } from '@/state/guards';
import type { CareerPlan, InterviewEval, RiasecKey, StageId } from '@/state/types';
import type { AiData, AiJsonRequest, AiTextRequest } from './port';

/** Лимиты `data` из docs/api.md. Длина — в кодовых точках Unicode, после обрезки пробелов. */
export const AI_LIMITS = {
  /** Текст игрока: why, pitch, answer, draft, goal, ответы собеседования. */
  playerText: 1500,
  /** Блок — выбранный вариант: слот письма, блок резюме, вопрос ур. 2. */
  block: 300,
  /** Блоков резюме. */
  resumeBlocks: 8,
  /** Вопросов информационного интервью — ровно столько. */
  infoQuestions: 3,
  /** Ответов собеседования — ровно столько. */
  interviewAnswers: 3,
  /** Реплика advisor_chat. */
  chatLine: 500,
  /** Последних реплик в advisor_chat. */
  chatHistory: 6,
  /** Навыков в career_plan. */
  planSkills: 4,
  /** Ответов теста Холланда. */
  hollandAnswers: 6,
} as const;

export type Profession = (typeof professions)[number];

/** Номер вопроса собеседования: 0, 1 или 2 (`ivQs` в docs/prompts.md). */
export type QuestionIndex = 0 | 1 | 2;

/** Слоты письма ур. 1 в порядке docs/api.md. */
export const LETTER_SLOTS = ['subject', 'greeting', 'about', 'purpose', 'signature'] as const;
export type LetterSlot = (typeof LETTER_SLOTS)[number];

/** Шаги ввода с кнопкой «?»: interview — ответ HR, остальные — общий вариант подсказки. */
export type HintStep = 'interview' | 'pitch' | 'why' | 'goal';

export interface ChatLine {
  role: 'player' | 'advisor';
  text: string;
}

const byId: ReadonlyMap<string, Profession> = new Map(professions.map((p) => [p.id, p]));

/** Профессия из shared/professions.json. Неизвестный id — ошибка программы, а не сбой ИИ. */
export function findProfession(id: string): Profession {
  const profession = byId.get(id);
  if (!profession) throw new Error(`unknown professionId: ${id}`);
  return profession;
}

/** Убирает пробелы по краям и обрезает до `max` кодовых точек (суррогатные пары не рвёт). */
export function clip(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return Array.from(trimmed).slice(0, max).join('').trimEnd();
}

const clipText = (text: string) => clip(text, AI_LIMITS.playerText);
const clipBlock = (text: string) => clip(text, AI_LIMITS.block);
const nonEmpty = (text: string) => text !== '';

/** Необязательное поле `hollandAnswers`: только пройденный тест (6 ответов), иначе поля нет. */
function optionalHolland(answers: readonly RiasecKey[] | undefined): AiData {
  return answers?.length === AI_LIMITS.hollandAnswers ? { hollandAnswers: [...answers] } : {};
}

/** Необязательный текст: пустой — поля нет. */
function optionalText(name: string, text: string | undefined): AiData {
  const value = clipText(text ?? '');
  return value ? { [name]: value } : {};
}

// ── Познай себя, профессия ──

/** Комментарий к профилю после теста Холланда. */
export function profileNoteRequest(hollandAnswers: readonly RiasecKey[]): AiTextRequest {
  return {
    type: 'profile_note',
    data: { hollandAnswers: [...hollandAnswers] },
    fallback: () => profileNoteFallback(hollandAnswers),
  };
}

/** Отзыв на «почему эта профессия». */
export function whyFeedbackRequest(params: {
  professionId: string;
  why: string;
  hollandAnswers: readonly RiasecKey[];
}): AiTextRequest {
  const profession = findProfession(params.professionId);
  return {
    type: 'why_feedback',
    data: {
      professionId: profession.id,
      why: clipText(params.why),
      hollandAnswers: [...params.hollandAnswers],
    },
    fallback: () => whyFeedbackFallback(profession),
  };
}

// ── Уровни: фолбэк пишет уровень ──

/** Отзыв на письмо из блоков (ур. 1). Отсутствующий слот уходит пустой строкой. */
export function letterFeedbackRequest(params: {
  professionId: string;
  letter: Partial<Record<LetterSlot, string>>;
  hollandAnswers?: readonly RiasecKey[];
  fallback: () => string;
}): AiTextRequest {
  const profession = findProfession(params.professionId);
  const letter: Record<string, string> = {};
  for (const slot of LETTER_SLOTS) letter[slot] = clipBlock(params.letter[slot] ?? '');
  return {
    type: 'letter_feedback',
    data: { professionId: profession.id, letter, ...optionalHolland(params.hollandAnswers) },
    fallback: params.fallback,
  };
}

/** Специалист отвечает на выбранные вопросы (ур. 2): уходят первые 3 непустых. */
export function infoInterviewRequest(params: {
  professionId: string;
  questions: readonly string[];
  fallback: () => string;
}): AiTextRequest {
  const profession = findProfession(params.professionId);
  return {
    type: 'info_interview',
    data: {
      professionId: profession.id,
      questions: params.questions.map(clipBlock).filter(nonEmpty).slice(0, AI_LIMITS.infoQuestions),
    },
    fallback: params.fallback,
  };
}

/** «Проверка рекрутера» (ур. 4): непустые блоки в порядке игрока, не больше 8. */
export function resumeReviewRequest(params: {
  professionId: string;
  resume: readonly string[];
  hollandAnswers?: readonly RiasecKey[];
  fallback: () => string;
}): AiTextRequest {
  const profession = findProfession(params.professionId);
  return {
    type: 'resume_review',
    data: {
      professionId: profession.id,
      resume: params.resume.map(clipBlock).filter(nonEmpty).slice(0, AI_LIMITS.resumeBlocks),
      ...optionalHolland(params.hollandAnswers),
    },
    fallback: params.fallback,
  };
}

/** Отзыв на «питч в лифте» (ур. 5). */
export function pitchFeedbackRequest(params: {
  professionId: string;
  pitch: string;
  hollandAnswers?: readonly RiasecKey[];
  fallback: () => string;
}): AiTextRequest {
  const profession = findProfession(params.professionId);
  return {
    type: 'pitch_feedback',
    data: {
      professionId: profession.id,
      pitch: clipText(params.pitch),
      ...optionalHolland(params.hollandAnswers),
    },
    fallback: params.fallback,
  };
}

// ── Собеседование (ур. 5) ──

/** Реакция HR на один ответ. Текст вопроса сервер берёт сам по номеру. */
export function hrReactionRequest(params: {
  professionId: string;
  questionIndex: QuestionIndex;
  answer: string;
}): AiTextRequest {
  const profession = findProfession(params.professionId);
  return {
    type: 'hr_reaction',
    data: {
      professionId: profession.id,
      questionIndex: params.questionIndex,
      answer: clipText(params.answer),
    },
    fallback: () => hrReactionFallback(params.answer),
  };
}

interface HintBase {
  professionId: string;
  /** Черновик игрока; пустой — поля нет (сервер подставит «пока пусто»). */
  draft?: string;
  /** Своя заготовка шага; по умолчанию — STAR из прототипа. */
  fallback?: () => string;
}

export type HintParams =
  | (HintBase & { step: 'interview'; questionIndex: QuestionIndex })
  | (HintBase & { step: Exclude<HintStep, 'interview'> });

/** Наводящий вопрос по кнопке «?» на шаге ввода. `questionIndex` — только у `interview`. */
export function hintRequest(params: HintParams): AiTextRequest {
  const profession = findProfession(params.professionId);
  return {
    type: 'hint',
    data: {
      step: params.step,
      professionId: profession.id,
      ...(params.step === 'interview' ? { questionIndex: params.questionIndex } : {}),
      ...optionalText('draft', params.draft),
    },
    fallback: params.fallback ?? hintFallback,
  };
}

/** Итоговая оценка собеседования. Фолбэк — heurEval по тем же ответам. */
export function interviewEvalRequest(params: {
  professionId: string;
  interviewAnswers: readonly string[];
}): AiJsonRequest<InterviewEval> {
  const profession = findProfession(params.professionId);
  return {
    type: 'interview_eval',
    data: {
      professionId: profession.id,
      interviewAnswers: params.interviewAnswers.slice(0, AI_LIMITS.interviewAnswers).map(clipText),
    },
    parse: parseInterviewEval,
    fallback: () => heurEval(profession.name, params.interviewAnswers),
  };
}

// ── План, советник ──

/** План на 5 лет. Навыки — без повторов, не больше 4. */
export function careerPlanRequest(params: {
  professionId: string;
  goal: string;
  skills: readonly string[];
  hollandAnswers?: readonly RiasecKey[];
}): AiJsonRequest<CareerPlan> {
  const profession = findProfession(params.professionId);
  const skills = [...new Set(params.skills)].slice(0, AI_LIMITS.planSkills);
  return {
    type: 'career_plan',
    data: {
      professionId: profession.id,
      goal: clipText(params.goal),
      skills,
      ...optionalHolland(params.hollandAnswers),
    },
    parse: parseCareerPlan,
    fallback: () => fallbackPlan(profession, skills, params.goal),
  };
}

/**
 * Свободный вопрос советнику. В `history` последняя реплика — новый вопрос игрока; уходят
 * 6 последних непустых реплик по 500 символов. Фолбэк — заготовка с подсказкой этапа (`HINTS`)
 * или подсказкой текущего шага, если она передана в `hint`.
 */
export function advisorChatRequest(params: {
  stage: StageId;
  history: readonly ChatLine[];
  professionId?: string;
  hollandAnswers?: readonly RiasecKey[];
  goal?: string;
  hint?: string;
}): AiTextRequest {
  const history = params.history
    .map((line) => ({ role: line.role, text: clip(line.text, AI_LIMITS.chatLine) }))
    .filter((line) => line.text !== '')
    .slice(-AI_LIMITS.chatHistory);
  const question = [...params.history].reverse().find((line) => line.role === 'player')?.text ?? '';
  const professionId =
    params.professionId !== undefined && byId.has(params.professionId)
      ? { professionId: params.professionId }
      : {};
  return {
    type: 'advisor_chat',
    data: {
      stage: params.stage,
      history,
      ...professionId,
      ...optionalHolland(params.hollandAnswers),
      ...optionalText('goal', params.goal),
    },
    fallback: () => advisorChatFallback(question, params.hint ?? HINTS[params.stage]),
  };
}

// ── Проверка JSON-ответов: та же форма, что проверяет сервер (docs/api.md) ──

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** Массив непустых строк (пустой массив допустим) или null. */
function filledStrings(value: unknown): string[] | null {
  return Array.isArray(value) && value.every(isFilled) ? [...value] : null;
}

/** interview_eval: все 5 критериев — целые 1–5, списки строк, непустой вердикт. Лишнее отбрасывается. */
export function parseInterviewEval(raw: unknown): InterviewEval | null {
  if (!isRecord(raw) || !isRecord(raw.scores)) return null;
  const scores: Record<string, number> = {};
  for (const criterion of INTERVIEW_CRITERIA) {
    const value = raw.scores[criterion];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
      return null;
    }
    scores[criterion] = value;
  }
  const strengths = filledStrings(raw.strengths);
  const improve = filledStrings(raw.improve);
  if (!strengths || !improve || !isFilled(raw.verdict)) return null;
  return { scores, strengths, improve, verdict: raw.verdict, src: 'ai' };
}

/** career_plan: ровно 3 шага с периодом, названием и действиями, риски, первый шаг. */
export function parseCareerPlan(raw: unknown): CareerPlan | null {
  if (!isRecord(raw) || !Array.isArray(raw.steps) || raw.steps.length !== 3) return null;
  const steps: CareerPlan['steps'] = [];
  for (const step of raw.steps as unknown[]) {
    if (!isRecord(step) || !isFilled(step.period) || !isFilled(step.title)) return null;
    const actions = filledStrings(step.actions);
    if (!actions || actions.length === 0) return null;
    steps.push({ period: step.period, title: step.title, actions });
  }
  const risks = filledStrings(raw.risks);
  if (!risks || !isFilled(raw.first_step)) return null;
  return { steps, risks, first_step: raw.first_step };
}
