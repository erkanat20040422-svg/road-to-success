import { describe, expect, it } from 'vitest';
import {
  assembleLetter,
  letterFeedbackFallback,
  letterResult,
  readLetter,
  scoreLetter,
  sheetRows,
  type LetterConfig,
  type LetterFeedbackTexts,
} from './letter';

// Короткие настройки на двух слотах: логика не зависит от текстов уровня.
const config: LetterConfig = {
  title: 'letter',
  ready: 'ready',
  slots: [
    {
      slot: 'subject',
      label: 'S',
      prompt: 'subject?',
      good: 'good subject',
      options: [
        { text: 'empty', letter: '', correct: false, fix: 'add subject' },
        { text: 'Job: {profession}', correct: true },
      ],
    },
    {
      slot: 'signature',
      label: 'Sign',
      prompt: 'sign?',
      good: 'good sign',
      options: [
        { text: 'Regards, Alex', correct: true },
        { text: 'kotik2005@', correct: false, fix: 'fix mail' },
      ],
    },
  ],
};

const texts: LetterFeedbackTexts = {
  allGood: 'all good',
  good: (parts) => `good: ${parts}.`,
  fix: (parts) => `fix: ${parts}.`,
  noneGood: 'none good.',
};

const tpl = (text: string) => text.replace('{profession}', 'Dev');

describe('письмо из блоков', () => {
  it('собирает письмо по выбранным вариантам: подстановки раскрыты, пустая тема — пустая строка', () => {
    expect(assembleLetter(config, [1, 0], tpl)).toEqual({
      subject: 'Job: Dev',
      signature: 'Regards, Alex',
    });
    expect(assembleLetter(config, [0], tpl)).toEqual({ subject: '' });
  });

  it('счёт: верный блок — 1 очко из числа слотов', () => {
    expect(scoreLetter(config, [1, 0])).toEqual({ score: 2, max: 2 });
    expect(scoreLetter(config, [0, 0])).toEqual({ score: 1, max: 2 });
    expect(scoreLetter(config, [0, 1])).toEqual({ score: 0, max: 2 });
    expect(scoreLetter(config, [])).toEqual({ score: 0, max: 2 });
  });

  it('результат механики: очки и тексты по слотам', () => {
    expect(letterResult(config, [0, 1], tpl)).toEqual({
      score: 0,
      max: 2,
      answers: { subject: '', signature: 'kotik2005@' },
    });
  });

  it('readLetter берёт только известные слоты со строками', () => {
    expect(readLetter({ subject: 'a', greeting: 1, other: 'x', signature: '' })).toEqual({
      subject: 'a',
      signature: '',
    });
    expect(readLetter(undefined)).toEqual({});
    expect(readLetter('text')).toEqual({});
  });

  it('заготовка отзыва: всё верно, что получилось и что поправить, ничего не получилось', () => {
    const fallback = (picks: number[]) =>
      letterFeedbackFallback(config, assembleLetter(config, picks, tpl), texts, tpl);
    expect(fallback([1, 0])).toBe('all good');
    expect(fallback([1, 1])).toBe('good: good subject. fix: fix mail.');
    expect(fallback([0, 1])).toBe('none good. fix: add subject; fix mail.');
  });

  it('лист: тема строкой с подписью, впереди — подписи в скобках, пустой блок без строк', () => {
    const letter = assembleLetter(config, [0], tpl);
    expect(sheetRows(config, letter, 1, 300, tpl)).toEqual([
      { slot: 'subject', state: 'done', lines: ['S:'] },
      { slot: 'signature', state: 'current', lines: ['[Sign]'] },
    ]);
    const full = assembleLetter(config, [1, 0], tpl);
    expect(sheetRows(config, full, 2, 300, tpl).map((r) => [r.state, r.lines])).toEqual([
      ['done', ['S: Job: Dev']],
      ['done', ['Regards, Alex']],
    ]);
  });
});
