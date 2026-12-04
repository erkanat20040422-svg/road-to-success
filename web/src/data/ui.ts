// Тексты интерфейса. В компонентах строк нет — только ссылки сюда.
export const ui = {
  title: 'Карьерный выбор',
  server: {
    checking: 'сервер: проверяем…',
    ok: 'сервер: ok',
    down: 'сервер недоступен',
  },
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
  demo: {
    levelTitle: 'Охота за вакансиями',
    zones: {
      scene: 'Сцена',
      dialog: 'Диалог',
      answer: 'Ответы',
      side: 'ИИ-советник',
    },
    /** «320×96» */
    size: (w: number, h: number) => `${String(w)}×${String(h)}`,
    /** «×4 · широкий» */
    mode: (k: number, narrow: boolean) =>
      `×${Number.isInteger(k) ? String(k) : k.toFixed(2)} · ${narrow ? 'узкий' : 'широкий'}`,
    glyphs: 'Ёё Йй Щщ Ъъ — ЁЖИК, ПОДЪЁМ, ещё',
    speaker: 'Мира, HR',
    dialogText:
      'Привет! Сегодня ярмарка вакансий: подойди к стендам, где ищут стажёров, и объясни, ' +
      'чем ты полезен. Не знаешь, с чего начать разговор? Ещё раз всё обдумай и жми «?».',
    sideOpen: 'Открыть советника',
    sideClose: 'Закрыть советника',
    sideHint: 'Колонка справа, на узком окне — поверх сцены. Esc закрывает окно.',
    paused: 'пауза (демо)',
    closeGlyph: '×',
  },
} as const;
