import { AiPortContext, createHttpAiPort } from '@/ai';
import { ui } from '@/data/ui';
import { ProgressProvider } from '@/state';
import { RotateHint } from '@/ui/RotateHint';
import { Game } from './Game';
import '@/styles/index.css';

/**
 * Игра (T-12): прогресс → порт ИИ → GameScreen со StageRouter.
 * Порт сетевой (T-17): POST /api/ask, любой сбой — заготовка.
 */
const aiPort = createHttpAiPort();

export function App() {
  return (
    <ProgressProvider>
      <AiPortContext.Provider value={aiPort}>
        <h1 className="visually-hidden">{ui.title}</h1>
        <Game />
        <RotateHint {...ui.rotate} />
      </AiPortContext.Provider>
    </ProgressProvider>
  );
}
