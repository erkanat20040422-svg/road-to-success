// Каркас игры: GameShell с TopBar, зонами (Zones), окном советника и паузой.
// Экран (StageRouter, LevelRunner, демо) передаётся детьми и рисует себя через <Zone>.
import { useMemo, useState, type ReactNode } from 'react';
import { ui } from '@/data/ui';
import { useProgress } from '@/state';
import { useHotkeys } from '@/engine/useHotkeys';
import { GameShell } from '@/ui/GameShell';
import { PauseMenu } from '@/ui/PauseMenu';
import { TopBar } from '@/ui/TopBar';
import { ADVISOR_LABEL, AdvisorContext, AdvisorSide, useAdvisorController } from './advisor';
import { ChromeContext, sameTopBar, type ChromeApi, type TopBarInfo } from './chrome';
import { topClaim, useClaimList, type Claim } from './claims';
import { stageHint } from './hints';
import { ZonesContext, type ZonesApi } from './Zones';
import './GameScreen.css';

/** Esc — пауза, если клавишу никто не съел раньше (диалог 20, ответы 10). */
export const PAUSE_HOTKEY_PRIORITY = -10;

export interface GameScreenProps {
  /** Экран игры: рисует себя через <Zone>, на своём месте ничего. */
  children: ReactNode;
  /** Пауза → «Карта». */
  onMap: () => void;
  /** Пауза → «Да, начать заново»: прогресс уже стёрт (restart), дальше — «Старт». */
  onRestart: () => void;
}

/** Содержимое зоны — значение победившей заявки. */
function slot(claims: readonly Claim<ReactNode>[]): ReactNode {
  return topClaim(claims)?.value;
}

/** Пустая полоса зоны ответа: тот же фон, что у ряда вариантов. */
function AnswerIdle() {
  return <div className="zone-idle zone-idle--answer" />;
}

export function GameScreen({ children, onMap, onRestart }: GameScreenProps) {
  const { progress, dispatch } = useProgress();
  const advisor = useAdvisorController(progress);
  const [paused, setPaused] = useState(false);

  const [scene, sceneApi] = useClaimList<ReactNode>();
  const [dialog, dialogApi] = useClaimList<ReactNode>();
  const [answer, answerApi] = useClaimList<ReactNode>();
  const [side, sideApi] = useClaimList<ReactNode>();
  const [overlay, overlayApi] = useClaimList<ReactNode>();
  const zones = useMemo<ZonesApi>(
    () => ({
      scene: sceneApi,
      dialog: dialogApi,
      answer: answerApi,
      side: sideApi,
      overlay: overlayApi,
    }),
    [sceneApi, dialogApi, answerApi, sideApi, overlayApi],
  );

  const [tops, topApi] = useClaimList<TopBarInfo>(sameTopBar);
  const [hints, hintApi] = useClaimList<string>();
  const [windows, windowApi] = useClaimList<boolean>();
  const chrome = useMemo<ChromeApi>(
    () => ({ top: topApi, hint: hintApi, window: windowApi }),
    [topApi, hintApi, windowApi],
  );

  useHotkeys(
    (event) => {
      if (event.key !== 'Escape' || paused) return false;
      setPaused(true);
      return true;
    },
    { priority: PAUSE_HOTKEY_PRIORITY },
  );

  const top = topClaim(tops)?.value ?? { title: ui.title };
  const hint = topClaim(hints)?.value ?? stageHint(progress.stage);
  const sound = progress.settings.sound;
  const toggleSound = () => {
    dispatch({ type: 'setSound', sound: !sound });
  };

  const pauseMenu = (
    <PauseMenu
      sound={sound}
      onResume={() => {
        setPaused(false);
      }}
      onToggleSound={toggleSound}
      onMap={() => {
        setPaused(false);
        advisor.api.close();
        onMap();
      }}
      onRestart={() => {
        setPaused(false);
        advisor.reset();
        dispatch({ type: 'restart' });
        onRestart();
      }}
    />
  );

  return (
    <ZonesContext.Provider value={zones}>
      <ChromeContext.Provider value={chrome}>
        <AdvisorContext.Provider value={advisor.api}>
          <GameShell
            top={
              <TopBar
                title={top.title}
                level={top.level}
                stars={top.stars}
                soundOn={sound}
                onPause={() => {
                  setPaused(true);
                }}
                onToggleSound={toggleSound}
                onHelp={() => {
                  advisor.help(hint);
                }}
              />
            }
            scene={slot(scene)}
            dialog={slot(dialog)}
            answer={slot(answer) ?? <AnswerIdle />}
            side={slot(side) ?? <AdvisorSide controller={advisor} />}
            sideOpen={advisor.state.open}
            onSideClose={advisor.api.close}
            sideLabel={ADVISOR_LABEL}
            sideModal={windows.length > 0}
            overlay={paused ? pauseMenu : slot(overlay)}
          />
          {children}
        </AdvisorContext.Provider>
      </ChromeContext.Provider>
    </ZonesContext.Provider>
  );
}
