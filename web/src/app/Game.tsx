// Игра: каркас (GameScreen: TopBar, пауза, советник) и экран этапа или карта (StageRouter).
import { useState } from 'react';
import { GameScreen } from '@/engine/GameScreen';
import {
  initialView,
  StageRouter,
  type GameView,
  type StageRouterProps,
} from '@/engine/StageRouter';
import { useProgress } from '@/state';

export type GameProps = Pick<StageRouterProps, 'stages' | 'levels' | 'dev' | 'company'>;

export function Game(props: GameProps) {
  const { progress } = useProgress();
  const [view, setView] = useState<GameView>(() => initialView(progress));
  return (
    <GameScreen
      onMap={() => {
        setView({ kind: 'map' });
      }}
      onRestart={() => {
        setView({ kind: 'stage' });
      }}
    >
      <StageRouter view={view} onView={setView} {...props} />
    </GameScreen>
  );
}
