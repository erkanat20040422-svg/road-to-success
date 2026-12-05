// Чистая логика этапа «План карьеры»: список навыков, выбор с отменой, страницы плана.
import { planTexts, SOFT_SKILLS } from '@/data/screens/plan';
import { MAX_PLAN_SKILLS, type CareerPlan } from '@/state';

/** Навыки на выбор: сначала навыки профессии, потом общие, без повторов. */
export function skillOptions(
  professionSkills: readonly string[],
  soft: readonly string[] = SOFT_SKILLS,
): string[] {
  return [...new Set([...professionSkills, ...soft])];
}

export interface SkillToggle {
  selected: string[];
  /** Пятый навык не добавлен. */
  tooMany: boolean;
}

/** Клик по навыку: выбранный снимается, новый добавляется, если ещё есть место. */
export function toggleSkill(
  selected: readonly string[],
  skill: string,
  max: number = MAX_PLAN_SKILLS,
): SkillToggle {
  if (selected.includes(skill)) {
    return { selected: selected.filter((s) => s !== skill), tooMany: false };
  }
  if (selected.length >= max) return { selected: [...selected], tooMany: true };
  return { selected: [...selected, skill], tooMany: false };
}

/** Страница плана в диалоге и подпись таблички в сцене. */
export interface PlanPage {
  label: string;
  text: string;
}

/** План по страницам: периоды, риски (если есть), первый шаг на этой неделе. */
export function planPages(plan: CareerPlan): PlanPage[] {
  const t = planTexts.show;
  const pages: PlanPage[] = plan.steps.map((step) => ({ label: step.period, text: t.step(step) }));
  if (plan.risks.length > 0) pages.push({ label: t.risksLabel, text: t.risks(plan.risks) });
  pages.push({ label: t.firstStepLabel, text: t.firstStep(plan.first_step) });
  return pages;
}
