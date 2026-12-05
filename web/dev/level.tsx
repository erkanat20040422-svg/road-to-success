// Dev-страница T-12: демо-уровень в настоящем GameScreen. Прогресс — в памяти (игрок уже выбрал
// профессию), ИИ — офлайн-порт (заготовки) или ?ai=slow — порт с задержкой 1,5 с.
// «Дальше» на итоге, «Карта» и «Начать заново» в паузе начинают демо сначала.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AiPortContext, offlineAiPort } from '@/ai/port';
import { ui } from '@/data/ui';
import { GameScreen } from '@/engine/GameScreen';
import { LevelRunner } from '@/engine/LevelRunner';
import { delayedAiPort, readyForLevels, storageWith } from '@/engine/testing';
import { ProgressProvider } from '@/state';
import { DEMO_COMPANY, demoAiAnswer, demoLevel } from './level.data';
import '@/styles/index.css';

const params = new URLSearchParams(location.search);
const port = params.get('ai') === 'slow' ? delayedAiPort(1500, demoAiAnswer) : offlineAiPort;
const profession = params.get('p') ?? 'journ';

const fresh = () => storageWith(readyForLevels(profession));

function Demo() {
  const [run, setRun] = useState(() => ({ n: 1, storage: fresh() }));
  const restart = () => {
    setRun((r) => ({ n: r.n + 1, storage: fresh() }));
  };
  return (
    <ProgressProvider key={run.n} storage={run.storage}>
      <AiPortContext.Provider value={port}>
        <h1 className="visually-hidden">{ui.title}</h1>
        <GameScreen onMap={restart} onRestart={restart}>
          <LevelRunner def={demoLevel} company={DEMO_COMPANY} onDone={restart} />
        </GameScreen>
      </AiPortContext.Provider>
    </ProgressProvider>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root element is missing');
createRoot(root).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
