# T-02 · Фронт: каркас Vite + React + TS

**Статус:** done · **Фаза:** 1 · **MVP** · **Зависит от:** T-01
**Область:** `web/**`, кроме `web/public/fonts/**` (это T-06). Корневой `Makefile` не менять: он уже вызывает нужные npm-скрипты.

## Цель

Пустой, но полностью настроенный фронт, на котором дальше строится игра. Игровых компонентов в этом тикете нет.

## Сделать

1. Vite + React 18 + TypeScript в `web/`. `package-lock.json` в git, `engines.node >= 20`.
2. **TS strict:** `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`. Алиас `@/` → `src/`.
3. **ESLint** (flat config): `typescript-eslint` (strict, type-checked), `eslint-plugin-react-hooks`, `@typescript-eslint/no-explicit-any: error`. **Prettier** с конфигом; ESLint не спорит с Prettier.
4. **Vitest** + jsdom + `@testing-library/react`. Один smoke-тест на `App`.
5. **npm-скрипты** (их вызывает `Makefile`): `dev`, `build`, `preview`, `lint`, `typecheck`, `format`, `test`.
6. **`vite.config.ts`:**
   - dev-сервер на порту 5173, прокси `/api` и `/healthz` → `http://localhost:8080`;
   - `build.outDir: '../server/web/dist'`, `emptyOutDir: true`; скрипт `build` после сборки делает `touch ../server/web/dist/.gitkeep` (этот файл в git, чтобы `go:embed` работал без сборки);
   - `server.fs.allow` включает корень репо: фронт будет импортировать `../shared/*.json`.
7. **Папки** `src/` по `docs/architecture.md`: `app`, `engine`, `ui`, `mechanics`, `stages`, `state`, `ai`, `logic`, `data`, `assets`, `styles` (пустые — с `.gitkeep`).
8. **`App`**: временный экран с заголовком и строкой статуса сервера по `GET /healthz` («сервер: ok» / «сервер недоступен»). Тексты — в `src/data/ui.ts`, не в компоненте.
9. `index.html`: `lang="ru"`, `<title>Карьерный выбор</title>`, viewport.

## Не делать

Игровые компоненты, шрифты, данные теста и профессий, стили игры.

## Контракты с другими тикетами

- T-03 встраивает `server/web/dist` (`//go:embed all:dist`) и раздаёт `index.html` для неизвестных путей.
- T-06 кладёт шрифты в `web/public/fonts/` и даёт `@font-face`.
- T-05 создаёт `shared/*.json`; импорт из фронта — в следующих тикетах.

## Критерии приёмки

- [x] `cd web && npm ci && npm run lint && npm run typecheck && npm run test -- --run && npm run build` проходят без ошибок и предупреждений.
- [x] Сборка попадает в `server/web/dist/`, `server/web/dist/.gitkeep` после сборки на месте.
- [x] `npm run dev` открывает страницу на :5173; при запущенном сервере на :8080 (или любом ответе на `/healthz`) видно «сервер: ok», без него — «сервер недоступен».
- [x] Во всём `src/` нет `any`, тексты интерфейса только в `src/data/`.

## Вопросы

—

## Отчёт исполнителя

**Версии:** React 18.3, Vite 8.4, `@vitejs/plugin-react` 6, TypeScript 6.0, ESLint 10 + typescript-eslint 8 (`strictTypeChecked` + `stylisticTypeChecked`), `eslint-plugin-react-hooks` 7, `eslint-config-prettier`, Prettier 3, Vitest 4.1 + jsdom 29 + Testing Library.

**Отклонения и дополнения:**

- `engines.node: ">=20.19"`, а не `>=20`: Vite 8, ESLint 10 и jsdom 29 требуют Node 20.19+.
- TypeScript 6.0, а не 7.x: typescript-eslint пока поддерживает только `<6.1`.
- `@testing-library/jest-dom` 6.9.1: 6.10 помечена автором как ошибочная, 7+ требует Node 22.
- `build` = `tsc -b && vite build && touch …/.gitkeep`: сборка падает на ошибках типов (пригодится в Docker, T-04).
- Лишний скрипт `format:check` (`prettier --check .`); в `lint` он не входит, чтобы чужие файлы в `web/public/` не валили линт.
- Третье состояние статуса «сервер: проверяем…» на время запроса; таймаут `/healthz` — 5 с. «ok» — любой ответ 2xx; прокси Vite без сервера отдаёт 502, это «сервер недоступен».
- Сетап тестов — `src/test/setup.ts` (jest-dom матчеры + `cleanup`), папки нет в списке архитектуры.
- ESLint не проверяет `public/` (там шрифты и страница проверки T-06).

**Как проверить руками:**

1. `cd web && npm ci && npm run dev`, открыть http://localhost:5173 — «сервер недоступен».
2. Во втором терминале `make dev-server` (после T-03) или любая заглушка, отвечающая 200 на `GET :8080/healthz`; перезагрузить страницу — «сервер: ok».
3. `npm run build` → `server/web/dist/index.html`, `assets/`, `.gitkeep`; `git status` чистый (dist в `.gitignore`).

## Ревью

Принято архитектором. Проверено на общей сборке всех четырёх веток: `make lint`, `make test` (3 теста), `make build` — без ошибок; бинарь отдаёт собранный фронт. Отклонения (Node ≥ 20.19, TypeScript 6.0, jest-dom 6.9.1, `format:check`, состояние «проверяем…») приняты. На будущее (T-07 и далее): импорт `../shared/*.json` потребует `resolveJsonModule` и `include` в `tsconfig.app.json`.
