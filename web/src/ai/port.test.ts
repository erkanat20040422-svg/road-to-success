import { describe, expect, it } from 'vitest';
import { offlineAiPort } from './port';

describe('offlineAiPort', () => {
  it('text — сразу заготовка', async () => {
    await expect(
      offlineAiPort.text({ type: 'hint', data: {}, fallback: () => 'заготовка' }),
    ).resolves.toEqual({ value: 'заготовка', source: 'fallback' });
  });

  it('json — сразу заготовка, parse не нужен', async () => {
    const answer = await offlineAiPort.json({
      type: 'career_plan',
      data: {},
      parse: () => null,
      fallback: () => ({ ok: true }),
    });
    expect(answer).toEqual({ value: { ok: true }, source: 'fallback' });
  });

  it('отменённый запрос — AbortError', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      offlineAiPort.text({
        type: 'hint',
        data: {},
        fallback: () => '',
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
