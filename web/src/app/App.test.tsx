import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ui } from '@/data/ui';
import { App } from './App';

function stubFetch(impl: () => Promise<Response>) {
  const fetchMock = vi.fn(impl);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('App', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('показывает заголовок и «сервер: ok», когда /healthz отвечает 200', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(new Response('ok', { status: 200 })));

    render(<App />);

    expect(screen.getByRole('heading', { name: ui.title })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(ui.server.checking);
    expect(await screen.findByText(ui.server.ok)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/healthz',
      expect.objectContaining({ cache: 'no-store' }),
    );
  });

  it('показывает «сервер недоступен», когда запрос падает', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    render(<App />);

    expect(await screen.findByText(ui.server.down)).toBeInTheDocument();
  });

  it('показывает «сервер недоступен» на ответ не-2xx (прокси Vite без сервера отдаёт 502)', async () => {
    stubFetch(() => Promise.resolve(new Response(null, { status: 500 })));

    render(<App />);

    expect(await screen.findByText(ui.server.down)).toBeInTheDocument();
  });
});
