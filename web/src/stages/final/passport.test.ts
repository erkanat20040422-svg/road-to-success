import { describe, expect, it, vi } from 'vitest';
import { finished, levelResult, run, withProfession } from '@/state/testing';
import {
  browserClipboard,
  copyText,
  feedbackText,
  levelStars,
  passportPages,
  passportText,
} from './passport';

describe('passportText', () => {
  it('паспорт готового прогресса: профиль, профессия, звёзды, цель, навыки, план, первый шаг', () => {
    expect(passportText(finished())).toBe(
      [
        'Карьерный выбор: мой карьерный паспорт',
        'Профиль Холланда: IR (Исследовательский + Реалистический)',
        'Профессия: Программист (backend)',
        '',
        'Звёзды за уровни:',
        'Уровень 1 · Первый контакт: 2 из 3',
        'Уровень 2 · Сеть связей: 2 из 3',
        'Уровень 3 · Охота за вакансиями: 2 из 3',
        'Уровень 4 · Резюме: 2 из 3',
        'Уровень 5 · Большой день: 2 из 3',
        '',
        'Цель на 5 лет: Стать senior-разработчиком',
        'Навыки в фокусе: Английский язык',
        '',
        'План:',
        '0–1 год: Старт',
        '  - Курс по основам',
        '  - Учебный проект',
        '1–3 года: Рост',
        '  - Стажировка',
        '',
        'Возможные трудности:',
        '  - Выгорание',
        '',
        'Первый шаг: Записаться на курс',
      ].join('\n'),
    );
  });

  it('непройденный уровень — 0 звёзд', () => {
    const progress = run(
      [{ type: 'startLevel', level: 'level5' }, levelResult('level5', 3)],
      withProfession(),
    );
    expect(levelStars(progress).map((l) => l.stars)).toEqual([0, 0, 0, 0, 3]);
    expect(passportText(progress)).toContain('Уровень 1 · Первый контакт: 0 из 3');
    expect(passportText(progress)).toContain('Уровень 5 · Большой день: 3 из 3');
  });

  it('страницы диалога: цель, навыки, план, риски, первый шаг', () => {
    expect(passportPages(finished())).toEqual([
      'Цель на 5 лет: Стать senior-разработчиком',
      'Навыки в фокусе: Английский язык',
      '0–1 год · Старт\n- Курс по основам\n- Учебный проект',
      '1–3 года · Рост\n- Стажировка',
      'Возможные трудности:\n- Выгорание',
      'Первый шаг на этой неделе: Записаться на курс',
    ]);
  });
});

describe('feedbackText', () => {
  it('оценка, профессия, комментарий', () => {
    const progress = run(
      [{ type: 'setFeedback', rating: 4, text: '  Добавьте уровней  ' }],
      finished(),
    );
    expect(feedbackText(progress)).toBe(
      [
        'Отзыв об игре «Карьерный выбор»',
        'Оценка: 4 из 5',
        'Профессия в игре: Программист (backend)',
        'Комментарий: Добавьте уровней',
      ].join('\n'),
    );
  });

  it('без оценки — прочерк', () => {
    expect(feedbackText(finished())).toContain('Оценка: — из 5');
  });
});

describe('copyText', () => {
  it('скопировано', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    await expect(copyText('паспорт', { writeText })).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('паспорт');
  });

  it('браузер отказал — false, без исключения', async () => {
    const writeText = vi.fn(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    await expect(copyText('паспорт', { writeText })).resolves.toBe(false);
  });

  it('буфера нет (как в jsdom и на http не с localhost) — false', async () => {
    expect(browserClipboard()).toBeUndefined();
    await expect(copyText('паспорт')).resolves.toBe(false);
  });
});
