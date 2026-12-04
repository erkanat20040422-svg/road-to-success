# T-02 · Фронт: каркас Vite + React + TS

**Статус:** in progress · **Фаза:** 1 · **MVP** · **Зависит от:** T-01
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

- [ ] `cd web && npm ci && npm run lint && npm run typecheck && npm run test -- --run && npm run build` проходят без ошибок и предупреждений.
- [ ] Сборка попадает в `server/web/dist/`, `server/web/dist/.gitkeep` после сборки на месте.
- [ ] `npm run dev` открывает страницу на :5173; при запущенном сервере на :8080 (или любом ответе на `/healthz`) видно «сервер: ok», без него — «сервер недоступен».
- [ ] Во всём `src/` нет `any`, тексты интерфейса только в `src/data/`.

## Вопросы

—

## Ревью

—
