// Порядок вариантов теста Холланда, как в V.quiz прототипа: RIASEC, сдвинутый на 2 × номер
// вопроса. Так один и тот же тип не стоит всё время на одном месте сетки.
import { RIASEC_KEYS, type RiasecKey } from '@/state';

export function quizKeys(question: number): RiasecKey[] {
  const shift = (question * 2) % RIASEC_KEYS.length;
  return [...RIASEC_KEYS.slice(shift), ...RIASEC_KEYS.slice(0, shift)];
}
