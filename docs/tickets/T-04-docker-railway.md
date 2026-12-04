# T-04 · Dockerfile и `railway.toml`

**Статус:** done · **Исполнитель:** архитектор · **Фаза:** 1 · **MVP** · **Зависит от:** T-02, T-03

Сделано при слиянии волны 1:

- `Dockerfile`, три стадии: `node:22-alpine` собирает фронт в `server/web/dist` → `golang:1.23-alpine` копирует `shared/*.json` в `server/content/` и собирает статический бинарь с встроенным фронтом → `gcr.io/distroless/static-debian12:nonroot`, только бинарь, порт из `$PORT`.
- `.dockerignore`: без `.git`, `.claude` (worktree исполнителей), `node_modules`, `docs`, `reference`, `.env`.
- `railway.toml`: сборка по Dockerfile, healthcheck `/healthz`, перезапуск при сбое. Переменные `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` задаются в Railway → Variables (подробно — T-28).
- `Makefile`: `dev-server`, `build-server`, `test-server` зависят от `sync-data`; `server/content/` добавлен в `.gitignore`.

## Проверка

`docker build -t career-game .` и запуск контейнера: `docker run --rm -p 8080:8080 career-game`, затем `curl localhost:8080/healthz` и страница на `/`.
