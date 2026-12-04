// Анонимный id игровой сессии для лимитов ИИ (заголовок X-Session-Id). Никаких личных данных:
// случайный UUID, живёт в localStorage; «Начать заново» его не меняет.
import { getStorage } from './storage';

export const SESSION_KEY = 'career-game:sid';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** UUID v4. `randomUUID` есть только в защищённом контексте, поэтому запасной путь через getRandomValues. */
export function newSessionId(
  source: Pick<Crypto, 'getRandomValues'> & Partial<Pick<Crypto, 'randomUUID'>> = crypto,
): string {
  if (typeof source.randomUUID === 'function') return source.randomUUID();
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Берёт id из хранилища или создаёт новый и пытается его сохранить. */
export function readOrCreateSessionId(
  storage: Storage | null,
  makeId: () => string = newSessionId,
): string {
  try {
    const stored = storage?.getItem(SESSION_KEY);
    if (stored && UUID_RE.test(stored)) return stored;
  } catch {
    // Хранилище недоступно — id будет жить только во вкладке.
  }
  const id = makeId();
  try {
    storage?.setItem(SESSION_KEY, id);
  } catch {
    // То же: не сохранили, но id в памяти вкладки остаётся.
  }
  return id;
}

let cached: string | undefined;

/** Id сессии; один и тот же на всё время жизни вкладки, а при работающем хранилище — и между визитами. */
export function getSessionId(): string {
  cached ??= readOrCreateSessionId(getStorage());
  return cached;
}
