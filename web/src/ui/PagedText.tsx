import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { uiControls } from '@/data/uiControls';
import { HOTKEY_PRIORITY, useHotkeys } from '@/engine/useHotkeys';
import { useTypewriter } from '@/engine/useTypewriter';
import { useLayout } from './layoutContext';
import { LINE_H, MarkDown, layoutText, paginate, useZoneWidth, type TextLine } from './text';
import './PagedText.css';

/** Строк на странице, если их не задали и высоту контейнера не измерить (jsdom). */
const FALLBACK_LINES = 3;
/** Поля по бокам, если ширину не задали и контейнер не измерить: как у DialogBox. */
const FALLBACK_PAD_X = 10;

export interface PagedTextProps {
  text: string;
  /** Строк на странице. Без пропса — по высоте контейнера (строка 12 логических px). */
  lines?: number;
  /** Ширина строки, логических px. Без пропса — по ширине контейнера. */
  width?: number;
  /** Печать по буквам (по умолчанию да). false — страница сразу целиком. */
  typing?: boolean;
  /** Весь текст показан: последняя страница допечатана. Один раз на текст. */
  onTyped?: () => void;
  /** «Дальше» на последней странице. Без него на последней странице нет ▼. */
  onAdvance?: () => void;
  /** Пробел и Enter печатают и листают (хоткей с приоритетом dialog). */
  hotkeys?: boolean;
  /** Копия текста для скринридера лежит в aria-live="polite". */
  live?: boolean;
  /** Что прочитать скринридеру вместо `text` (например, с именем говорящего). */
  announce?: string;
  className?: string;
}

interface Box {
  w: number;
  h: number;
}

/** Размер содержимого элемента в CSS px. null — не измерен (нет ResizeObserver или не нужен). */
function useContentBox(ref: RefObject<HTMLElement | null>, active: boolean): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setBox((prev) =>
        prev?.w === rect.width && prev.h === rect.height ? prev : { w: rect.width, h: rect.height },
      );
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [ref, active]);
  return box;
}

/** Страница, на которой лежит символ `anchor`: последняя, что начинается не позже него. */
function pageAt(pages: readonly TextLine[][], anchor: number): number {
  let index = 0;
  pages.forEach((page, i) => {
    const start = page[0]?.start ?? 0;
    if (start <= anchor) index = i;
  });
  return index;
}

/**
 * Текст в окне фиксированной высоты: перенос по ширинам глифов, страницы, печать по буквам, ▼.
 * Клик по тексту (или Пробел и Enter при `hotkeys`) во время печати показывает страницу целиком,
 * после — листает. При смене ширины текст переносится заново, показанное остаётся показанным.
 * Без `lines` или `width` заполняет родителя и меряет себя: родитель задаёт ему размер.
 */
export function PagedText({
  text,
  lines,
  width,
  typing = true,
  onTyped,
  onAdvance,
  hotkeys = false,
  live = false,
  announce,
  className,
}: PagedTextProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { k } = useLayout();
  const zone = useZoneWidth();
  const box = useContentBox(rootRef, width === undefined || lines === undefined);

  const lineWidth =
    width ?? (box && box.w > 0 ? Math.floor(box.w / k + 0.01) : zone - 2 * FALLBACK_PAD_X);
  const perPage =
    lines ??
    (box && box.h > 0 ? Math.max(1, Math.floor(box.h / (LINE_H * k) + 0.01)) : FALLBACK_LINES);

  const pages = useMemo(
    () => paginate(layoutText(text, lineWidth), perPage),
    [text, lineWidth, perPage],
  );

  // Начало текущей страницы — индекс символа: переживает перенос строк при смене ширины.
  const [anchorState, setAnchorState] = useState({ text, anchor: 0 });
  if (anchorState.text !== text) setAnchorState({ text, anchor: 0 });
  const anchor = anchorState.text === text ? anchorState.anchor : 0;

  const pageIndex = pageAt(pages, anchor);
  const page = pages[pageIndex] ?? [];
  const isLast = pageIndex >= pages.length - 1;
  const pageEnd = isLast ? text.length : (page.at(-1)?.end ?? 0);

  const { shown, done, skip } = useTypewriter(text, { enabled: typing, limit: pageEnd });
  const canContinue = !isLast || onAdvance !== undefined;
  const allShown = isLast && done;

  /** Клик, Пробел или Enter. true — что-то сделали. */
  const act = (): boolean => {
    if (!done) {
      skip();
      return true;
    }
    if (!isLast) {
      const next = pages[pageIndex + 1]?.[0]?.start ?? anchor;
      setAnchorState({ text, anchor: next });
      return true;
    }
    if (onAdvance) {
      onAdvance();
      return true;
    }
    return false;
  };

  useHotkeys(
    (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return false;
      // Зажатая клавиша только допечатывает, но не листает и не уходит к вариантам ответа.
      if (event.repeat) {
        if (done) return false;
        skip();
        return true;
      }
      return act();
    },
    { priority: HOTKEY_PRIORITY.dialog, enabled: hotkeys },
  );

  const onTypedRef = useRef(onTyped);
  useLayoutEffect(() => {
    onTypedRef.current = onTyped;
  });
  const typedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!allShown || typedFor.current === text) return;
    typedFor.current = text;
    onTypedRef.current?.();
  }, [allShown, text]);

  const rootClass = className ? `pt ${className}` : 'pt';

  return (
    <div
      ref={rootRef}
      className={rootClass}
      data-typing={done ? undefined : ''}
      data-actionable={!done || canContinue ? '' : undefined}
      onClick={() => {
        act();
      }}
    >
      <div className="pt__page" aria-hidden="true">
        {page.map((line) => {
          const visible = Math.max(0, Math.min(line.text.length, shown - line.start));
          return (
            <span key={line.start} className="pt__line">
              {line.text.slice(0, visible)}
              <span className="pt__rest">{line.text.slice(visible)}</span>
            </span>
          );
        })}
      </div>
      {canContinue && (
        <button
          type="button"
          className="pt__next"
          aria-label={uiControls.dialog.next}
          data-ready={done ? '' : undefined}
        >
          <MarkDown />
        </button>
      )}
      <span className="visually-hidden" aria-live={live ? 'polite' : undefined}>
        {announce ?? text}
      </span>
    </div>
  );
}
