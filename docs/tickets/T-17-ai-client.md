# T-17 · Клиент ИИ: сетевой `AiPort`, запросы по типам, фолбэки, подсказки этапов, `holland.ts`

**Статус:** done · **Фаза:** 4 · **MVP** · **Зависит от:** T-16 (done), T-11 (done)
**Область:** `web/src/ai/**` (кроме `port.ts`: это контракт архитектора, его не менять, только импортировать), `web/src/logic/fallbacks.ts`, `web/src/logic/holland.ts` (+ тесты), `web/src/data/fallbacks.ts`, `web/src/data/hints.ts` (новые), `web/dev/ai.*` (новые).
**Не трогать:** `web/src/engine/**`, `web/src/app/**`, `web/src/stages/**` (параллельно T-12 — движок), `web/src/audio/**` (T-27), `web/src/data/clusters/**` (T-23), `web/src/state/**` (только импорт), `server/**`, `shared/**`, `web/package.json`.

## Цель

Всё, что нужно игре, чтобы говорить с ИИ и спокойно жить без него. Сетевая реализация `AiPort` из `web/src/ai/port.ts` ходит в `POST /api/ask`, любой сбой превращает в заготовку. Для каждого типа запроса — функция, которая собирает `data` строго по `docs/api.md`. Фолбэки и подсказки этапов перенесены из прототипа. Движок (T-12) пишется параллельно и зовёт ИИ только через `AiPort`, поэтому контракт в `port.ts` менять нельзя. Если он неудобен — вопрос в тикет.

Прочитай: `CLAUDE.md`; `docs/api.md` целиком (контракт сервера); `docs/prompts.md` целиком (фолбэки, `HINTS`, «Подсчёт слов», «Баллы и код Холланда»); `web/src/ai/port.ts`; `docs/architecture.md` — «Принятые решения» (фолбэк `profile_note`, лимиты, `X-Session-Id`), «Ответы на вопросы фазы 0» (п. 2 и 4); `web/src/state/session.ts` (`getSessionId`); `shared/holland.json`, `shared/professions.json`.

## Сделать

1. **Сетевой порт** `createHttpAiPort(options?)` → `AiPort`.
   - **Запрос:** `POST /api/ask`, тело `{ type, data }`, `Content-Type: application/json`, заголовок `X-Session-Id` из `getSessionId()`.
   - **Таймаут 25 с** через `AbortController`, вместе с внешним `signal`. Внешняя отмена — `AbortError`, как в контракте. Свой таймаут — фолбэк.
   - **Любой сбой — фолбэк, промис не отклоняется:** не-200 (400, 413, 415, 429, 502, 503, 504), сеть, не JSON, нет поля `text` или `json`, пустой текст, `parse` вернул `null`.
   - **В консоль** — только тип запроса и код ошибки, без текста игрока и ответа модели (приватность, `CLAUDE.md`).
   - Опции для тестов: свой `fetch`, таймаут, источник `sessionId`.
2. **Запросы по типам** (`ai/requests.ts`): для каждого из 11 типов функция, которая собирает `AiTextRequest` / `AiJsonRequest` по `docs/api.md`.
   - **Поля:** `professionId`, ключи Холланда `R…C`, `stage` у `advisor_chat`, `step` у `hint` из списка `interview | pitch | why | goal`.
   - **Лимиты обрезаются на клиенте до отправки:** текст игрока 1500, блок 300 и не больше 8 блоков, история `advisor_chat` — 6 последних реплик по 500. `info_interview` — ровно 3 вопроса, `letter_feedback` — 5 слотов (`docs/api.md`).
   - **Фолбэк:** у типов, чей фолбэк пишет уровень (`letter_feedback`, `info_interview`, `resume_review`, `pitch_feedback`), функция принимает его параметром. У остальных он по умолчанию из п. 3.
   - **`parse`** для `interview_eval` и `career_plan` проверяет ту же форму, что сервер (`docs/api.md`). `interview_eval` превращается в `InterviewEval` из `state/types.ts` с `src: 'ai'`, фолбэк — `heurEval` с `src: 'rules'`.
3. **Фолбэки** — логика в `logic/fallbacks.ts`, тексты в `data/fallbacks.ts`, символ в символ как в `docs/prompts.md`:
   - `profile_note` — длинный текст прототипа для любого сбоя (решение в `docs/architecture.md`);
   - `why_feedback` — заготовка с подстановками профессии;
   - `hr_reaction` — 3 заготовки по правилу из `docs/prompts.md`;
   - `hint` — заготовка;
   - `interview_eval` — `heurEval`;
   - `career_plan` — `fallbackPlan`;
   - `advisor_chat` — заготовка + подсказка этапа.

   Подсчёт слов — функция `words` из `docs/prompts.md`; если в `web/src/ui/text/` (T-08) уже есть `words()`, импортируй её, а не пиши вторую. Тесты на каждое правило `heurEval` и `hr_reaction`.
