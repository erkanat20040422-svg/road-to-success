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
  /**
   * Советник окном поверх сцены и на широком экране (тест Холланда): колонка не выезжает,
   * зоны остаются 320. useLayout().narrow тогда true — «советник открывается окном».
   */
  sideModal?: boolean;
  /**
   * Окно поверх всего экрана 320×180 (пауза, заставка уровня). Пока передано, остальное недоступно
   * (inert), фокус внутри окна; после закрытия возвращается туда, где был. Свою роль dialog
   * и начальный фокус окно ставит само (в useEffect); если не поставило — фокус на первый элемент.
   */
  overlay?: ReactNode;
}

type SideMode = 'closed' | 'column' | 'modal';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusablesIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
}

function activeElement(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

/** Tab и Shift+Tab по кругу внутри root. */
function trapTab(event: KeyboardEvent<HTMLElement>, root: HTMLElement | null) {
  if (event.key !== 'Tab' || event.defaultPrevented || !root) return;
  const items = focusablesIn(root);
  const first = items[0];
  const last = items.at(-1);
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  const active = document.activeElement;
  const outside = !items.some((el) => el === active);
  if (event.shiftKey && (active === first || outside)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || outside)) {
    event.preventDefault();
    first.focus();
  }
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
  sideModal = false,
  overlay,
}: GameShellProps) {
  const layout = useScreenLayout();
  const { k } = layout;
  // «Узкий» для советника: окно уже 900 px или советник нарочно окном.
  const narrow = layout.narrow || sideModal;
  const hasSide = side !== undefined && side !== null;
  const open = hasSide && sideOpen;
  const mode: SideMode = open ? (narrow ? 'modal' : 'column') : 'closed';

  const topRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const columnRef = useRef<HTMLElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const hasOverlay = overlay !== undefined && overlay !== null && overlay !== false;
  /** Куда вернуть фокус, когда закроется окно советника или overlay. */
  const modalReturn = useRef<HTMLElement | null>(null);
  const overlayReturn = useRef<HTMLElement | null>(null);

  const context = useMemo<LayoutState>(() => ({ k, narrow, sideOpen: open }), [k, narrow, open]);

  useLayoutEffect(() => {
    const html = document.documentElement;
    html.style.setProperty('--u', `${String(k)}px`);
    return () => {
      html.style.removeProperty('--u');
    };
  }, [k]);

  // Что недоступно, считается из режима целиком: окно советника и overlay не спорят за inert.
  // Эффект объявлен раньше эффектов фокуса: к возврату фокуса фон уже доступен.
  useEffect(() => {
    const set = (el: HTMLElement | null, inert: boolean) => {
      if (el) el.inert = inert;
    };
    set(topRef.current, hasOverlay || mode === 'modal');
    set(mainRef.current, hasOverlay || mode === 'modal');
    // Закрытая колонка остаётся в DOM ради анимации, но не получает фокус.
    set(columnRef.current, hasOverlay || mode !== 'column');
    set(modalRef.current, hasOverlay);
  }, [mode, hasOverlay]);

  // Окно советника поверх: фокус внутрь; после закрытия фокус возвращается назад.
  useEffect(() => {
    if (mode === 'modal') {
      modalReturn.current = activeElement();
      const dialogEl = modalRef.current;
      if (dialogEl && !hasOverlay) (focusablesIn(dialogEl)[0] ?? dialogEl).focus();
      return;
    }
    const previous = modalReturn.current;
    modalReturn.current = null;
    if (previous?.isConnected) previous.focus();
    // hasOverlay читается только при открытии окна: overlay сам вернёт фокус, когда закроется.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // overlay: запомнить фокус до того, как окно поставит свой (его useEffect идёт раньше нашего).
  useLayoutEffect(() => {
    if (!hasOverlay) return;
    const active = activeElement();
    overlayReturn.current = active && !overlayRef.current?.contains(active) ? active : null;
  }, [hasOverlay]);

  useEffect(() => {
    if (hasOverlay) {
      const el = overlayRef.current;
      if (el && !el.contains(document.activeElement)) (focusablesIn(el)[0] ?? el).focus();
      return;
    }
    const previous = overlayReturn.current;
    overlayReturn.current = null;
    if (previous?.isConnected) previous.focus();
  }, [hasOverlay]);

  const onModalKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onSideClose?.();
      return;
    }
    trapTab(event, modalRef.current);
  };

  const onOverlayKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    trapTab(event, overlayRef.current);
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
        data-overlay={hasOverlay}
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
          {hasOverlay && (
            <div className="gs-overlay" ref={overlayRef} tabIndex={-1} onKeyDown={onOverlayKeyDown}>
              {overlay}
            </div>
          )}
        </div>
      </div>
    </LayoutContext.Provider>
  );
}
