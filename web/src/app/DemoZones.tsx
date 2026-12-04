import { ui } from '@/data/ui';
import {
  BODY_H,
  MAIN_W_WITH_SIDE,
  SCREEN_W,
  SIDE_MODAL_H,
  SIDE_MODAL_W,
  SIDE_W,
  ZONE_H,
} from '@/ui/layout';
import { useLayout } from '@/ui/layoutContext';

// Заглушки зон для демо каркаса (T-07). Настоящие компоненты — T-08, T-09, T-10.

/** Ширина левых зон сейчас: 224 при открытой колонке советника, иначе 320. */
function useMainWidth(): number {
  const { narrow, sideOpen } = useLayout();
  return sideOpen && !narrow ? MAIN_W_WITH_SIDE : SCREEN_W;
}

function ZoneTag({ name, h }: { name: string; h: number }) {
  const w = useMainWidth();
  return <span className="demo-tag">{`${name} ${ui.demo.size(w, h)}`}</span>;
}

export function DemoScene({ serverStatus, paused }: { serverStatus: string; paused: boolean }) {
  const { k, narrow } = useLayout();
  const w = useMainWidth();
  return (
    <div className="demo-scene">
      <p className="title">{ui.demo.zones.scene}</p>
      <p className="demo-tag">
        {`${ui.demo.size(w, ZONE_H.scene)}${ui.topBar.separator}${ui.demo.mode(k, narrow)}`}
      </p>
      <p>{ui.demo.glyphs}</p>
      {paused && <p className="demo-scene__paused">{ui.demo.paused}</p>}
      <p className="demo-scene__status" role="status">
        {serverStatus}
      </p>
    </div>
  );
}

export function DemoDialog() {
  return (
    <div className="demo-dialog frame">
      <p className="demo-dialog__name frame--plate">{ui.demo.speaker}</p>
      <span className="demo-dialog__tag">
        <ZoneTag name={ui.demo.zones.dialog} h={ZONE_H.dialog} />
      </span>
      <p className="demo-dialog__text">{ui.demo.dialogText}</p>
    </div>
  );
}

export function DemoAnswer({
  sideOpen,
  onToggleSide,
}: {
  sideOpen: boolean;
  onToggleSide: () => void;
}) {
  return (
    <div className="demo-answer">
      <ZoneTag name={ui.demo.zones.answer} h={ZONE_H.answer} />
      <button
        type="button"
        className="pixel-btn"
        aria-expanded={sideOpen}
        aria-controls="demo-side"
        onClick={onToggleSide}
      >
        {sideOpen ? ui.demo.sideClose : ui.demo.sideOpen}
      </button>
    </div>
  );
}

export function DemoSide({ onClose }: { onClose: () => void }) {
  const { narrow } = useLayout();
  const size = narrow ? ui.demo.size(SIDE_MODAL_W, SIDE_MODAL_H) : ui.demo.size(SIDE_W, BODY_H);
  return (
    <div className="demo-side frame--ai" id="demo-side">
      <div className="demo-side__head">
        <p className="demo-side__name">{ui.demo.zones.side}</p>
        <button
          type="button"
          className="icon-btn demo-side__close"
          aria-label={ui.demo.sideClose}
          title={ui.demo.sideClose}
          onClick={onClose}
        >
          {ui.demo.closeGlyph}
        </button>
      </div>
      <p>{size}</p>
      <p>{ui.demo.sideHint}</p>
    </div>
  );
}
