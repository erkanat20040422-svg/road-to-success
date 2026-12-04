// Общее управление группой вариантов (Choices и QuizGrid): выделение ▶, мышь, цифры, стрелки,
// Enter и Пробел, roving tabindex. Хоткеи — через useHotkeys с приоритетом answer.
import { useState, type FocusEvent, type MouseEvent, type RefObject } from 'react';
import { HOTKEY_PRIORITY, HOTKEYS_SCOPE_ATTR, useHotkeys } from '@/engine/useHotkeys';

export type ArrowKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

/** Куда переходит выделение по стрелке. */
export type MoveFn = (index: number, key: ArrowKey, count: number) => number;

const ARROWS = new Set<string>(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function isArrow(key: string): key is ArrowKey {
  return ARROWS.has(key);
}

/** По кругу: ↑ ← — назад, ↓ → — вперёд. */
export const moveInList: MoveFn = (index, key, count) => {
  const step = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
  return (index + step + count) % count;
};

export interface OptionGroupConfig {
  count: number;
  disabled: boolean;
  onChoose: (index: number) => void;
  move: MoveFn;
  /** Набор вариантов сменился — выделение снова на первом. */
  resetKey: string;
  /** Контейнер группы: стрелки переводят фокус на вариант, если он уже внутри. */
  groupRef: RefObject<HTMLDivElement>;
}

export interface OptionProps {
  tabIndex: number;
  'data-option': number;
  'data-active': '' | undefined;
  'aria-disabled': true | undefined;
  'aria-keyshortcuts': string | undefined;
  onMouseEnter: (event: MouseEvent<HTMLButtonElement>) => void;
  onFocus: (event: FocusEvent<HTMLButtonElement>) => void;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export interface OptionGroup {
  active: number;
  /** Атрибут для контейнера группы: внутри него Enter и Пробел — хоткеи, а не клик по кнопке. */
  groupProps: { [HOTKEYS_SCOPE_ATTR]: '' };
  optionProps: (index: number) => OptionProps;
}

export function useOptionGroup({
  count,
  disabled,
  onChoose,
  move,
  resetKey,
  groupRef,
}: OptionGroupConfig): OptionGroup {
  const [state, setState] = useState({ key: resetKey, active: 0 });
  if (state.key !== resetKey) setState({ key: resetKey, active: 0 });
  const active = state.key === resetKey ? Math.min(state.active, Math.max(0, count - 1)) : 0;

  const setActive = (index: number) => {
    setState({ key: resetKey, active: index });
  };

  const choose = (index: number) => {
    if (disabled || index < 0 || index >= count) return;
    setActive(index);
    onChoose(index);
  };

  /** Выделение на index; если фокус в группе — фокус туда же, иначе только прокрутка к варианту. */
  const highlight = (index: number) => {
    setActive(index);
    const group = groupRef.current;
    const button = group?.querySelector<HTMLElement>(`[data-option="${String(index)}"]`);
    if (!group || !button) return;
    if (group.contains(document.activeElement)) button.focus();
    else if (typeof button.scrollIntoView === 'function')
      button.scrollIntoView({ block: 'nearest' });
  };

  useHotkeys(
    (event) => {
      if (disabled || count === 0) return false;
      const { key } = event;
      if (/^[1-9]$/.test(key)) {
        const index = Number(key) - 1;
        if (index >= count) return false;
        if (!event.repeat) choose(index);
        return true;
      }
      if (isArrow(key)) {
        highlight(move(active, key, count));
        return true;
      }
      if (key === 'Enter' || key === ' ') {
        if (!event.repeat) choose(active);
        return true;
      }
      return false;
    },
    { priority: HOTKEY_PRIORITY.answer },
  );

  const optionProps = (index: number): OptionProps => ({
    tabIndex: index === active ? 0 : -1,
    'data-option': index,
    'data-active': index === active && !disabled ? '' : undefined,
    'aria-disabled': disabled ? true : undefined,
    'aria-keyshortcuts': index < 9 ? String(index + 1) : undefined,
    onMouseEnter: () => {
      if (!disabled) setActive(index);
    },
    onFocus: () => {
      setActive(index);
    },
    onClick: () => {
      choose(index);
    },
  });

  return { active, groupProps: { [HOTKEYS_SCOPE_ATTR]: '' }, optionProps };
}
