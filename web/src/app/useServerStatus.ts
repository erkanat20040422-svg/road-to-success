import { useEffect, useState } from 'react';
import { checkHealth, HEALTH_TIMEOUT_MS, type HealthResult } from './health';

export type ServerStatus = 'checking' | HealthResult;

/** Один раз при монтировании спрашивает /healthz; по таймауту считает сервер недоступным. */
export function useServerStatus(): ServerStatus {
  const [status, setStatus] = useState<ServerStatus>('checking');

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, HEALTH_TIMEOUT_MS);

    void checkHealth(controller.signal).then((result) => {
      clearTimeout(timer);
      if (active) setStatus(result);
    });

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  return status;
}
