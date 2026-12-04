import { useSyncExternalStore, type CSSProperties } from 'react';
import { asset, type AssetId } from '@/assets/registry';
import './Scene.css';

/** Инлайн-стиль с CSS-переменными (--w, --x …). */
export type CssVars = CSSProperties & Partial<Record<`--${string}`, string | number>>;

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

/** null, если matchMedia нет (jsdom, старые окружения) — тогда считаем, что анимации можно. */
function reducedMotionList(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(reducedMotionQuery) : null;
}

function subscribeReducedMotion(onChange: () => void): () => void {
  const list = reducedMotionList();
  list?.addEventListener('change', onChange);
  return () => {
    list?.removeEventListener('change', onChange);
  };
}

function getReducedMotion(): boolean {
  return reducedMotionList()?.matches ?? false;
}

/** true, если игрок попросил систему убрать анимации. Следит за изменением настройки. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
}

export interface SceneSpriteProps {
  id: AssetId;
  /** Лёгкая idle-анимация: листание кадров, у однокадровых — покачивание на 1 px. */
  idle?: boolean;
  className?: string;
  style?: CssVars;
}

/**
 * Один ассет в логическом размере (w×h × --u). Многокадровый лист обрезается до кадра;
 * с idle кадры листаются. Картинка декоративная: alt="".
 */
export function SceneSprite({ id, idle = false, className, style }: SceneSpriteProps) {
  const def = asset(id);
  const frames = def.frames ?? 1;
  const reducedMotion = usePrefersReducedMotion();
  const motion = idle && !reducedMotion ? (frames > 1 ? 'frames' : 'bob') : undefined;
  const vars: CssVars = { '--w': def.w, '--h': def.h, '--frames': frames, ...style };

  return (
    <span
      className={className ? `sprite ${className}` : 'sprite'}
      style={vars}
      data-asset={id}
      data-idle={motion}
    >
      <img className="sprite__sheet" src={def.src} alt="" draggable={false} />
    </span>
  );
}
