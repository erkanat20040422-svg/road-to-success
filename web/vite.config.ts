import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Go-сервер в dev-режиме (make dev-server).
const backend = 'http://localhost:8080';

const srcDir = fileURLToPath(new URL('./src', import.meta.url));
// Корень репо: фронт импортирует ../shared/*.json.
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': srcDir },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': backend,
      '/healthz': backend,
    },
    fs: {
      allow: [repoRoot],
    },
  },
  build: {
    // Сборку встраивает Go-сервер (go:embed). .gitkeep возвращает скрипт build.
    outDir: '../server/web/dist',
    emptyOutDir: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
