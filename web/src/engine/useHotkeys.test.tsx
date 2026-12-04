import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HOTKEYS_SCOPE_ATTR,
  hotkeyHandlerCount,
  shouldIgnoreHotkey,
  useHotkeys,
  type HotkeyHandler,
} from './useHotkeys';

function Listener({
  handler,
  priority,
  enabled,
}: {
  handler: HotkeyHandler;
  priority?: number;
  enabled?: boolean;
}) {
  useHotkeys(handler, { priority, enabled });
  return null;
}

/** keydown на элементе; возвращает событие, чтобы проверить defaultPrevented. */
function press(target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  fireEvent(target, event);
  return event;
}

function attach<T extends HTMLElement>(el: T): T {
  document.body.append(el);
  return el;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('useHotkeys', () => {
  it('один слушатель на window; съеденное событие — preventDefault', () => {
    const handler = vi.fn(() => true);
    const add = vi.spyOn(window, 'addEventListener');
    const { unmount } = render(
      <>
        <Listener handler={handler} />
        <Listener handler={() => false} />
      </>,
    );
    expect(add.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(1);
    expect(hotkeyHandlerCount()).toBe(2);

    const event = press(document.body, '1');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);

    unmount();
    expect(hotkeyHandlerCount()).toBe(0);
    add.mockRestore();
  });

  it('не съеденное событие не трогает', () => {
    render(<Listener handler={() => false} />);
    expect(press(document.body, 'x').defaultPrevented).toBe(false);
  });

  it('пропускает события из полей ввода', () => {
    const handler = vi.fn(() => true);
    render(<Listener handler={handler} />);
    press(attach(document.createElement('input')), '1');
    press(attach(document.createElement('textarea')), 'Enter');
    press(attach(document.createElement('select')), 'ArrowDown');
    const editable = attach(document.createElement('div'));
    editable.setAttribute('contenteditable', 'true');
    press(editable, ' ');
    expect(handler).not.toHaveBeenCalled();
  });

  it('пропускает Ctrl, Alt и Meta', () => {
    const handler = vi.fn(() => true);
    render(<Listener handler={handler} />);
    press(document.body, '1', { ctrlKey: true });
    press(document.body, '1', { altKey: true });
    press(document.body, '1', { metaKey: true });
    expect(handler).not.toHaveBeenCalled();
    press(document.body, '1', { shiftKey: true });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('молчит, пока открыто окно aria-modal', () => {
    const handler = vi.fn(() => true);
    render(<Listener handler={handler} />);
    const modal = attach(document.createElement('div'));
    modal.setAttribute('aria-modal', 'true');
    press(document.body, '1');
    expect(handler).not.toHaveBeenCalled();
    modal.remove();
    press(document.body, '1');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('Enter и Пробел на чужой кнопке нажимают её, а в группе вариантов — хоткеи', () => {
    const handler = vi.fn(() => true);
    render(<Listener handler={handler} />);
    const foreign = attach(document.createElement('button'));
    press(foreign, 'Enter');
    press(foreign, ' ');
    expect(handler).not.toHaveBeenCalled();
    press(foreign, '2');
    expect(handler).toHaveBeenCalledTimes(1);

    const group = attach(document.createElement('div'));
    group.setAttribute(HOTKEYS_SCOPE_ATTR, '');
    const own = group.appendChild(document.createElement('button'));
    press(own, 'Enter');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('приоритет: старший первым; съел — младший не зовётся', () => {
    const calls: string[] = [];
    let dialogEats = true;
    render(
      <>
        <Listener
          priority={10}
          handler={() => {
            calls.push('answer');
            return true;
          }}
        />
        <Listener
          priority={20}
          handler={() => {
            calls.push('dialog');
            return dialogEats;
          }}
        />
      </>,
    );
    press(document.body, 'Enter');
    expect(calls).toEqual(['dialog']);
    dialogEats = false;
    press(document.body, 'Enter');
    expect(calls).toEqual(['dialog', 'dialog', 'answer']);
  });

  it('enabled: false — обработчик снят', () => {
    const handler = vi.fn(() => true);
    const { rerender } = render(<Listener handler={handler} enabled={false} />);
    press(document.body, '1');
    expect(handler).not.toHaveBeenCalled();
    rerender(<Listener handler={handler} enabled />);
    press(document.body, '1');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('вызывает последнюю версию обработчика без перерегистрации', () => {
    const first = vi.fn(() => true);
    const second = vi.fn(() => true);
    const { rerender } = render(<Listener handler={first} />);
    rerender(<Listener handler={second} />);
    press(document.body, '1');
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('shouldIgnoreHotkey: уже обработанное событие', () => {
    const event = new KeyboardEvent('keydown', { key: '1', cancelable: true });
    event.preventDefault();
    expect(shouldIgnoreHotkey(event)).toBe(true);
  });
});
