// Тексты диалога и зоны ответа (T-08): подписи кнопок, доступные имена, шаблоны.
// В компонентах строк нет — только ссылки сюда. Тексты экранов T-09 — в uiScreens.ts.
export const uiControls = {
  dialog: {
    /** Кнопка ▼: листать дальше. */
    next: 'Дальше',
    /** Для скринридера: «Мира, HR: Здравствуйте!» */
    said: (speaker: string, text: string) => `${speaker}: ${text}`,
  },
  choices: {
    /** Номер варианта в столбце: «1.» */
    number: (n: number) => `${String(n)}.`,
  },
  quiz: {
    back: 'Назад',
    backLabel: 'Назад, к предыдущему вопросу',
  },
  input: {
    submit: 'Отправить',
    /** Счётчик под полем: «123 / 1500». */
    counter: (count: number, max: number) => `${String(count)} / ${String(max)}`,
    /** Доступное описание счётчика. */
    counterLabel: (count: number, max: number) =>
      `Набрано ${String(count)} из ${String(max)} символов`,
    /** Подсказка для скринридера: как отправить и как перенести строку. */
    keysHint: 'Enter — отправить, Shift+Enter — новая строка',
  },
} as const;
