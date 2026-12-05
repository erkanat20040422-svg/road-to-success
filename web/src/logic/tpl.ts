// Подстановки в текстах уровней: {profession}, {professionLower}, {company} (docs/architecture.md,
// тип Tpl). Опечатка в данных — ошибка в dev-сборке и в тестах, в продакшне текст остаётся как есть.

/** Текст с подстановками. */
export type Tpl = string;

/** Все известные подстановки. Новая подстановка — сюда и в tplVars. */
export const TPL_KEYS = ['profession', 'professionLower', 'company'] as const;
export type TplKey = (typeof TPL_KEYS)[number];

/** Значения подстановок. Не переданное значение — ошибка, если текст его просит. */
export type TplVars = Readonly<Partial<Record<TplKey, string>>>;

/** {name}: латиница и цифры, как у ключей TPL_KEYS. Фигурные скобки без имени — просто текст. */
const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

export class TplError extends Error {
  override name = 'TplError';
}

function isTplKey(name: string): name is TplKey {
  return (TPL_KEYS as readonly string[]).includes(name);
}

/** Имена подстановок в тексте по порядку (с повторами). */
export function tplNames(text: string): string[] {
  return Array.from(text.matchAll(PLACEHOLDER), (match) => match[1] ?? '');
}

/** Проблемы текста: неизвестные подстановки и подстановки без значения в vars. */
export function tplProblems(text: string, vars?: TplVars): string[] {
  const problems: string[] = [];
  for (const name of tplNames(text)) {
    if (!isTplKey(name)) problems.push(`unknown placeholder {${name}}`);
    else if (vars && vars[name] === undefined) problems.push(`no value for {${name}}`);
  }
  return problems;
}

/**
 * Раскрывает подстановки. Неизвестная подстановка или подстановка без значения:
 * в dev и в тестах — TplError, в продакшне — остаётся как есть (игра не падает).
 */
export function tpl(text: Tpl, vars: TplVars): string {
  return text.replace(PLACEHOLDER, (whole, name: string) => {
    const value = isTplKey(name) ? vars[name] : undefined;
    if (value !== undefined) return value;
    if (import.meta.env.DEV) {
      const why = isTplKey(name) ? 'no value for' : 'unknown placeholder';
      throw new TplError(`tpl: ${why} ${whole} in "${text}"`);
    }
    return whole;
  });
}

/**
 * «Инженер-механик» → «инженер-механик», «HR-менеджер» и «UX-дизайнер» не трогает:
 * строчной делается только первая буква и только если вторая не заглавная (не аббревиатура).
 */
export function lowerFirst(name: string): string {
  const [first = '', second = ''] = name;
  if (first === '' || (second !== '' && second !== second.toLowerCase())) return name;
  return first.toLowerCase() + name.slice(first.length);
}

/** Значения подстановок из названия профессии и компании (компания — контент кластера, T-23). */
export function tplVars(profession: string, company?: string): TplVars {
  return { profession, professionLower: lowerFirst(profession), company };
}
