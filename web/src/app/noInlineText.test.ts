import { describe, expect, it } from 'vitest';

// Конвенция проекта: тексты только в данных (src/data/**), в компонентах русских строк нет.
// Проверяем компоненты T-07; комментарии на русском разрешены.
const sources = import.meta.glob<string>(
  ['../ui/GameShell*.tsx', '../ui/TopBar*.tsx', '../ui/layout*.ts', './*.tsx', '!**/*.test.*'],
  { query: '?raw', import: 'default', eager: true },
);

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

describe('тексты только в src/data', () => {
  it('файлы найдены', () => {
    expect(Object.keys(sources).length).toBeGreaterThanOrEqual(6);
  });

  it.each(Object.entries(sources))('%s без кириллицы вне комментариев', (_, code) => {
    const lines = stripComments(code)
      .split('\n')
      .filter((line) => /[А-Яа-яЁё]/.test(line));
    expect(lines).toEqual([]);
  });
});
