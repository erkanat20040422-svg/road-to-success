import { StrictMode, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/palette.css';
import { asset, assetIds, heroLooks, type AssetId } from '@/assets/registry';
import { Scene, type SceneActor } from '@/ui/Scene';
import { SceneSprite, type CssVars } from '@/ui/SceneSprite';
import './scene.css';

// Dev-страница T-10, не игровой экран: подписи здесь, а не в src/data.
const text = {
  title: 'T-10 · ассеты и сцена',
  scale: 'Масштаб',
  assets: 'Ассеты',
  sheet: 'лист',
  bgNote: 'фоны здесь ×1, в полный рост — в сценах ниже',
  scenes: 'Сцены 320 и 224 (советник открыт)',
  edges: 'Края: x = 0, 0.5 и 1 — персонажи остаются в кадре',
};

const groups = ['hero-', 'advisor-', 'npc-', 'bg-'].map((prefix) =>
  assetIds.filter((id) => id.startsWith(prefix)),
);
const npcIds = assetIds.filter((id) => id.startsWith('npc-'));
const bgIds = assetIds.filter((id) => id.startsWith('bg-'));
const scales = [2, 3, 4] as const;

function sceneActors(i: number): SceneActor[] {
  return [
    { who: 'hero', sprite: heroLooks[i % heroLooks.length] ?? 'hero-1', x: 0.25 },
    { who: 'npc', sprite: npcIds[i % npcIds.length] ?? 'npc-hr', x: 0.75 },
  ];
}

const edgeActors: SceneActor[] = [
  { who: 'left', sprite: 'hero-3', x: 0 },
  { who: 'advisor', sprite: 'advisor-approve', x: 0.5 },
  { who: 'right', sprite: 'npc-hr', x: 1 },
];

function Frame({ width, children }: { width: 320 | 224; children: ReactNode }) {
  const size: CssVars = { '--fw': width };
  return (
    <div className="dev-frame" style={size} data-width={width}>
      {children}
    </div>
  );
}

function AssetTile({ id }: { id: AssetId }) {
  const def = asset(id);
  const isBg = id.startsWith('bg-');
  const thumb: CssVars | undefined = isBg ? { '--u': '1px' } : undefined;
  const sheet: CssVars = { '--sw': def.w * (def.frames ?? 1), '--h': def.h };
  return (
    <figure className="dev-tile" style={thumb}>
      <div className="dev-tile__art">
        <SceneSprite id={id} idle={!isBg} />
        {def.frames && def.frames > 1 ? (
          <img className="dev-tile__sheet" src={def.src} alt="" style={sheet} title={text.sheet} />
        ) : null}
      </div>
      <figcaption>
        <code>{id}</code> {def.w}×{def.h}
        {def.frames ? ` ×${String(def.frames)}` : ''}
      </figcaption>
    </figure>
  );
}

function Preview() {
  const [k, setK] = useState<(typeof scales)[number]>(3);
  const root: CssVars = { '--u': `${String(k)}px` };

  return (
    <main className="dev" style={root}>
      <header className="dev-head">
        <h1>{text.title}</h1>
        <div role="group" aria-label={text.scale}>
          {text.scale}:{' '}
          {scales.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === k}
              onClick={() => {
                setK(s);
              }}
            >
              ×{s}
            </button>
          ))}
        </div>
      </header>

      <h2>{text.assets}</h2>
      {groups.map((ids) => (
        <div key={ids[0]} className="dev-grid">
          {ids.map((id) => (
            <AssetTile key={id} id={id} />
          ))}
        </div>
      ))}
      <p className="dev-note">{text.bgNote}</p>

      <h2>{text.scenes}</h2>
      {bgIds.map((bg, i) => (
        <section key={bg} className="dev-row">
          <code>{bg}</code>
          <div className="dev-pair">
            <Frame width={320}>
              <Scene bg={bg} actors={sceneActors(i)} />
            </Frame>
            <Frame width={224}>
              <Scene bg={bg} actors={sceneActors(i)} />
            </Frame>
          </div>
        </section>
      ))}

      <h2>{text.edges}</h2>
      <div className="dev-pair">
        <Frame width={320}>
          <Scene bg="bg-job-fair" actors={edgeActors} />
        </Frame>
        <Frame width={224}>
          <Scene bg="bg-job-fair" actors={edgeActors} />
        </Frame>
      </div>
    </main>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('#root element is missing in dev/scene.html');

createRoot(rootElement).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
