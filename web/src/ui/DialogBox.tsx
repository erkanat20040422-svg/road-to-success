import { uiControls } from '@/data/uiControls';
import { PagedText } from './PagedText';
import { useZoneWidth } from './text';
import './DialogBox.css';

/** Строк в диалоговом окне: 3 × 12 = 36 из 44 логических px (docs/architecture.md). */
export const DIALOG_LINES = 3;
/** Поля текста слева и справа: рамка 2 + отступ 8. */
export const DIALOG_PAD_X = 10;

/** Ширина строки диалога при ширине зоны: 300 при 320, 204 при 224. */
export function dialogTextWidth(zoneWidth: number): number {
  return zoneWidth - 2 * DIALOG_PAD_X;
}

export interface DialogBoxProps {
  /** Имя говорящего на плашке. Без него плашки нет (инструкция). */
  speaker?: string;
  text: string;
  /** Печать по буквам (по умолчанию да). */
  typing?: boolean;
  /** Весь текст показан — родитель может включить варианты ответа. */
  onTyped?: () => void;
  /** Игрок нажал «дальше» на последней странице. Без него на последней странице нет ▼. */
  onAdvance?: () => void;
}

/**
 * Диалоговое окно в зоне 320×44 (224×44): рамка, плашка с именем, 3 строки с печатью по буквам.
 * Клик, Пробел или Enter: во время печати — страница целиком, потом — следующая страница.
 * Полный текст сразу лежит в aria-live. Между репликами не перемонтировать (без key),
 * иначе скринридер может не озвучить новую реплику.
 */
export function DialogBox({ speaker, text, typing = true, onTyped, onAdvance }: DialogBoxProps) {
  const zone = useZoneWidth();
  return (
    <div className="dlg frame">
      {speaker ? <p className="dlg__name frame--plate">{speaker}</p> : null}
      <PagedText
        className="dlg__text"
        text={text}
        lines={DIALOG_LINES}
        width={dialogTextWidth(zone)}
        typing={typing}
        onTyped={onTyped}
        onAdvance={onAdvance}
        hotkeys
        live
        announce={speaker ? uiControls.dialog.said(speaker, text) : text}
      />
    </div>
  );
}
