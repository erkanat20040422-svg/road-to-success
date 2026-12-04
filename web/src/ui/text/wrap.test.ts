import { describe, expect, it } from 'vitest';
import { measure } from './measure';
import { layoutText, paginate, wrapText } from './wrap';

// Ширины Ark Pixel 10px: пробел 5, a 5, i 4, m 6, Ж 8, Щ 9, — 10.
const NBSP = ' ';

const DIALOG =
  'Привет! Сегодня ярмарка вакансий: подойди к стендам, где ищут стажёров, и объясни, ' +
  'чем ты полезен. Не знаешь, с чего начать разговор? Сначала представься и назови профессию, ' +
  'потом спроси, какие задачи у стажёров в первый месяц, и только после этого расскажи о своём ' +
  'опыте: учебные проекты, практика, волонтёрство. Не забудь взять контакты и поблагодарить. ' +
  'Ещё одно длинное слово: достопримечательность.';

/** Жадность: следующее слово абзаца уже не влезло бы на строку. */
function nextWordWouldFit(line: string, next: string, width: number): boolean {
  const word = next.split(' ')[0] ?? '';
  return measure(`${line} ${word}`) <= width;
}

describe('measure', () => {
  it('складывает ширины символов', () => {
    expect(measure('')).toBe(0);
    expect(measure('ai')).toBe(9);
    expect(measure('Ж Щ')).toBe(22);
    expect(measure('a—a')).toBe(20);
  });

  it('перевод строки не считает', () => {
    expect(measure('a\na')).toBe(10);
  });
});

describe('wrapText', () => {
  it('рвёт по пробелам, пробел на месте переноса пропадает', () => {
    expect(wrapText('aaa aaa', 15)).toEqual(['aaa', 'aaa']);
    expect(wrapText('aa aa', 25)).toEqual(['aa aa']);
    expect(wrapText('aa aa', 24)).toEqual(['aa', 'aa']);
  });

  it('неразрывный пробел склеивает слова', () => {
    expect(wrapText('a aa aa', 25)).toEqual(['a aa', 'aa']);
    expect(wrapText(`a aa${NBSP}aa`, 25)).toEqual(['a', `aa${NBSP}aa`]);
  });

  it('\\n — принудительный перенос, пустой абзац — пустая строка', () => {
    expect(wrapText('aa\nbb', 100)).toEqual(['aa', 'bb']);
    expect(wrapText('aa\n\nbb', 100)).toEqual(['aa', '', 'bb']);
    expect(wrapText('aa\n', 100)).toEqual(['aa', '']);
    expect(wrapText('', 100)).toEqual(['']);
  });

  it('слово шире строки рвётся по буквам, хвост продолжает строку', () => {
    expect(wrapText('aaaaaaaa', 15)).toEqual(['aaa', 'aaa', 'aa']);
    expect(wrapText('x aaaaaaaa', 15)).toEqual(['x', 'aaa', 'aaa', 'aa']);
    expect(wrapText('aaaaaaa b', 15)).toEqual(['aaa', 'aaa', 'a b']);
  });

  it('пробелы в начале абзаца остаются, в конце — пропадают', () => {
    expect(wrapText('  aa  ', 100)).toEqual(['  aa']);
  });

  it('indent укорачивает только первую строку', () => {
    expect(wrapText('aa aa aa', 25)).toEqual(['aa aa', 'aa']);
    expect(wrapText('aa aa aa', 25, 10)).toEqual(['aa', 'aa aa']);
  });

  it('у строк верные индексы в исходном тексте', () => {
    const text = 'aa   bb\ncc';
    const lines = layoutText(text, 10);
    expect(lines).toEqual([
      { text: 'aa', start: 0, end: 2 },
      { text: 'bb', start: 5, end: 7 },
      { text: 'cc', start: 8, end: 10 },
    ]);
    for (const line of lines) expect(text.slice(line.start, line.end)).toBe(line.text);
  });

  it.each([300, 204])('реплика при ширине %i: строки не шире окна, перенос жадный', (width) => {
    const lines = wrapText(DIALOG, width);
    expect(lines.length).toBeGreaterThan(3);
    lines.forEach((line, i) => {
      expect(measure(line)).toBeLessThanOrEqual(width);
      const next = lines[i + 1];
      if (next !== undefined) expect(nextWordWouldFit(line, next, width)).toBe(false);
    });
    expect(lines.join(' ')).toBe(DIALOG);
  });

  it('при ширине 204 строк больше, чем при 300', () => {
    expect(wrapText(DIALOG, 204).length).toBeGreaterThan(wrapText(DIALOG, 300).length);
  });
});

describe('paginate', () => {
  const lines = ['1', '2', '3', '4', '5', '6', '7'];

  it('делит по perPage, последняя страница короче', () => {
    expect(paginate(lines, 3)).toEqual([['1', '2', '3'], ['4', '5', '6'], ['7']]);
  });

  it('perPage меньше 1 — по строке на страницу; пусто — нет страниц', () => {
    expect(paginate(['a', 'b'], 0)).toEqual([['a'], ['b']]);
    expect(paginate([], 3)).toEqual([]);
  });

  it.each([300, 204])('длинная реплика при ширине %i — 3+ страницы по 3 строки', (width) => {
    const pages = paginate(wrapText(DIALOG, width), 3);
    expect(pages.length).toBeGreaterThanOrEqual(3);
    expect(pages.slice(0, -1).every((page) => page.length === 3)).toBe(true);
  });
});
