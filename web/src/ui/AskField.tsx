import { useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { uiScreens } from '@/data/uiScreens';
import { PixelIcon, type Pattern } from './TopBarIcons';
import './AskField.css';

/** Реплика advisor_chat — не длиннее 500 символов (docs/api.md). */
export const ASK_MAX_CHARS = 500;

const SEND: Pattern = [
  '........',
  '..#.....',
  '..##....',
  '..###...',
  '..####..',
  '..###...',
  '..##....',
  '..#.....',
];

export interface AskFieldProps {
  /** Игрок отправил вопрос: текст без пробелов по краям, непустой. Запрос к ИИ делает T-17. */
  onAsk: (text: string) => void;
  /**
   * Ждём ответ: поле и кнопка недоступны. Поле при этом только для чтения, а не disabled,
   * чтобы фокус не терялся и игрок мог спросить ещё раз, когда ответ придёт.
   */
  busy?: boolean;
  disabled?: boolean;
}

/** Однострочное поле «Спросить» в окне советника: Enter отправляет, после отправки поле пустое. */
export function AskField({ onAsk, busy = false, disabled = false }: AskFieldProps) {
  const [text, setText] = useState('');
  const off = busy || disabled;
  const canSend = !off && text.trim() !== '';

  const send = () => {
    const question = text.trim();
    if (off || question === '') return;
    onAsk(question);
    setText('');
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (off) return;
    setText(event.target.value.slice(0, ASK_MAX_CHARS));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <div className="ask" data-busy={busy}>
      <input
        className="ask__input"
        type="text"
        value={text}
        maxLength={ASK_MAX_CHARS}
        placeholder={uiScreens.ask.placeholder}
        aria-label={uiScreens.ask.label}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        readOnly={busy}
        disabled={disabled}
        onChange={onChange}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        className="icon-btn ask__send"
        aria-label={uiScreens.ask.send}
        title={uiScreens.ask.send}
        disabled={!canSend}
        onClick={send}
      >
        <PixelIcon pattern={SEND} />
      </button>
    </div>
  );
}
