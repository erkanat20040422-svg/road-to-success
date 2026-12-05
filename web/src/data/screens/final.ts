// Тексты финала (T-25, T-26): карьерный паспорт, «Скопировать текстом», отзыв, «Сыграть снова».
// Перенос V.result, copy и copyFb из reference/prototype.html.

/** «2 из 3» */
const outOf = (n: number, max: number) => `${String(n)} из ${String(max)}`;

export const finalTexts = {
  /** Карточка-документ в сцене. */
  card: {
    title: 'Карьерный паспорт',
    code: (code: string) => `Код Холланда: ${code}`,
    /** Тест не пройден (только в dev): кода нет. */
    noCode: '—',
    profession: (name: string) => `Профессия: ${name}`,
    /** Подпись звёзд уровня для скринридера: «Уровень 1 · Первый контакт: 2 из 3». */
    levelStars: (level: string, stars: number, max: number) => `${level}: ${outOf(stars, max)}`,
    starsLabel: 'Звёзды за уровни',
  },
  /** Страницы паспорта в диалоге: то, что не влезло в карточку. */
  pages: {
    goal: (goal: string) => `Цель на 5 лет: ${goal}`,
    skills: (skills: readonly string[]) => `Навыки в фокусе: ${skills.join(', ')}`,
  },
  menu: {
    prompt: 'Это твой карьерный паспорт. Скопируй его и вернись к плану через полгода.',
    copy: 'Скопировать текстом',
    feedback: 'Оставить отзыв',
    again: 'Сыграть снова',
  },
  /** «Сыграть снова» стирает паспорт и весь прогресс. */
  confirm: {
    prompt:
      'Начать игру заново? Паспорт и весь прогресс сотрутся. Скопируй паспорт, если ещё не сделал этого.',
    yes: 'Да, начать заново',
    no: 'Нет, остаться',
  },
  copy: {
    passportDone: 'Паспорт скопирован. Вставь его в заметки или отправь себе в мессенджер.',
    feedbackDone: 'Отзыв скопирован. Отправь его тем, кто дал тебе поиграть.',
    failed:
      'Не получилось скопировать: браузер не дал доступ к буферу обмена. Попробуй ещё раз или открой игру в другом браузере.',
  },
  feedback: {
    rate: 'Оцени игру от 1 до 5. Это поможет её улучшить.',
    /** Кнопка оценки для скринридера: «4 из 5». */
    rateLabel: (n: number) => outOf(n, 5),
    comment: 'Что было полезно, а что стоит улучшить?',
    placeholder: 'Пара слов или пусто',
    thanks: 'Спасибо! Скопируй отзыв и отправь его тем, кто дал тебе поиграть.',
    copy: 'Скопировать отзыв',
    back: 'К паспорту',
  },
  /** Текст паспорта для буфера обмена (copy прототипа). */
  passportText: {
    title: (game: string) => `${game}: мой карьерный паспорт`,
    profile: (code: string, names: string) => `Профиль Холланда: ${code} (${names})`,
    noProfile: 'Профиль Холланда: тест не пройден',
    /** Названия типов через « + », как codeText() прототипа. */
    typesSeparator: ' + ',
    profession: (name: string) => `Профессия: ${name}`,
    starsTitle: 'Звёзды за уровни:',
    level: (level: string, stars: number, max: number) => `${level}: ${outOf(stars, max)}`,
    goal: (goal: string) => `Цель на 5 лет: ${goal}`,
    skills: (skills: readonly string[]) => `Навыки в фокусе: ${skills.join(', ')}`,
    planTitle: 'План:',
    step: (period: string, title: string) => `${period}: ${title}`,
    action: (text: string) => `  - ${text}`,
    risksTitle: 'Возможные трудности:',
    risk: (text: string) => `  - ${text}`,
    firstStep: (text: string) => `Первый шаг: ${text}`,
  },
  /** Текст отзыва для буфера обмена (copyFb прототипа). */
  feedbackText: {
    title: (game: string) => `Отзыв об игре «${game}»`,
    rating: (rating: number) => `Оценка: ${rating > 0 ? String(rating) : '—'} из 5`,
    profession: (name: string) => `Профессия в игре: ${name}`,
    noProfession: 'Профессия в игре: не выбрана',
    comment: (text: string) => `Комментарий: ${text}`,
  },
} as const;
