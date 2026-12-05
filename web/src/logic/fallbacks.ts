// Фолбэки ИИ: что показать, если /api/ask не ответил. Правила прототипа (docs/prompts.md),
// тексты — data/fallbacks.ts. Чистые функции без сети и DOM.
import {
  ADVISOR_MONEY_RE,
  advisorChatTexts,
  fallbackPlanTexts,
  heurEvalNotes,
  heurEvalPatterns,
  hintText,
  HR_EXPERIENCE_RE,
  hrReactionTexts,
  INTERVIEW_CRITERIA,
  profileNoteText,
  whyFeedbackText,
  type InterviewCriterion,
} from '@/data/fallbacks';
import type { CareerPlan, InterviewEval, RiasecKey } from '@/state/types';
import { words } from '@/ui/text/words';
import { code, HOLLAND_TYPES } from './holland';

/** Что о профессии нужно фолбэкам: поля из shared/professions.json. */
export interface FallbackProfession {
  name: string;
  duty: string;
  skills: readonly string[];
  where: string;
  grow: string;
}

/** Интересы типа: `desc` после «: » («практик: техника, …» → «техника, …»). */
function interests(key: RiasecKey): string {
  const desc = HOLLAND_TYPES[key].desc;
  return desc.split(': ')[1] ?? desc;
}

/** profile_note: длинный текст прототипа с описанием обоих ведущих типов. */
export function profileNoteFallback(answers: readonly RiasecKey[]): string {
  const [first, second] = code(answers);
  return profileNoteText({
    type1: HOLLAND_TYPES[first].name.toLowerCase(),
    type2: HOLLAND_TYPES[second].name.toLowerCase(),
    interests1: interests(first),
    interests2: interests(second),
  });
}

/** why_feedback: обязанности профессии и два первых навыка. */
export function whyFeedbackFallback(
  profession: Pick<FallbackProfession, 'duty' | 'skills'>,
): string {
  return whyFeedbackText({
    dutyLower: profession.duty.toLowerCase(),
    skills2: profession.skills.slice(0, 2).join(', '),
  });
}

/** hr_reaction: меньше стольких слов — «коротковато». */
export const HR_SHORT_WORDS = 12;

/** hr_reaction: правила по порядку, срабатывает первое. */
export function hrReactionFallback(answer: string): string {
  if (words(answer) < HR_SHORT_WORDS) return hrReactionTexts.short;
  if (HR_EXPERIENCE_RE.test(answer)) return hrReactionTexts.experience;
  return hrReactionTexts.other;
}

/** hint: наводящие вопросы по методу STAR. */
export function hintFallback(): string {
  return hintText;
}

/** advisor_chat: про деньги и вакансии — отсылка к сайтам, иначе подсказка этапа. */
export function advisorChatFallback(question: string, stageHint: string): string {
  return (
    advisorChatTexts.prefix + (ADVISOR_MONEY_RE.test(question) ? advisorChatTexts.money : stageHint)
  );
}

/** Шкала 1–5: округление половины вверх (Math.round) и обрезка по краям. */
function scale(value: number): number {
  return Math.max(1, Math.min(5, Math.round(value)));
}

/**
 * interview_eval без ИИ: оценка по правилам прототипа (`heurEval`). Ответы — по порядку трёх
 * вопросов собеседования; `src: 'rules'`, `verdict` пустой.
 */
export function heurEval(professionName: string, answers: readonly string[]): InterviewEval {
  const { examples, reasons, unsure } = heurEvalPatterns;
  const counts = answers.map(words);
  const total = counts.reduce((sum, n) => sum + n, 0);
  const howMany = (re: RegExp) => answers.filter((a) => re.test(a)).length;

  const first = answers[0] ?? '';
  const second = answers[1] ?? '';
  const nameStem = (professionName.split(' ')[0] ?? '').toLowerCase().slice(0, 5);

  const fullness = scale(total / 3 / 8);
  const reasoning = scale(1 + howMany(reasons) * 1.3);
  const experience = scale(1 + howMany(examples) * 1.3);
  const confidence = scale(5 - howMany(unsure) * 1.5 - (counts.some((n) => n < 8) ? 1 : 0));
  const fit = scale(
    2 +
      (first.toLowerCase().includes(nameStem) ? 1 : 0) +
      ((counts[1] ?? 0) >= 20 ? 1 : 0) +
      (reasons.test(second) ? 1 : 0),
  );

  const values: Record<InterviewCriterion, number> = {
    [INTERVIEW_CRITERIA[0]]: fullness,
    [INTERVIEW_CRITERIA[1]]: reasoning,
    [INTERVIEW_CRITERIA[2]]: experience,
    [INTERVIEW_CRITERIA[3]]: confidence,
    [INTERVIEW_CRITERIA[4]]: fit,
  };
  const scores: Record<string, number> = {};
  for (const criterion of INTERVIEW_CRITERIA) scores[criterion] = values[criterion];

  const strengths: string[] = [];
  const improve: string[] = [];
  const note = (ok: boolean, text: { strength: string; improve: string }) => {
    if (ok) strengths.push(text.strength);
    else improve.push(text.improve);
  };
  note(fullness >= 4, heurEvalNotes.fullness);
  note(experience >= 3, heurEvalNotes.examples);
  note(reasoning >= 3, heurEvalNotes.reasons);
  note(confidence >= 4, heurEvalNotes.confidence);

  return { scores, strengths, improve, verdict: '', src: 'rules' };
}

/** Разделитель ступеней карьерного роста в `grow`. */
const GROW_SEPARATOR = '→';

/**
 * career_plan без ИИ (`fallbackPlan` прототипа): три периода из данных профессии.
 * `skills` — выбранные навыки; если их нет, берутся два первых навыка профессии.
 */
export function fallbackPlan(
  profession: FallbackProfession,
  skills: readonly string[],
  goal: string,
): CareerPlan {
  const t = fallbackPlanTexts;
  const sk = skills.length > 0 ? skills : profession.skills.slice(0, 2);
  const [firstGrade = '', next = ''] = profession.grow.split(GROW_SEPARATOR).map((s) => s.trim());
  // как `g[1] || g[0]` в прототипе: нет второй ступени (или она пустая) — берём первую
  const secondGrade = next || firstGrade;
  const where = (profession.where.split(',')[0] ?? '').toLowerCase();
  const target = goal.trim();
  return {
    steps: [
      {
        period: t.foundation.period,
        title: t.foundation.title,
        actions: [
          t.foundation.learn(sk.slice(0, 2).join(', ')),
          t.foundation.practice,
          t.foundation.portfolio,
        ],
      },
      {
        period: t.firstJob.period,
        title: t.firstJob.title(firstGrade),
        actions: [
          t.firstJob.apply(where),
          sk.length > 2 ? t.firstJob.develop(sk.slice(2).join(', ')) : t.firstJob.mentor,
          t.firstJob.review,
        ],
      },
      {
        period: t.nextStep.period,
        title: t.nextStep.title(secondGrade),
        actions: [
          t.nextStep.lead,
          t.nextStep.certify,
          target ? t.nextStep.checkGoal(target) : t.nextStep.checkNoGoal,
        ],
      },
    ],
    risks: [...t.risks],
    first_step: t.firstStep(profession.name),
  };
}
