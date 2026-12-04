export type HealthResult = 'ok' | 'down';

export const HEALTH_URL = '/healthz';
export const HEALTH_TIMEOUT_MS = 5000;

/** GET /healthz: любой ответ 2xx — 'ok'; ошибка сети, не-2xx или отмена — 'down'. */
export async function checkHealth(signal?: AbortSignal): Promise<HealthResult> {
  try {
    const res = await fetch(HEALTH_URL, { signal: signal ?? null, cache: 'no-store' });
    return res.ok ? 'ok' : 'down';
  } catch {
    return 'down';
  }
}
