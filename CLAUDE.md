# Карьерная пиксельная игра

Браузерная пиксельная игра о выборе профессии и трудоустройстве с ИИ-советником. Учебный проект по психологии карьеры, аудитория 18–25 лет, интерфейс на русском.

- **ТЗ (главный источник требований):** `docs/spec.md`
- **Архитектура, схема данных, принятые решения:** `docs/architecture.md`
- **Тикеты и доска:** `docs/tickets/` (начни с `docs/tickets/README.md`)
- **Прототип (логика, тексты, промпты, фолбэки):** `reference/prototype.html` — логику и тексты переносим, вёрстку нет.

## Команды

| Команда | Что делает |
| --- | --- |
| `make dev` | Vite на :5173 + Go-сервер на :8080, `/api` проксируется |
| `make build` | фронт в `server/web/dist`, бинарь в `bin/server` |
| `make test` | Vitest + `go test ./...` |
| `make lint` | ESLint, `tsc --noEmit`, `gofmt -l`, `go vet` |
| `make fmt` | Prettier + `gofmt -w` |
| `make sync-data` | копирует `shared/*.json` в `server/content/` |
| `make docker` | собирает образ |

## Структура

```
web/        React 18 + TS + Vite (src/: app, engine, ui, mechanics, stages, state, ai, logic, data, assets, styles)
server/     Go 1.23, только стандартная библиотека: main.go, ai/, prompts/, ratelimit/, content/ (копия shared), web/dist (сборка фронта)
shared/     канон данных: holland.json, professions.json, skills.json
docs/       spec.md, architecture.md, prompts.md, tickets/
reference/  prototype.html
```

## Соглашения

- **Тексты только в данных.** Реплики, варианты, фидбек, подписи кнопок — в `web/src/data/**` или `shared/*.json`. В компонентах текстов нет.
- **TypeScript strict, без `any`.** ESLint + Prettier. Логика (Холланд, звёзды, фолбэки, редьюсер) — чистые функции с тестами Vitest.
- **Go:** стандартная библиотека, `net/http` с паттернами 1.22+, `gofmt`, `go vet`, тесты `go test`.
- **ИИ:** клиент шлёт `{type, data}`, промпт собирает только сервер из `server/prompts/`. Любой сбой `/api/ask` → фолбэк на клиенте, игра идёт дальше.
- **Приватность:** ответы игрока не сохраняются на сервере и не логируются; в логах только тип запроса, статус, латентность.
- **Секреты** только в env. `.env` не коммитить, пример — `.env.example`.
- **Деплой:** Railway (`railway.toml`, Dockerfile, healthcheck `/healthz`, порт из `$PORT`).
- **Коммиты:** conventional commits, в теле `Refs: T-NN`.

## Работа по тикетам

- Делай только то, что написано в тикете, и только в его «Области». Чужие области не трогай, даже если хочется поправить.
- Неясно или противоречит ТЗ — не выдумывай: запиши вопрос в раздел «Вопросы» тикета и спроси.
- В конце: прогони `make lint` и `make test` (то, что уже существует), отметь выполненные критерии в тикете, поставь статус `review` и опиши в отчёте, как проверить.
