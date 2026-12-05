// Тексты интерфейса. В компонентах строк нет — только ссылки сюда.
export const ui = {
  title: 'Карьерный выбор',
  topBar: {
    /** «Уровень 3 из 5» */
    level: (current: number, total: number) => `Уровень ${String(current)} из ${String(total)}`,
    separator: ' · ',
    /** Доступное имя блока звёзд: «Звёзды: 2 из 3». */
    stars: (earned: number, max: number) => `Звёзды: ${String(earned)} из ${String(max)}`,
    pause: 'Пауза',
    sound: 'Звук',
    /** Кнопка «?»: позвать ИИ-советника вручную (T-09). */
    help: 'Позвать ИИ-советника',
  },
  /** Телефон вертикально (RotateHint). */
  rotate: {
    title: 'Поверни телефон',
    text: 'Игра рассчитана на горизонтальный экран: так текст крупнее и кнопки удобнее.',
    dismiss: 'Играть вертикально',
  },
} as const;
