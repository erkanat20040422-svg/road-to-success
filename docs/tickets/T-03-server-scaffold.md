# T-03 · Сервер: каркас на Go

**Статус:** in progress · **Фаза:** 1 · **MVP** · **Зависит от:** T-01
**Область:** `server/**`, кроме `server/content/**` (копия `shared/`, её делает `make sync-data`). Корневой `Makefile` не менять.

## Цель

Go-сервер, который раздаёт собранный фронт из бинаря и отвечает на `/healthz`. `/api/ask` здесь не делаем (это T-16), но место под него предусматриваем.

## Сделать

1. `server/go.mod`: `module careergame`, `go 1.23`. Только стандартная библиотека.
2. **Встраивание фронта:** пакет `server/web` с `//go:embed all:dist`. В git лежит `server/web/dist/.gitkeep` (в `.gitignore` уже есть исключение), поэтому `go build` работает и без сборки фронта.
3. **Маршруты** (`http.ServeMux` с паттернами 1.22+):
   - `GET /healthz` → `200 {"status":"ok"}`;
   - `/api/` — всё неизвестное → `404` JSON `{"error":"not_found"}` (позже сюда встанет `POST /api/ask`);
   - остальные `GET`: файл из `dist`, иначе `index.html` (SPA-фолбэк). Если `index.html` нет — `503` с текстом «Фронт не собран: выполни make build-web или открой http://localhost:5173».
4. **Кеш:** `/assets/*` — `Cache-Control: public, max-age=31536000, immutable`; `index.html` — `no-cache`.
5. **Заголовки:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
6. **Порт** из `PORT`, по умолчанию `8080`. Таймауты `http.Server`: ReadHeader 5 с, Read 10 с, Write 30 с, Idle 60 с. Корректное завершение по SIGINT/SIGTERM.
7. **Логи:** `log/slog` в JSON. Middleware пишет метод, путь, статус, латентность. Тела запросов и ответов не логируются никогда.
8. **Структура под T-16:** конструктор вида `newServer(cfg, staticFS fs.FS) http.Handler`, чтобы в тестах подставлять `fstest.MapFS`. Пустые пакеты `ai/`, `prompts/`, `ratelimit/` не создавать: их добавит T-16.

## Не делать

`/api/ask`, провайдеры ИИ, rate limit, Dockerfile (T-04).

## Критерии приёмки

- [ ] `cd server && gofmt -l . && go vet ./... && go test ./...` — пусто, без ошибок.
- [ ] Тесты: `/healthz` → 200; неизвестный путь → `index.html`; существующий файл из `/assets/` с длинным кешем; неизвестный `/api/x` → 404 JSON; без `index.html` → 503.
- [ ] `make dev-server`, затем `curl localhost:8080/healthz` → `{"status":"ok"}`.
- [ ] `PORT=9000 go run .` слушает 9000.

## Вопросы

—

## Ревью

—
