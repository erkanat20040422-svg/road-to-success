import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { uiScreens } from '@/data/uiScreens';
import { ASK_MAX_CHARS, AskField, type AskFieldProps } from './AskField';

function renderField(props: Partial<AskFieldProps> = {}) {
  const onAsk = vi.fn();
  const utils = render(<AskField onAsk={onAsk} {...props} />);
  const input = screen.getByRole('textbox', { name: uiScreens.ask.label });
  const send = screen.getByRole('button', { name: uiScreens.ask.send });
  return { ...utils, onAsk, input: input as HTMLInputElement, send };
}

describe('AskField', () => {
  it('Enter отправляет текст без пробелов по краям и очищает поле', () => {
    const { input, onAsk } = renderField();
    fireEvent.change(input, { target: { value: '  Что такое STAR?  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onAsk).toHaveBeenCalledExactlyOnceWith('Что такое STAR?');
    expect(input.value).toBe('');
  });

  it('кнопка отправляет так же', () => {
    const { input, send, onAsk } = renderField();
    fireEvent.change(input, { target: { value: 'вопрос' } });
    fireEvent.click(send);
    expect(onAsk).toHaveBeenCalledExactlyOnceWith('вопрос');
  });

  it('пустое и из одних пробелов не отправляется, кнопка недоступна', () => {
    const { input, send, onAsk } = renderField();
    expect(send).toBeDisabled();
    fireEvent.keyDown(input, { key: 'Enter' });

    fireEvent.change(input, { target: { value: '   \t ' } });
    expect(send).toBeDisabled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAsk).not.toHaveBeenCalled();
  });

  it('не больше 500 символов: maxLength и обрезка вставки', () => {
    const { input, onAsk } = renderField();
    expect(input.maxLength).toBe(ASK_MAX_CHARS);
    expect(ASK_MAX_CHARS).toBe(500);

    fireEvent.change(input, { target: { value: 'я'.repeat(600) } });
    expect(input.value).toHaveLength(500);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAsk).toHaveBeenCalledExactlyOnceWith('я'.repeat(500));
  });

  it('busy: поле и кнопка недоступны, Enter ничего не шлёт, фокус остаётся в поле', () => {
    const { input, send, onAsk, rerender } = renderField();
    fireEvent.change(input, { target: { value: 'первый' } });
    input.focus();

    rerender(<AskField onAsk={onAsk} busy />);
    expect(input).toHaveAttribute('aria-disabled', 'true');
    expect(input).toHaveAttribute('readonly');
    expect(send).toBeDisabled();
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: 'второй' } });
    expect(input.value).toBe('первый');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAsk).not.toHaveBeenCalled();

    rerender(<AskField onAsk={onAsk} />);
    expect(send).toBeEnabled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAsk).toHaveBeenCalledExactlyOnceWith('первый');
  });

  it('disabled: поле недоступно', () => {
    const { input, send } = renderField({ disabled: true });
    expect(input).toBeDisabled();
    expect(send).toBeDisabled();
  });

  it('Enter во время набора иероглифов (IME) не отправляет', () => {
    const { input, onAsk } = renderField();
    fireEvent.change(input, { target: { value: 'текст' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(onAsk).not.toHaveBeenCalled();
  });
});
