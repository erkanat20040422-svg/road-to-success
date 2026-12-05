import { AiPortContext, offlineAiPort } from '@/ai/port';
import { ui } from '@/data/ui';
import { ProgressProvider } from '@/state';
import { Game } from './Game';
import '@/styles/index.css';

/**
 * Игра (T-12): прогресс → порт ИИ → GameScreen со StageRouter.
 * Порт пока офлайн (заготовки); сетевой порт T-17 подставляется здесь.
 */
export function App() {
  return (
    <ProgressProvider>
      <AiPortContext.Provider value={offlineAiPort}>
        <h1 className="visually-hidden">{ui.title}</h1>
        <Game />
      </AiPortContext.Provider>
    </ProgressProvider>
  );
}
