import { useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { ProgressContext } from './context';
import { progressReducer } from './reducer';
import { createProgressSaver, getStorage, loadProgress } from './storage';

interface ProgressProviderProps {
  children: ReactNode;
  /** Хранилище; по умолчанию localStorage, `null` — не сохранять. Для тестов. */
  storage?: Storage | null;
}

/** Держит прогресс в `useReducer`, читает его при старте и сохраняет с задержкой. */
export function ProgressProvider({ children, storage }: ProgressProviderProps) {
  const [store] = useState(() => (storage === undefined ? getStorage() : storage));
  const [saver] = useState(() => createProgressSaver(store));
  const [progress, dispatch] = useReducer(progressReducer, store, loadProgress);

  useEffect(() => {
    saver.save(progress);
  }, [saver, progress]);

  // Отложенная запись не должна потеряться при закрытии вкладки или размонтировании.
  useEffect(() => {
    const onHide = () => {
      saver.flush();
    };
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      saver.flush();
    };
  }, [saver]);

  const value = useMemo(() => ({ progress, dispatch }), [progress]);
  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}
