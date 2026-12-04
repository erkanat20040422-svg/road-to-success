// Тексты окна советника, карты маршрута, паузы, итога и заставки уровня (T-09).
// В компонентах строк нет — только ссылки сюда. Названия этапов — в data/stages.ts.

/** «2 из 3 звёзд»: после «из 3» всегда родительный падеж множественного числа. */
const starsOf = (earned: number, max: number) => `${String(earned)} из ${String(max)} звёзд`;

export const uiScreens = {
  advisor: {
    /** ТЗ: советник не притворяется человеком — подпись видна всегда. */
    name: 'ИИ-советник',
    close: 'Закрыть советника',
    ok: 'Понятно',
    /** Состояние «думает»: на экране три точки, фраза — для скринридера. */
    thinking: 'Советник думает…',
  },
  ask: {
    label: 'Спросить советника',
    placeholder: 'Спросить…',
    send: 'Спросить',
  },
  route: {
    label: 'Карта маршрута',
    soon: 'скоро',
    status: {
      done: 'пройдено',
      current: 'следующая',
      locked: 'закрыто',
      soon: 'скоро',
    },
    stars: starsOf,
    /** «Уровень 2 · Сеть связей — пройдено, 2 из 3 звёзд» */
    station: (name: string, status: string, stars?: string) =>
      stars === undefined ? `${name} — ${status}` : `${name} — ${status}, ${stars}`,
  },
  result: {
    /** «Уровень 1 пройден: 2 из 3 звёзд» */
    summary: (levelLabel: string, earned: number, max: number) =>
      `${levelLabel} пройден: ${starsOf(earned, max)}`,
    best: 'Лучший результат:',
    /** Доступное имя прошлого лучшего результата. */
    bestLabel: (earned: number, max: number) => `Лучший результат: ${starsOf(earned, max)}`,
  },
  pause: {
    title: 'Пауза',
    resume: 'Продолжить',
    sound: (on: boolean) => `Звук: ${on ? 'вкл' : 'выкл'}`,
    map: 'Карта',
    restart: 'Начать заново',
    confirmQuestion: 'Начать игру заново? Ответы, профессия и звёзды сотрутся.',
    confirmYes: 'Да, начать заново',
    confirmNo: 'Отмена',
  },
} as const;