4. **`logic/holland.ts`** (переезжает сюда из T-14, нужен фолбэку `profile_note` и запросам): `counts(answers)`, `code(answers)` (две буквы, порядок как в прототипе при равенстве), `matches(answers, professions)` (процент совпадения и сортировка как в прототипе). Тесты на равенства и крайние случаи.
5. **Подсказки этапов** `data/hints.ts`: `HINTS` прототипа, привязанные к `StageId`. Прототип: `intro` → `start`, `quiz` и `profile` → `self`, `prof` → `profession`, `iv` → `level5`, `plan` → `plan`, `result` → `final`. Для `level1`…`level4` допиши по одной подсказке в том же стиле: на «ты», 1–2 предложения, без готовых ответов; тема уровня — в `docs/spec.md`. Это подсказка «?», когда у шага нет своей.
6. **Dev-страница** `web/dev/ai.html`: форма «тип → пример `data` → отправить» через сетевой порт, ответ и `source` (`ai` или `fallback`). При `make dev` без ключа сервер отвечает 503, страница показывает фолбэк. Если заказчик сам положил ключ в `.env`, проверь каждый тип с настоящей моделью и опиши. Иначе отметь «не проверено с реальной моделью». Ключ не печатать.

## Не делать

Подключение порта в `App` (сделает архитектор одной строкой при слиянии с T-12), индикатор «думает» (T-12 и `AdvisorPanel`), экраны этапов и уровней, фолбэки уровней 1–4 (их тексты пишут T-18…T-22), правку сервера и `docs/api.md`. Расхождение клиента с `docs/api.md` — вопрос в тикет.

## Критерии приёмки

- [x] `make lint`, `make test` зелёные; без `any`.
- [x] Тесты сетевого порта с подменённым `fetch`: 200 text и json, каждый код ошибки → фолбэк и `source: 'fallback'`, таймаут 25 с на fake timers, внешняя отмена → `AbortError`, кривой JSON, `parse` → `null`, заголовок `X-Session-Id`, в консоли нет текста игрока.
- [x] Тесты запросов: для каждого из 11 типов `data` совпадает с примером из `docs/api.md`; обрезка лимитов; ровно 3 вопроса у `info_interview`.
- [x] Тесты фолбэков (`heurEval`, `hr_reaction`, `fallbackPlan`, `profile_note`, `why_feedback`) и `holland.ts`; тексты совпадают с `docs/prompts.md`.
- [x] ~~`/dev/ai.html` проверена во встроенном браузере~~ — dev-страницу заказчик убрал из объёма. Вместо неё: тесты с подменённым `fetch` и ручной `curl` к `make dev` без ключа (503 → фолбэк). С реальной моделью **не проверено**: `.env` с ключом нет.

## Отчёт исполнителя

Ветка `claude/t-17-ai-client-63c186`, коммиты по частям. `web/src/ai/port.ts` не менялся.

### Что сделано

- `ai/http.ts` — `createHttpAiPort(options?)`: `POST /api/ask`, `X-Session-Id`, таймаут 25 с, любой сбой → фолбэк, внешняя отмена → `AbortError`; в консоль только `[ai] <type>: fallback (<код>)`.
- `ai/requests.ts` — 11 функций запросов по `docs/api.md` с обрезкой лимитов, `parseInterviewEval`, `parseCareerPlan`. `ai/index.ts` — общий вход.
- `logic/holland.ts` (`counts`, `code`, `matches`), `logic/fallbacks.ts` + тексты `data/fallbacks.ts` (символ в символ по `docs/prompts.md`), `data/hints.ts` (`HINTS` по `StageId`, `SELF_HINTS`; уровни 1–4 — новые).
- 155 тестов в `ai/`, `logic/`, `data/`.

### API для T-12 и авторов уровней

```ts
import { createHttpAiPort, useAiPort, hrReactionRequest, interviewEvalRequest } from '@/ai';

// App: <AiPortContext.Provider value={createHttpAiPort()}> — один порт на приложение.
const port = useAiPort();
const reply = await port.text({ ...hrReactionRequest({ professionId, questionIndex: 0, answer }), signal });
const evaluation = await port.json(interviewEvalRequest({ professionId, interviewAnswers })); // InterviewEval, src 'ai' | 'rules'
```

