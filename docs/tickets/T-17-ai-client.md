# T-17 · Клиент ИИ: сетевой `AiPort`, запросы по типам, фолбэки, подсказки этапов, `holland.ts`

**Статус:** review · **Фаза:** 4 · **MVP** · **Зависит от:** T-16 (done), T-11 (done)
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
- [x] `/dev/ai.html` проверена во встроенном браузере с `make dev`: без ключа все типы дают фолбэк. С ключом — **не проверено с реальной моделью**: `.env` с ключом нет ни в рабочей копии, ни в корне репозитория.

## Отчёт исполнителя

Ветка `claude/t-17-ai-client-63c186`, коммиты по частям: `holland.ts` → фолбэки → `HINTS` → запросы → сетевой порт → dev-страница → этот отчёт. `web/src/ai/port.ts` не менялся.

### Что сделано

| Файл | Что внутри |
| --- | --- |
| `web/src/ai/http.ts` | `createHttpAiPort(options?)` → `AiPort`; `ASK_ENDPOINT`, `ASK_TIMEOUT_MS` (25 000), `AiFailure`, `failureCode()` |
| `web/src/ai/requests.ts` | 11 функций запросов, `AI_LIMITS`, `clip()`, `findProfession()`, `parseInterviewEval`, `parseCareerPlan`, `LETTER_SLOTS` |
| `web/src/ai/index.ts` | один вход: `port.ts` + `http.ts` + `requests.ts` |
| `web/src/logic/holland.ts` | `counts`, `code`, `matches`, `HOLLAND_TYPES` |
| `web/src/logic/fallbacks.ts` | `profileNoteFallback`, `whyFeedbackFallback`, `hrReactionFallback`, `hintFallback`, `advisorChatFallback`, `heurEval`, `fallbackPlan` |
| `web/src/data/fallbacks.ts` | тексты фолбэков, регэкспы прототипа, `INTERVIEW_CRITERIA` |
| `web/src/data/hints.ts` | `HINTS: Record<StageId, string>`, `SELF_HINTS` (тест и профиль) |
| `web/dev/ai.{html,tsx,css}` | dev-страница: тип → пример `data` (можно править) → отправить; «Все 11 по очереди»; «Отменить» |

Тестов 155: `ai/http.test.ts`, `ai/requests.test.ts`, `logic/holland.test.ts`, `logic/fallbacks.test.ts`, `data/hints.test.ts`.

### API для T-12 и авторов уровней

```ts
import { createHttpAiPort, useAiPort, whyFeedbackRequest, interviewEvalRequest } from '@/ai';

// App (архитектор при слиянии): <AiPortContext.Provider value={createHttpAiPort()}>
const port = useAiPort();

// Текстовый тип: функция запроса → { type, data, fallback }, сигнал — свой.
const { value, source } = await port.text({
  ...whyFeedbackRequest({ professionId, why, hollandAnswers }),
  signal,
});

// JSON-тип: в запросе уже есть parse и fallback (heurEval / fallbackPlan).
const evaluation = await port.json(interviewEvalRequest({ professionId, interviewAnswers }));
// evaluation.value: InterviewEval, src 'ai' или 'rules'
```

- **Шаг `ai` в `LevelDef`:** `request: (ctx) => hrReactionRequest({ professionId: ctx.professionId, questionIndex: 0, answer })` — функция уже возвращает `{ type, data, fallback }`.
- **Фолбэк пишет уровень** у `letterFeedbackRequest`, `infoInterviewRequest`, `resumeReviewRequest`, `pitchFeedbackRequest`: параметр `fallback: () => string` обязателен. У остальных он встроен.
- **`hintRequest`:** `{ step: 'interview', questionIndex, professionId, draft? }` или `{ step: 'pitch' | 'why' | 'goal', professionId, draft? }`. Заготовка по умолчанию — STAR прототипа; шаг может передать свою в `fallback`.
- **`advisorChatRequest`:** `{ stage, history, professionId?, hollandAnswers?, goal?, hint? }`. В `history` последняя реплика — новый вопрос игрока, функция сама берёт 6 последних. Заготовка: «Сейчас ИИ недоступен…» + `hint` (подсказка шага), если передан, иначе `HINTS[stage]`.
- **Кнопка «?»:** подсказка шага, иначе `HINTS[stage]`. На экране профиля (T-14) шаг даёт `SELF_HINTS.profile`, на тесте — `HINTS.self` (= `SELF_HINTS.quiz`).
- **Обрезка:** функции сами режут текст игрока до 1500, блоки до 300, резюме до 8 блоков, вопросы ур. 2 и ответы собеседования до 3, навыки до 4 без повторов, историю до 6 реплик по 500. Длина — в кодовых точках, после `trim()`. Пустые блоки и реплики не уходят. Необязательный `hollandAnswers` уходит, только если ответов ровно 6.
- **Сбои:** промис не отклоняется, кроме внешней отмены (`AbortError`). Если нужен код сбоя (индикатор, отладка), передайте `onFallback` в `createHttpAiPort`; по умолчанию — `console.warn('[ai] <type>: fallback (<код>)')`.
- **`holland.ts` для T-14 и T-15:** `code(answers)` → `['R', 'I']` (кортеж; строка — `.join('')`), `matches(answers, professions)` → `{ profession, percent }[]`, лучшие первыми.

