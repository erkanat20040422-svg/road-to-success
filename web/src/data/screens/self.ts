// Этап «Познай себя» (T-14): тест Холланда и профиль. Вопросы и названия типов —
// shared/holland.json, здесь только подписи экрана (V.quiz и V.profile прототипа).

/** «Аналитик: …» — описание типа с заглавной (в holland.json оно со строчной). */
function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const selfScreen = {
  quiz: {
    /** TopBar: «Познай себя · вопрос 2 из 6». */
    title: (stage: string, n: number, total: number) =>
      `${stage} · вопрос ${String(n)} из ${String(total)}`,
    /** Диалог: «Вопрос 2 из 6. Каким ты видишь…» */
    question: (n: number, total: number, text: string) =>
      `Вопрос ${String(n)} из ${String(total)}. ${text}`,
  },
  profile: {
    /** TopBar на экране профиля. */
    title: (stage: string) => `${stage} · твой профиль`,
    /** Табличка над героем: «Твой код» и сам код крупно. */
    codeLabel: 'Твой код',
    /** Подпись списка полосок для скринридера. */
    barsLabel: 'Баллы по шести типам',
    /**
     * Диалог: код, названия двух типов и их описания (h2 и lead V.profile прототипа).
     * «Твой профессиональный профиль — SI: Социальный + Исследовательский. Помощник: …; аналитик: …»
     */
    text: (code: string, name1: string, name2: string, desc1: string, desc2: string) =>
      `Твой профессиональный профиль — ${code}: ${name1} + ${name2}. ${upperFirst(desc1)}; ${desc2}.`,
    /** Подпись группы кнопок. */
    prompt: 'Что дальше?',
    next: 'Дальше: выбрать профессию',
    retake: 'Пройти тест заново',
  },
} as const;