- Функция запроса возвращает `{ type, data, fallback }` (+ `parse` у JSON-типов) — это и есть `request(ctx)` шага `ai`. Лимиты режет сама.
- Заготовку передаёт уровень (`fallback`, обязательно): `letterFeedbackRequest`, `infoInterviewRequest`, `resumeReviewRequest`, `pitchFeedbackRequest`. У `hintRequest` — необязательно (по умолчанию STAR). У остальных встроена.
- `advisorChatRequest({ stage, history, professionId?, hollandAnswers?, goal?, hint? })`: сам берёт 6 последних реплик; заготовка — «Сейчас ИИ недоступен…» + `hint` или `HINTS[stage]`.
- «?»: подсказка шага, иначе `HINTS[stage]`; экран профиля T-14 — `SELF_HINTS.profile`.
- `code(answers)` → кортеж `['R', 'I']`; `matches(answers, professions)` → `{ profession, percent }[]`, лучшие первыми.

### Как проверить

```bash
make lint && make test
```

- `ai/http.test.ts`: 200 text/json, 12 кодов ошибок, сеть, не-JSON, пустой ответ, `parse` → `null`, таймаут 25 с на fake timers, отмена → `AbortError`, `X-Session-Id`, консоль без текста игрока и модели.
- `ai/requests.test.ts`: примеры из `docs/api.md` сравниваются с выходом функций, остальные типы — по таблицам полей; лимиты; `parse`.
- `logic/*.test.ts`, `data/hints.test.ts`: правила `heurEval`, `hr_reaction`, `fallbackPlan`, `holland`; тексты ищутся в `docs/prompts.md`.
- Вручную, `make dev` без ключа:

```bash
curl -s -w ' %{http_code}\n' -H 'Content-Type: application/json' -d '{"type":"profile_note","data":{"hollandAnswers":["R","I","R","S","E","C"]}}' localhost:5173/api/ask
```

Ответ `{"error":"ai_unavailable"} 503` — клиент берёт заготовку. Проверено 2026-12-05; там же сетевой порт прогнан со всеми 11 функциями запросов: везде `503 ai_unavailable` → `fallback`. Сервер проверяет `data` раньше ключа, значит, `data` всех 11 типов он принимает (иначе был бы 400).

### Отклонения

- `ai/index.ts` и опция `onFallback` у порта (код сбоя для индикатора и отладки).
- Регэкспы и названия критериев — в `data/fallbacks.ts`: в них кириллица, а `noInlineText` T-12 расширит на весь `web/src`.
- Неизвестный `professionId` — исключение (ошибка программы); в `advisor_chat` такую профессию просто не шлём.
- Dev-страница `web/dev/ai.*` была сделана и убрана по решению заказчика (коммит `4563cf2`).

## Правило про браузер

Проверяй страницу только во встроенном браузере (preview, `mcp__Claude_Browser__*`). Не запускай Firefox, Chrome или Safari на компьютере пользователя, в том числе headless.

## Вопросы

1. **Заготовка `hint` для шагов `pitch`, `why`, `goal`.** В `docs/prompts.md` сказано, что её пишут тикеты шагов (T-15, T-19, T-24), а тикет просит фолбэк по умолчанию. Сейчас по умолчанию у всех шагов STAR-текст прототипа («Вспомни похожий случай…»), шаг может передать свою заготовку в `fallback`. Для `goal` текст подходит хуже. Оставить так или сделать `fallback` обязательным для этих трёх шагов?
2. **Новые подсказки уровней 1–4 в `HINTS`** — на утверждение заказчику (`web/src/data/hints.ts`). И подсказка `start` прототипа называет кнопку «Начать игру»: если в T-13 подпись будет другой, подсказку надо поправить.
3. **Для того, кто запускает `make dev` из превью приложения.** В `~/.bashrc` на этом компьютере есть `GOROOT=/path/to/your/go`. Превью подключает stdin процесса к сокету, а bash в таком случае читает `~/.bashrc`, поэтому `go run` падает с «cannot find GOROOT directory». Кроме того, превью задаёт `PORT=5173`, и Go-сервер занимает порт Vite. Рабочий конфиг `.claude/launch.json` (он в `.gitignore`): `"runtimeExecutable": "/bin/sh", "runtimeArgs": ["-c", "PORT=8080 exec make dev < /dev/null"]`. Файл `~/.bashrc` я не трогал: строку с `GOROOT` стоит убрать заказчику.

## Ревью

Принято, слито в `main` 2026-12-05 (`ed48c17`). В игре порт подключён: `App` → `createHttpAiPort()` (`5b059cf`).

Ответы на вопросы:

1. STAR-заготовку по умолчанию оставляем. Шаги `why` (T-15), `pitch` (T-19), `goal` (T-24) передают свою заготовку в `fallback` — записано в их тикетах.
2. Подсказки уровней 1–4 приняты, заказчик посмотрит их при прогоне (T-29). Кнопка старта в T-13 — «Начать игру».
3. Передано заказчику: убрать строку `GOROOT=/path/to/your/go` из `~/.bashrc`. Конфиг превью из вопроса используем.