### Как проверить

```bash
make lint && make test
```

- Порт: `web/src/ai/http.test.ts` — 200 text/json, 12 кодов ошибок из `docs/api.md`, сеть, не-JSON, пустой текст, нет `json`, `parse` → `null` или бросил, таймаут 25 с на fake timers (и во время чтения тела), внешняя отмена до, во время и после ответа, `X-Session-Id`, консоль без текста игрока и модели.
- Запросы: `web/src/ai/requests.test.ts` — примеры `profile_note` и `letter_feedback` берутся прямо из `docs/api.md` и сравниваются; остальные 9 типов — по таблицам полей; обрезка лимитов; `parse` на годных и негодных ответах.
- Фолбэки, `HINTS`: тесты подставляют `{{…}}` в тексты и ищут результат в `docs/prompts.md` — так проверяется «символ в символ». Плюс проверка, что все символы есть в шрифте.
- Вручную: `make dev`, открыть `http://localhost:5173/dev/ai.html`, нажать «Все 11 по очереди». Без ключа у всех 11 типов `source: fallback`, код `503 ai_unavailable`. Сервер проверяет `data` раньше ключа, поэтому 503, а не 400, значит, сервер принял `data` всех 11 типов. Если в поле `data` поставить чужой навык в `career_plan` — `400 invalid_data`, тоже заготовка. В консоли браузера только строки `[ai] <type>: fallback (<код>)`.

Проверено во встроенном браузере 2026-12-05: все 11 типов → `fallback`, `503 ai_unavailable`; одиночный `career_plan` показал `fallbackPlan`; неверная `data` → `400 invalid_data`; в консоли и логе сервера только тип и код.

### Отклонения от тикета

- Добавлен `ai/index.ts` (общий вход) и опция `onFallback` у порта (dev-страница показывает по ней код сбоя).
- Регэкспы `heurEval`, `hr_reaction`, `advisor_chat` и названия критериев лежат в `data/fallbacks.ts`, а не в `logic/`: в них кириллица, а тест `noInlineText` T-12 расширит на весь `web/src`.
- Неизвестный `professionId` в функции запроса — исключение (ошибка программы: `Progress.professionId` уже проверен `isKnownProfession`). Исключение — `advisor_chat`, где профессия необязательна: неизвестную функция просто не шлёт.

## Правило про браузер

Проверяй страницу только во встроенном браузере (preview, `mcp__Claude_Browser__*`). Не запускай Firefox, Chrome или Safari на компьютере пользователя, в том числе headless.

## Вопросы

1. **Заготовка `hint` для шагов `pitch`, `why`, `goal`.** В `docs/prompts.md` сказано, что её пишут тикеты шагов (T-15, T-19, T-24), а тикет просит фолбэк по умолчанию. Сейчас по умолчанию у всех шагов STAR-текст прототипа («Вспомни похожий случай…»), шаг может передать свою заготовку в `fallback`. Для `goal` текст подходит хуже. Оставить так или сделать `fallback` обязательным для этих трёх шагов?
2. **Новые подсказки уровней 1–4 в `HINTS`** — на утверждение заказчику (`web/src/data/hints.ts`). И подсказка `start` прототипа называет кнопку «Начать игру»: если в T-13 подпись будет другой, подсказку надо поправить.
3. **Для того, кто запускает `make dev` из превью приложения.** В `~/.bashrc` на этом компьютере есть `GOROOT=/path/to/your/go`. Превью подключает stdin процесса к сокету, а bash в таком случае читает `~/.bashrc`, поэтому `go run` падает с «cannot find GOROOT directory». Кроме того, превью задаёт `PORT=5173`, и Go-сервер занимает порт Vite. Рабочий конфиг `.claude/launch.json` (он в `.gitignore`): `"runtimeExecutable": "/bin/sh", "runtimeArgs": ["-c", "PORT=8080 exec make dev < /dev/null"]`. Файл `~/.bashrc` я не трогал: строку с `GOROOT` стоит убрать заказчику.

## Ревью

—
