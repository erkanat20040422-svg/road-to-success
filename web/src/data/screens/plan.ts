// Тексты этапа «План карьеры» (T-24): цель на 5 лет, навыки, показ плана.
// Перенос V.plan, mkPlan и planView из reference/prototype.html.
import skills from '../../../../shared/skills.json';
import type { CareerPlan } from '@/state';

/**
 * Общие навыки (SOFT прототипа). Канон — shared/skills.json: сервер принимает в career_plan
 * только навыки профессии и этот список.
 */
export const SOFT_SKILLS: readonly string[] = skills.soft;

/** Маркер пункта списка в диалоге и в тексте паспорта. */
const BULLET = '- ';

const list = (items: readonly string[]) => items.map((item) => `${BULLET}${item}`).join('\n');

export const planTexts = {
  goal: {
    prompt: 'Кем ты хочешь стать через 5 лет? Напиши свою цель.',
    /** professionLower — из clusterVars: «HR-менеджер» не становится «hR-менеджер». */
    placeholder: (professionLower: string) =>
      `Например: ведущий специалист (${professionLower}) в крупной компании`,
    /** Как в прототипе: «хотя бы парой слов». */
    minWords: 2,
    tooShort: 'Опиши цель хотя бы парой слов.',
    /** Кнопка в сцене: наводящий вопрос советника (hint, step: goal). */
    hint: 'Подсказка советника',
    /** Заготовка hint для шага goal: наводящие вопросы без готового ответа. */
    hintFallback:
      'Представь обычный рабочий день через 5 лет. Где ты работаешь, чем занят и что умеешь лучше, чем сейчас? Опиши это своими словами.',
  },
  skills: {
    /** Вопрос в диалоге и в плашке панели. */
    prompt: (picked: number, max: number) =>
      `Какие навыки хочешь развить? Выбери до четырёх. Выбрано: ${String(picked)} из ${String(max)}`,
    done: 'Составить план',
    empty: 'Выбери хотя бы один навык.',
    tooMany: 'Можно выбрать не больше четырёх навыков.',
  },
  /** Диалог, пока советник составляет план. */
  wait: 'Советник составляет план…',
  show: {
    /** «0–1 год · Фундамент» и действия списком. */
    step: (step: CareerPlan['steps'][number]) =>
      `${step.period} · ${step.title}\n${list(step.actions)}`,
    risks: (risks: readonly string[]) => `Возможные трудности:\n${list(risks)}`,
    firstStep: (text: string) => `Первый шаг на этой неделе: ${text}`,
    /** Подпись на табличке в сцене, пока читаем риски и первый шаг. */
    risksLabel: 'Трудности',
    firstStepLabel: 'Первый шаг',
  },
  after: {
    prompt: 'План готов. Что дальше?',
    next: 'Дальше',
    again: 'Пересобрать план',
  },
} as const;
