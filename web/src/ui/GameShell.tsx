import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { computeScreenLayout, sameScreenLayout, type ScreenLayout } from './layout';
import { LayoutContext, type LayoutState } from './layoutContext';
import './GameShell.css';

export interface GameShellProps {
  /** Верхняя панель, 320×12. */
  top: ReactNode;
  /** Сцена, 320×96 (224×96 при открытой колонке советника). */
  scene: ReactNode;
  /** Диалоговое окно, 320×44 (224×44). */
  dialog: ReactNode;
  /** Зона ответа, 320×28 (224×28). */
  answer: ReactNode;
  /** Советник: колонка 96×168 справа или окно 192×120 поверх сцены на узком экране. */
  side?: ReactNode;
  sideOpen?: boolean;
  /** Закрыть окно советника на узком экране: Esc или щелчок мимо окна. */
  onSideClose?: () => void;
  /** Доступное имя колонки и окна советника. */
  sideLabel?: string;
}

type SideMode = 'closed' | 'column' | 'modal';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusablesIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
}

function readViewport(): ScreenLayout {
  return computeScreenLayout(window.innerWidth, window.innerHeight);
}

/** Пересчёт на resize не чаще кадра; новое состояние — только если что-то изменилось. */
function useScreenLayout(): ScreenLayout {
  const [layout, setLayout] = useState(readViewport);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = readViewport();
        setLayout((prev) => (sameScreenLayout(prev, next) ? prev : next));
      });
    };
    window.addEventListener('resize', update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', update);
    };
  }, []);

  return layout;
}

/**
 * Каркас экрана: логический прямоугольник 320×180 с целым масштабом k, letterbox цвета --c-ink
 * и зоны-слоты. Ставит --u = k px на свой корень и на <html> (для порталов).
 * Сам внутри зон ничего не рисует.
 */
export function GameShell({
  top,
  scene,
  dialog,
  answer,
  side,
  sideOpen = false,
  onSideClose,
  sideLabel,
}: GameShellProps) {
  const layout = useScreenLayout();
  const { k, narrow } = layout;
  const hasSide = side !== undefined && side !== null;
  const open = hasSide && sideOpen;
  const mode: SideMode = open ? (narrow ? 'modal' : 'column') : 'closed';

  const topRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const columnRef = useRef<HTMLElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  const context = useMemo<LayoutState>(() => ({ k, narrow, sideOpen: open }), [k, narrow, open]);

  useLayoutEffect(() => {
    const html = document.documentElement;
    html.style.setProperty('--u', `${String(k)}px`);
    return () => {
      html.style.removeProperty('--u');
    };
  }, [k]);

  // Закрытая колонка остаётся в DOM ради анимации, но не получает фокус.
  useEffect(() => {
    if (columnRef.current) columnRef.current.inert = mode !== 'column';
  }, [mode]);

  // Окно поверх: фон недоступен, фокус внутрь; после закрытия фокус возвращается назад.
  useEffect(() => {
    if (mode !== 'modal') return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const background = [topRef.current, mainRef.current];
    for (const el of background) if (el) el.inert = true;

    const dialogEl = modalRef.current;
    if (dialogEl) (focusablesIn(dialogEl)[0] ?? dialogEl).focus();

    return () => {
      for (const el of background) if (el) el.inert = false;
      if (previous?.isConnected) previous.focus();
    };
  }, [mode]);

  const onModalKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onSideClose?.();
      return;
    }
    if (event.key !== 'Tab' || !modalRef.current) return;
    const items = focusablesIn(modalRef.current);
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === modalRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const rootStyle = { '--u': `${String(k)}px` } as CSSProperties;
  const screenStyle: CSSProperties = { left: layout.left, top: layout.top };

  return (
    <LayoutContext.Provider value={context}>
      <div
        className="gs-root"
        style={rootStyle}
        data-side={mode}
        data-narrow={narrow}
        data-fractional={layout.fractional}
      >
        <div className="gs-screen" style={screenStyle}>
          <div className="gs-top" ref={topRef}>
            {top}
          </div>
          <div className="gs-body">
            <main className="gs-main" ref={mainRef}>
              <div className="gs-zone gs-scene">{scene}</div>
              <div className="gs-zone gs-dialog">{dialog}</div>
              <div className="gs-zone gs-answer">{answer}</div>
            </main>
            {hasSide && !narrow && (
              <aside
                className="gs-side"
                ref={columnRef}
                aria-label={sideLabel}
                aria-hidden={mode !== 'column'}
              >
                {side}
              </aside>
            )}
          </div>
          {mode === 'modal' && (
            <>
              <div className="gs-backdrop" aria-hidden="true" onClick={onSideClose} />
              <div
                className="gs-modal"
                role="dialog"
                aria-modal="true"
                aria-label={sideLabel}
                tabIndex={-1}
                ref={modalRef}
                onKeyDown={onModalKeyDown}
              >
                {side}
              </div>
            </>
          )}
        </div>
      </div>
    </LayoutContext.Provider>
  );
}
