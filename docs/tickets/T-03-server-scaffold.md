# T-03 · Сервер: каркас на Go

**Статус:** done · **Фаза:** 1 · **MVP** · **Зависит от:** T-01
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

- [x] `cd server && gofmt -l . && go vet ./... && go test ./...` — пусто, без ошибок.
- [x] Тесты: `/healthz` → 200; неизвестный путь → `index.html`; существующий файл из `/assets/` с длинным кешем; неизвестный `/api/x` → 404 JSON; без `index.html` → 503.
- [x] `make dev-server`, затем `curl localhost:8080/healthz` → `{"status":"ok"}`.
- [x] `PORT=9000 go run .` слушает 9000.

## Вопросы

Решения исполнителя, которых нет в тикете. Если нужно иначе, каждое меняется в одном месте `server/server.go`:

1. **Нет файла под `/assets/` → 404, а не `index.html`.** Иначе после деплоя старый клиент на запрос устаревшего чанка получит HTML с `200`, и при `nosniff` ошибка будет непонятной. Остальные неизвестные пути получают `index.html`, как в тикете.
2. **Не-GET/HEAD вне `/api/` (например `POST /`, `POST /healthz`) → 405 с `Allow: GET, HEAD`.** Статика повешена на паттерн `/`, а не на `GET /`: в `ServeMux` паттерны `GET /` и `/api/` конфликтуют (паника при регистрации), поэтому метод проверяет сам обработчик статики.
3. **Логгер передаётся через `config.Logger`** (если `nil`, берётся `slog.Default()`): так в тестах логи уходят в буфер, а сигнатура остаётся `newServer(cfg, staticFS fs.FS)`. В лог пишутся только `method`, `path`, `status`, `duration_ms`; query-строка, IP, заголовки и тела не пишутся (на это есть тест).

## Ревью

Принято архитектором. Проверено: тесты зелёные, ручной прогон бинаря с фронтом — `/healthz` 200, SPA-фолбэк, `/api/x` 404 JSON, `/assets/<хеш>.js` с `immutable`, `/assets/nope.js` 404, `POST /` 405; в логах только метод, путь, статус, латентность. Три решения из «Вопросов» приняты и внесены в `docs/architecture.md`.
