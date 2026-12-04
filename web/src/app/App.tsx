import { ui } from '@/data/ui';
import { useServerStatus } from './useServerStatus';

/** Временный экран каркаса: заголовок и статус сервера. Заменится GameShell (T-07). */
export function App() {
  const status = useServerStatus();

  return (
    <main>
      <h1>{ui.title}</h1>
      <p role="status">{ui.server[status]}</p>
    </main>
  );
}
