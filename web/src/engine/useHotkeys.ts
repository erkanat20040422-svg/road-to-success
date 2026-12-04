import { useEffect, useLayoutEffect, useRef } from 'react';

/** Обработчик клавиши. Вернул true — событие съедено: дальше не идёт, preventDefault. */
export type HotkeyHandler = (event: KeyboardEvent) => boolean;

/**
 * Приоритеты: больше — раньше. Диалог раньше ответов: пока печатается текст,
 * Пробел и Enter достаются DialogBox, а не вариантам.
 */
export const HOTKEY_PRIORITY = {
  dialog: 20,
  answer: 10,
} as const;

/**
 * Атрибут контейнера, внутри которого Enter и Пробел на кнопках обрабатывают хоткеи
 * (группа вариантов с roving tabindex). На остальных кнопках Enter и Пробел нажимают саму кнопку.
 */
export const HOTKEYS_SCOPE_ATTR = 'data-hotkeys';

const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const CONTROL =
  'button, a[href], summary, [role="button"], [role="link"], [role="checkbox"], ' +
  '[role="switch"], [role="menuitem"], [role="tab"], [role="radio"], [role="option"]';
const MODAL = '[aria-modal="true"]';

/**
 * Хоткеи игры молчат, если:
 * - событие уже обработано (preventDefault) или нажат Ctrl, Alt или Meta;
 * - фокус в поле ввода (input, textarea, select, contenteditable);
 * - на странице открыто окно `[aria-modal="true"]` (советник на узком экране, пауза, заставка);
 * - Enter или Пробел нажаты на чужой кнопке или ссылке: они нажимают её саму.
 */
export function shouldIgnoreHotkey(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing) return true;
  if (event.ctrlKey || event.altKey || event.metaKey) return true;
  const target = event.target;
  if (target instanceof Element) {
    if (target.closest(FIELD) !== null) return true;
    if (target instanceof HTMLElement && target.isContentEditable) return true;
    const activates = event.key === 'Enter' || event.key === ' ';
    const onControl = target.closest(CONTROL) !== null;
    const inScope = target.closest(`[${HOTKEYS_SCOPE_ATTR}]`) !== null;
    if (activates && onControl && !inScope) return true;
  }
  return document.querySelector(MODAL) !== null;
}

interface Entry {
  priority: number;
  order: number;
  handler: { current: HotkeyHandler };
}

// Один слушатель на window на всех: висит, пока зарегистрирован хотя бы один обработчик.
const entries = new Set<Entry>();
let counter = 0;

function onKeyDown(event: KeyboardEvent): void {
  if (shouldIgnoreHotkey(event)) return;
  // При равном приоритете первым спрашиваем последний смонтированный: он «сверху».
  const queue = [...entries].sort((a, b) => b.priority - a.priority || b.order - a.order);
  for (const entry of queue) {
    if (entry.handler.current(event)) {
      event.preventDefault();
      return;
    }
  }
}

export interface HotkeyOptions {
  /** Больше — раньше. По умолчанию 0. */
  priority?: number;
  /** false — обработчик снят. */
  enabled?: boolean;
}

/**
 * Подписывает обработчик на общий слушатель keydown. Обработчик можно передавать новой функцией
 * на каждом рендере: перерегистрации нет, вызывается всегда последняя версия.
 */
export function useHotkeys(handler: HotkeyHandler, options: HotkeyOptions = {}): void {
  const { priority = 0, enabled = true } = options;
  const ref = useRef(handler);

  useLayoutEffect(() => {
    ref.current = handler;
  });

  useEffect(() => {
    if (!enabled) return;
    counter += 1;
    const entry: Entry = { priority, order: counter, handler: ref };
    entries.add(entry);
    if (entries.size === 1) window.addEventListener('keydown', onKeyDown);
    return () => {
      entries.delete(entry);
      if (entries.size === 0) window.removeEventListener('keydown', onKeyDown);
    };
  }, [priority, enabled]);
}

/** Сколько обработчиков сейчас подписано (для тестов). */
export function hotkeyHandlerCount(): number {
  return entries.size;
}
