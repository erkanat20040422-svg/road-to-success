import { describe, expect, it } from 'vitest';

// Конвенция проекта: тексты только в данных (src/data/**), в коде русских строк нет.
// Проверяется весь web/src, кроме:
// - src/data/** — там тексты и живут;
// - тестов и помощников для тестов (*.test.*, state/testing.ts);
// - сгенерированной таблицы ширин глифов (ui/text/glyphWidths.ts).
// Комментарии на русском разрешены. Сообщения для разработчика в `new Error(…)` и `console.*(…)`
// игрок не видит — они тоже не считаются.
const sources = import.meta.glob<string>(
  [
    '../**/*.{ts,tsx}',
    '!../data/**',
    '!../**/*.test.*',
    '!../state/testing.ts',
    '!../ui/text/glyphWidths.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
);

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

/** Строковый аргумент в `new XxxError('…')` и `console.warn('…')` — не текст игры. */
function stripDevMessages(code: string): string {
  return code.replace(
    /(new \w*Error|console\.\w+)\(\s*(['"`])(?:\\.|(?!\2).)*\2/g,
    (_, call: string) => `${call}(''`,
  );
}

describe('тексты только в src/data', () => {
  it('проверяется весь src', () => {
    const files = Object.keys(sources);
    expect(files.length).toBeGreaterThanOrEqual(50);
    expect(files).toContain('../engine/Zones.tsx');
    expect(files).toContain('../ui/DialogBox.tsx');
    expect(files).toContain('../engine/LevelRunner.tsx');
    expect(files).toContain('../stages/StageStub.tsx');
    expect(files).toContain('./App.tsx');
    expect(files.some((f) => f.startsWith('../data/'))).toBe(false);
    expect(files.some((f) => f.includes('.test.'))).toBe(false);
  });

  it('сообщения для разработчика не считаются', () => {
    expect(stripDevMessages(`throw new Error('нет провайдера');`)).not.toMatch(/[А-Яа-яЁё]/);
    expect(stripDevMessages(`console.warn("длинно: " + x)`)).not.toMatch(/[А-Яа-яЁё]/);
    expect(stripDevMessages(`label = 'Привет'`)).toMatch(/[А-Яа-яЁё]/);
  });

  it.each(Object.entries(sources))('%s без кириллицы вне комментариев', (_, code) => {
    const lines = stripDevMessages(stripComments(code))
      .split('\n')
      .filter((line) => /[А-Яа-яЁё]/.test(line));
    expect(lines).toEqual([]);
  });
});
