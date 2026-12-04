import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { uiControls } from '@/data/uiControls';
import { TextInput, type TextInputProps } from './TextInput';
import { words } from './text';

const PROMPT = 'Расскажи о себе за 60 секунд.';
const TOO_SHORT = 'Напиши хотя бы одно-два предложения.';

function setup(props: Partial<TextInputProps> = {}) {
  const onSubmit = vi.fn();
  const utils = render(
    <TextInput
      prompt={PROMPT}
      placeholder="Меня зовут…"
      minWords={5}
      maxChars={1500}
      tooShort={TOO_SHORT}
      onSubmit={onSubmit}
      {...props}
    />,
  );
  const field = utils.getByRole('textbox', { name: PROMPT });
  const send = utils.getByRole('button', { name: uiControls.input.submit });
  const panel = utils.container.querySelector('.ap');
  if (!(field instanceof HTMLTextAreaElement) || !panel) throw new Error('нет поля');
  return { ...utils, onSubmit, field, send, panel };
}

function type(field: HTMLTextAreaElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

function enter(field: HTMLTextAreaElement, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
    ...init,
  });
  fireEvent(field, event);
  return event;
}

const FIVE = 'Я учусь на третьем курсе';

describe('words', () => {
  it('слово — кусок без пробелов', () => {
    expect(words('')).toBe(0);
    expect(words('   ')).toBe(0);
    expect(words(' один  два\nтри ')).toBe(3);
    expect(words(FIVE)).toBe(5);
  });
});

describe('TextInput', () => {
  it('свёрнут до фокуса, в фокусе раскрывается, после — снова свёрнут', () => {
    const { field, panel, container } = setup();
    expect(panel).toHaveClass('ap--collapsed');
    fireEvent.focus(field);
    expect(panel).not.toHaveClass('ap--collapsed');
    expect(container.querySelector('.ap__prompt')).toHaveTextContent(PROMPT);
    fireEvent.blur(field, { relatedTarget: null });
    expect(panel).toHaveClass('ap--collapsed');
  });

  it('фокус переходит на «Отправить» — панель не сворачивается', () => {
    const { field, send, panel } = setup();
    fireEvent.focus(field);
    fireEvent.blur(field, { relatedTarget: send });
    expect(panel).not.toHaveClass('ap--collapsed');
  });

  it('счётчик «n / max»', () => {
    const { field, container } = setup();
    expect(container.querySelector('.ti__count')).toHaveTextContent('0 / 1500');
    type(field, 'Привет');
    expect(container.querySelector('.ti__count')).toHaveTextContent('6 / 1500');
  });

  it('maxChars — жёсткий предел: лишнее обрезается', () => {
    const { field, container } = setup({ maxChars: 10 });
    expect(field).toHaveAttribute('maxlength', '10');
    type(field, 'абвгдежзийклмн');
    expect(field.value).toBe('абвгдежзий');
    expect(container.querySelector('.ti__count')).toHaveTextContent('10 / 10');
  });

  it('меньше minWords — сообщение tooShort, onSubmit не вызывается', () => {
    const { field, send, onSubmit, getByRole } = setup();
    type(field, 'Два слова');
    fireEvent.click(send);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(getByRole('alert')).toHaveTextContent(TOO_SHORT);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    type(field, 'Два слова и ещё');
    expect(field).not.toHaveAttribute('aria-invalid');
  });

  it('Enter отправляет текст без пробелов по краям', () => {
    const { field, onSubmit } = setup();
    type(field, `  ${FIVE}  `);
    expect(enter(field).defaultPrevented).toBe(true);
    expect(onSubmit).toHaveBeenCalledWith(FIVE);
  });

  it('Shift+Enter — перенос строки, не отправка', () => {
    const { field, onSubmit } = setup();
    type(field, FIVE);
    expect(enter(field, { shiftKey: true }).defaultPrevented).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('busy: поле только для чтения, кнопка недоступна, панель раскрыта', () => {
    const { field, send, onSubmit, panel, rerender } = setup();
    type(field, FIVE);
    rerender(
      <TextInput
        prompt={PROMPT}
        placeholder=""
        minWords={5}
        maxChars={1500}
        tooShort={TOO_SHORT}
        onSubmit={onSubmit}
        busy
      />,
    );
    expect(field).toHaveAttribute('readonly');
    expect(field).toHaveAttribute('aria-disabled', 'true');
    expect(send).toHaveAttribute('aria-disabled', 'true');
    expect(panel).not.toHaveClass('ap--collapsed');
    fireEvent.click(send);
    enter(field);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('поле подписано вопросом и описано счётчиком и подсказкой по клавишам', () => {
    const { field, container } = setup();
    const describedBy = field.getAttribute('aria-describedby') ?? '';
    const status = container.querySelector(`[id="${describedBy}"]`);
    expect(status).toHaveTextContent(uiControls.input.counterLabel(0, 1500));
    expect(status).toHaveTextContent(uiControls.input.keysHint);
  });
});
