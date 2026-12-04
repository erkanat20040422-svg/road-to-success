import { useId, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { uiControls } from '@/data/uiControls';
import { AnswerPanel } from './AnswerPanel';
import { words } from './text';
import './TextInput.css';

export interface TextInputProps {
  /** Вопрос: плашка раскрытой панели и подпись поля. */
  prompt: string;
  placeholder: string;
  /** Меньше слов — при отправке сообщение `tooShort`, onSubmit не вызывается. */
  minWords: number;
  /** Жёсткий предел символов: лишнее при вставке обрезается. */
  maxChars: number;
  /** Сообщение о слишком коротком ответе (из данных шага). */
  tooShort: string;
  /** Ответ без пробелов по краям. */
  onSubmit: (text: string) => void;
  /** Ждём ИИ: поле только для чтения, кнопка недоступна, панель остаётся раскрытой. */
  busy?: boolean;
}

/**
 * Строка ввода. Свёрнута — одна строка в зоне ответа: поле и «Отправить». В фокусе раскрывается
 * в AnswerPanel: вопрос в плашке, многострочное поле, счётчик, «Отправить» на том же месте.
 * Enter отправляет, Shift+Enter переносит строку. Текст хранится внутри: для нового вопроса
 * передайте новый key.
 */
export function TextInput({
  prompt,
  placeholder,
  minWords,
  maxChars,
  tooShort,
  onSubmit,
  busy = false,
}: TextInputProps) {
  const id = useId();
  const promptId = `${id}-prompt`;
  const statusId = `${id}-status`;
  const errorId = `${id}-error`;
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState(false);
  const expanded = focused || busy;

  const submit = () => {
    if (busy) return;
    if (words(value) < minWords) {
      setError(true);
      return;
    }
    onSubmit(value.trim());
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !event.currentTarget.contains(next)) setFocused(false);
  };

  const describedBy = error ? `${statusId} ${errorId}` : statusId;

  return (
    <AnswerPanel prompt={prompt} promptId={promptId} collapsed={!expanded} className="ti">
      <div
        className="ti__body"
        aria-busy={busy || undefined}
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={onBlur}
      >
        <textarea
          className="ti__field"
          value={value}
          placeholder={placeholder}
          maxLength={maxChars}
          rows={1}
          readOnly={busy}
          aria-disabled={busy || undefined}
          aria-labelledby={promptId}
          aria-describedby={describedBy}
          aria-invalid={error || undefined}
          spellCheck
          onChange={(event) => {
            setValue(event.target.value.slice(0, maxChars));
            setError(false);
          }}
          onKeyDown={onKeyDown}
        />
        {error && (
          <p className="ti__error" id={errorId} role="alert">
            {tooShort}
          </p>
        )}
        <span className="ti__count" aria-hidden="true">
          {uiControls.input.counter(value.length, maxChars)}
        </span>
        <span className="visually-hidden" id={statusId}>
          {`${uiControls.input.counterLabel(value.length, maxChars)}. ${uiControls.input.keysHint}`}
        </span>
        <button
          type="button"
          className="pixel-btn ti__send"
          aria-disabled={busy || undefined}
          onClick={submit}
        >
          {uiControls.input.submit}
        </button>
      </div>
    </AnswerPanel>
  );
}
