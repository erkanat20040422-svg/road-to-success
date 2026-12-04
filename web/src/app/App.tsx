import { useState } from 'react';
import { ui } from '@/data/ui';
import { GameShell } from '@/ui/GameShell';
import { TopBar } from '@/ui/TopBar';
import { DemoAnswer, DemoDialog, DemoScene, DemoSide } from './DemoZones';
import { useServerStatus } from './useServerStatus';
import '@/styles/index.css';
import './App.css';

/** Демо каркаса (T-07): GameShell со всеми зонами-заглушками. Заменится роутером этапов (T-12). */
export function App() {
  const status = useServerStatus();
  const [sideOpen, setSideOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [paused, setPaused] = useState(false);

  const closeSide = () => {
    setSideOpen(false);
  };

  return (
    <>
      <h1 className="visually-hidden">{ui.title}</h1>
      <GameShell
        top={
          <TopBar
            level={{ current: 3, total: 5 }}
            title={ui.demo.levelTitle}
            stars={2}
            soundOn={soundOn}
            onPause={() => {
              setPaused((p) => !p);
            }}
            onToggleSound={() => {
              setSoundOn((on) => !on);
            }}
          />
        }
        scene={<DemoScene serverStatus={ui.server[status]} paused={paused} />}
        dialog={<DemoDialog />}
        answer={
          <DemoAnswer
            sideOpen={sideOpen}
            onToggleSide={() => {
              setSideOpen((open) => !open);
            }}
          />
        }
        side={<DemoSide onClose={closeSide} />}
        sideOpen={sideOpen}
        onSideClose={closeSide}
        sideLabel={ui.demo.zones.side}
      />
    </>
  );
}
