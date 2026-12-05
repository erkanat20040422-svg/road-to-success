import { describe, expect, it } from 'vitest';
import { lowerFirst, tpl, TplError, tplNames, tplProblems, tplVars, TPL_KEYS } from './tpl';

const vars = tplVars('Инженер-механик', 'ТОО «Пример»');

describe('tpl', () => {
  it('все подстановки', () => {
    expect(TPL_KEYS).toEqual(['profession', 'professionLower', 'company']);
    expect(tpl('Профессия {profession}', vars)).toBe('Профессия Инженер-механик');
    expect(tpl('Работать как {professionLower}', vars)).toBe('Работать как инженер-механик');
    expect(tpl('Звонок в {company}', vars)).toBe('Звонок в ТОО «Пример»');
  });

  it('несколько и повторы в одной строке', () => {
    expect(tpl('{profession} в {company}: {profession}', vars)).toBe(
      'Инженер-механик в ТОО «Пример»: Инженер-механик',
    );
  });

  it('текст без подстановок и скобки без имени не меняются', () => {
    expect(tpl('Просто текст', vars)).toBe('Просто текст');
    expect(tpl('Скобки {} и { пробел }', vars)).toBe('Скобки {} и { пробел }');
  });

  it('неизвестная подстановка — ошибка (dev и тесты)', () => {
    expect(() => tpl('Опечатка {profesion}', vars)).toThrow(TplError);
    expect(() => tpl('Опечатка {profesion}', vars)).toThrow('{profesion}');
    expect(() => tpl('Кириллица {Profession}', vars)).toThrow(TplError);
  });

  it('известная подстановка без значения — ошибка', () => {
    expect(() => tpl('Звонок в {company}', tplVars('Врач'))).toThrow('no value for {company}');
  });

  it('tplNames и tplProblems для проверки данных', () => {
    expect(tplNames('{profession} и {company} и {oops}')).toEqual([
      'profession',
      'company',
      'oops',
    ]);
    expect(tplProblems('{profession} {oops}')).toEqual(['unknown placeholder {oops}']);
    expect(tplProblems('{company}', tplVars('Врач'))).toEqual(['no value for {company}']);
    expect(tplProblems('{company}')).toEqual([]);
  });
});

describe('lowerFirst', () => {
  it('строчная первая буква', () => {
    expect(lowerFirst('Инженер-механик')).toBe('инженер-механик');
    expect(lowerFirst('Журналист / контент-менеджер')).toBe('журналист / контент-менеджер');
    expect(lowerFirst('Врач')).toBe('врач');
  });

  it('аббревиатуры не трогает', () => {
    expect(lowerFirst('HR-менеджер')).toBe('HR-менеджер');
    expect(lowerFirst('UX-дизайнер')).toBe('UX-дизайнер');
  });

  it('пустая строка и одна буква', () => {
    expect(lowerFirst('')).toBe('');
    expect(lowerFirst('Я')).toBe('я');
  });
});
