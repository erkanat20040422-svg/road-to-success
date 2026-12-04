/**
 * Число слов, как во всех проверках ввода и фолбэках (docs/prompts.md, «Подсчёт слов»):
 * слово — кусок текста без пробелов.
 */
export function words(text: string): number {
  return (text.trim().match(/\S+/g) ?? []).length;
}
