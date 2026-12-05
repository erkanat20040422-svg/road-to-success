# T-12 · Движок: `StageRouter`, `LevelRunner`, `StepView`, `tpl()`, звёзды, сборка игры в `App`

**Статус:** done · **Фаза:** 2 · **MVP** · **Зависит от:** T-08, T-09, T-10, T-11 (все done)
**Область:** `web/src/engine/**` (кроме `useHotkeys*` и `useTypewriter*` — их только импортировать), `web/src/logic/tpl.ts`, `web/src/logic/stars.ts` (+ тесты), `web/src/stages/**` (только заглушки и реестр этапов), `web/src/app/**` (заменить демо T-07 на игру), `web/src/data/levels/**` (только типы и пустой реестр уровней), `web/src/data/uiGame.ts` (новый), `web/dev/level.*` (новые). Точечно: `web/src/ui/GameShell*` — проп «советник окном» (п. 9), `web/src/styles/base.css` — класс центра по целому px (п. 10), `web/src/app/noInlineText.test.ts` — на весь `src` (п. 10).
**Не трогать:** `web/src/ai/**` (там контракт `port.ts` и параллельная работа T-17), `web/src/audio/**` (T-27), `web/src/data/clusters/**` (T-23), `web/src/state/**` (только импорт), компоненты T-08 и T-09 (кроме п. 10), `server/**`, `shared/**`, `web/package.json`.

## Цель

Собрать из готовых компонентов работающую игру: маршрут по этапам, запуск уровня по данным, шаги разных видов, звёзды и итог, советник, пауза, карта. После этого тикета этапы и уровни (T-13…T-25) — это только данные и свои механики, движок их не трогает.

Прочитай: `CLAUDE.md`; `docs/spec.md` целиком; `docs/architecture.md` — «Принятые решения», «Структура игры», «Схема данных», «Звёзды по уровням», «Компоненты»; отчёты исполнителей и «Ревью» в `docs/tickets/T-07…T-11` (API `GameShell`, `TopBar`, `Scene`, `DialogBox`, `PagedText`, `AnswerPanel`, `Choices`, `QuizGrid`, `TextInput`, `useHotkeys`, `AdvisorPanel`, `AskField`, `RouteMap`, `routeStations`, `PauseMenu`, `LevelResult`, `LevelIntro`, редьюсер и селекторы); контракт ИИ `web/src/ai/port.ts`.

## Сделать

1. **Типы уровня** (`engine/types.ts`) по «Схеме данных»: `LevelDef`, `LevelPart`, `SceneDef`, `Step`, `ChoiceOption`, `AdvisorLine`, `StarRule`.
   - Название и номер уровня берутся из `data/stages.ts`, в `LevelDef` их не дублировать.
   - Уточнения к схеме:
     - **Шаг `ai`:** вместо `fallback: FallbackId` — функция `request(ctx)`. Она возвращает `{ type, data, fallback }` для `AiPort.text` и говорящего, кто показывает ответ: советник в окне или собеседник в диалоге (`hr_reaction` говорит HR).
     - **Шаг `input`:** с необязательным `ai` того же вида: ответ игрока уходит в запрос.
     - **Шаг `mechanic`:** хранит сам компонент механики (`component`) и его настройки, без общего реестра механик. Уровни T-18…T-22 пишутся параллельно и не должны править один файл.
   - Отклонения от схемы опиши в отчёте, `docs/architecture.md` поправит архитектор.
2. **`Zones`** — способ для любого экрана, шага или механики заполнить зоны `GameShell` (`scene`, `dialog`, `answer`, `side`), например через порталы в контейнеры зон. Механике уровня 2 нужна сцена (граф знакомых), уровню 4 — зона ответа. Покажи в демо и опиши API.
3. **`logic/tpl.ts`** — `tpl(text, vars)`: подстановки `{profession}`, `{professionLower}`, `{company}` (значение придёт из контента кластера T-23, пока — пропс). Неизвестная подстановка — ошибка в dev и в тестах, чтобы опечатки в данных ловились тестом. Тесты.
4. **`logic/stars.ts`** — `starsFor(rule, result)`. Правило `ratio [0.6, 0.85]`: ≥ t2 → 3★, ≥ t1 → 2★, иначе 1★. Правило `hrAverage [3.2, 4.2]`. Пройденный уровень всегда 1–3★ (`docs/architecture.md`, «Звёзды»). Тесты на границы.
5. **`LevelRunner`** — проходит `LevelDef`:
   - **Порядок.** Заставка (`LevelIntro` в `overlay`) → вступление советника (`intro`, советник открывается сам) → части по порядку (смена `SceneDef`, герой — `heroAsset(hero.look)`, решение по вопросу T-10) → шаги → `completeLevel` со звёздами → итог.
   - **Шаги** (`StepView` по `step.kind`):
     - **`line`** — `DialogBox` с говорящим, «дальше» → следующий шаг.
     - **`choice`** — инструкция в `DialogBox`, по `onTyped` включаются `Choices`. Верный вариант = 1 очко. Дальше реплика собеседника (`reply`), а при ошибке советник сам открывается с объяснением (`advisor`, эмоция `hint`). ТЗ: проиграть нельзя, игрок всегда идёт дальше.
     - **`input`** — `TextInput`. Ответ сохраняется в ответы шага, затем идёт запрос к ИИ, если он задан.
     - **`mechanic`** — компонент механики получает настройки, `tpl`, `Zones` и `onDone({ score, max, answers })`.
     - **`ai`** — `useAiPort()`: пока ждём, советник «думает» (или «…» в диалоге у собеседника); ответ показывается так, как сказано в шаге.
   - **Очки.** Сумма очков шагов и механик идёт в `starsFor`. Ответы — в `levels[id].answers` по id шага.
   - **Итог** — по решению T-09: `LevelResult` в сцене, фраза советника `result.advisor[stars]` в `DialogBox`, «Дальше» / «Сыграть ещё раз» через `Choices`. `best` — звёзды до `completeLevel`.
   - **Переигрывание** — заново с первого шага; прогресс хранит лучшую попытку (T-11).
6. **`StageRouter`** — по `progress.stage` показывает экран этапа. Реестр этапов в `stages/registry.ts`: `StageId` → компонент экрана. Уровни — `LevelRunner` с `LevelDef` из реестра уровней `data/levels/index.ts` (пока пустой).
   - Этап без экрана — заглушка «Этап в разработке» с кнопкой «Дальше»: она отмечает этап пройденным только в dev-сборке, в проде заглушки нет. Цель — пройти игру насквозь, пока этапы делаются.
   - `IMPLEMENTED` для `routeStations` считается из реестров, руками не ведётся.
7. **Переходы.** Вход в игру — экран этапа `progress.stage`. После этапа или итога уровня — карта (`RouteMap` в сцене, «Следующая станция: …» в диалоге, «В путь» в ответах; по T-09). Выбор уровня на карте → заставка → уровень. «Старт» (T-13) карту перед собой не показывает.
8. **`App`.** Вместо демо T-07 — игра:
   - `ProgressProvider` → `AiPortContext` (пока `offlineAiPort`; сетевой порт T-17 подставит архитектор при слиянии) → `GameShell`.
   - **`TopBar`:** название из `data/stages.ts`, на уровне — «Уровень N из 5» и звёзды текущей попытки; кнопки «пауза», «звук» (`setSound`) и «?».
   - **`PauseMenu` в `overlay`.** Esc — хоткей паузы с низким приоритетом. «Карта» → карта. «Начать заново» → `restart`, затем «Старт».
   - **Советник.** `AdvisorPanel` + `PagedText` в `side`. «?» открывает подсказку к текущему шагу: поле `hint` шага, иначе подсказка этапа — `HINTS` из `docs/prompts.md` переносит T-17, пока подпись-заглушка из `data/uiGame.ts`. Поле «Спросить» → `advisor_chat` через порт. История — последние 6 реплик в памяти, не в `localStorage`.
   - Кнопки с ответами советника не перекрывают «Понятно»: советник, открытый сам, не крадёт фокус у поля ввода.
   - Dev-страницы T-07…T-10 остаются.
9. **Советник окном на тесте Холланда** (решение по вопросу T-08). У `GameShell` новый необязательный проп, который открывает слот `side` окном поверх сцены и на широком экране. Этап «Познай себя» (T-14) будет его включать. Существующее поведение не менять, тест добавить.
10. **Порядок в общем коде** (решения по вопросам T-07 и T-09):
    - `noInlineText` проверяет весь `web/src` (кроме тестов, `data/**` и сгенерированной таблицы глифов);
    - в `styles/base.css` — класс «текст по центру на целом px» (приём из отчёта T-09, отклонение 4), на него переведены компоненты T-08 и T-09 с текстом по центру.
11. **Демо-уровень** только для разработки: `web/dev/level.html` + данные демо в `web/dev/`, не в `data/levels`. Две части, все виды шагов: `line`, `choice` с ошибкой и объяснением, `input` + `ai` (офлайн-порт отдаёт заготовку), простая механика «выбери 2 из 4» прямо в демо. Пройти его можно мышью и с клавиатуры, в конце — итог и звёзды.
12. **Тексты** движка («Этап в разработке», «В путь», «Следующая станция: …», подписи итога, если их нет в T-09) — в `web/src/data/uiGame.ts`.

## Не делать

Экраны этапов (T-13 старт, T-14 тест, T-15 профессия, T-24 план, T-25 финал), уровни и их механики (T-18…T-22), сетевой клиент ИИ и фолбэки (T-17), звук (T-27), контент кластеров (T-23). Не менять поведение компонентов T-08 и T-09, кроме п. 10. Если для движка нужно поменять компонент — вопрос в тикет.

## Критерии приёмки

- [x] `make lint`, `make test`, `make build` зелёные; без `any`; `noInlineText` по всему `src` зелёный.
- [x] Тесты: `tpl` (все подстановки, неизвестная — ошибка), `starsFor` (границы обоих правил), `LevelRunner` на демо-уровне (верный и неверный выбор, объяснение советника, ввод + ИИ через офлайн-порт и через порт-заглушку с задержкой, механика, очки → звёзды → `completeLevel`, итог, переигрывание), `StageRouter` (этап по `progress.stage`, заглушка этапа), переходы (итог → карта → заставка → уровень), пауза (Esc, рестарт), «?» (подсказка шага).
- [x] Preview во встроенном браузере: `/dev/level.html` — демо-уровень пройден мышью и только клавиатурой на 1280×720 и 800×600; главная страница — игра со всеми этапами-заглушками проходится от начала до финала (dev-сборка), карта показывает пройденное. Опиши в отчёте.
- [x] В отчёте — API для авторов этапов и уровней: как описать `LevelDef`, шаг `ai`, механику с `Zones`, как зарегистрировать этап и уровень.

## Отчёт исполнителя

### Что сделано

Ветка `claude/t-12-level-engine-71ac10`, коммиты по частям.

- **Типы и логика:** `engine/types.ts` (`LevelDef`, `Step`, `MechanicProps`, `mechanicStep()`), `logic/tpl.ts`, `logic/stars.ts` (`starsFor`, `RATIO_RULE`, `HR_RULE`).
- **Каркас:** `engine/GameScreen.tsx` — `GameShell` из заявок зон: `TopBar` (название, «Уровень N из 5», звёзды, пауза, «?»), `PauseMenu` по Esc, советник в `side`. `engine/Zones.tsx`, `engine/chrome.ts` (`useTopBar`, `useAdvisorHint`, `useAdvisorWindow`), `engine/advisor.tsx` («?», «Спросить» → `advisor_chat`).
- **Уровень:** `engine/LevelRunner.tsx` + `StepView.tsx` — заставка → вступление → шаги `line`, `choice`, `input`, `mechanic`, `ai` → звёзды → `completeLevel` → итог → «Дальше» / «Сыграть ещё раз». `engine/levelCheck.ts` — `checkLevel(def)` для тестов данных.
- **Маршрут:** `engine/StageRouter.tsx`, `engine/MapScreen.tsx`, `stages/registry.ts` (`STAGES`), `stages/StageStub.tsx` (заглушка, только dev), `data/levels/index.ts` (`LEVELS`, пустой).
- **App:** `ProgressProvider` → `AiPortContext` (`offlineAiPort`) → `Game`. Демо T-07 убрано.
- **Точечно:** `GameShell.sideModal` (п. 9); `noInlineText` на весь `src`; `TopBar` и `PauseMenu` без звука, если не переданы `soundOn`/`sound` и `onToggleSound`.
- **Демо:** `web/dev/level.html` — две части, все виды шагов, механика «выбери N» (`web/dev/level.pick.tsx`).
- **Тесты:** `tpl`, `stars`, `LevelRunner` (демо-уровень), `StageRouter`, `app/Game` (все заглушки от старта до финала, переходы, пауза, «?», звука нет), `App`.

### API для авторов этапов и уровней

**Уровень** — данные `LevelDef` в `data/levels/levelN.ts`:

```ts
export const level1: LevelDef = {
  id: 'level1', // название и номер — из data/stages.ts
  speakers: { secretary: 'Секретарь' }, // hero, advisor, narrator — общие
  intro: [{ text: 'Первый звонок в {company}.' }],
  parts: [
    {
      id: 'call',
      scene: {
        bg: 'bg-desk-phone',
        actors: [
          { who: 'hero', sprite: 'hero-1', x: 0.3 }, // спрайт героя движок берёт из hero.look
          { who: 'secretary', sprite: 'npc-secretary', x: 0.72 },
        ],
      },
      steps: [
        {
          kind: 'line',
          speaker: 'secretary',
          text: 'Компания «{company}», слушаю.',
        },
        {
          kind: 'choice',
          id: 'greet',
          prompt: 'Как начать?',
          replyBy: 'secretary',
          hint: '…',
          options: [
            { text: 'Здравствуйте! …', correct: true, reply: 'Соединяю.' },
            {
              text: 'Алло?',
              correct: false,
              reply: '…',
              advisor: { text: 'Почему это ошибка' },
            },
          ],
        },
        {
          kind: 'input',
          id: 'pitch',
          prompt: '…',
          minWords: 5,
          ai: ({ progress, answer }) => ({
            type: 'pitch_feedback',
            data: { professionId: progress.professionId, pitch: answer },
            fallback: () => '…',
          }),
        },
        mechanicStep({
          id: 'letter',
          prompt: '…',
          component: Letter,
          config: { slots },
        }),
        {
          kind: 'ai',
          id: 'feedback',
          request: ({ answers }) => ({
            type: 'letter_feedback',
            data: { letter: answers.letter },
            fallback: () => '…',
          }),
        },
      ],
    },
  ],
  stars: RATIO_RULE, // или HR_RULE (уровень 5)
  result: { advisor: { 1: '…', 2: '…', 3: '…' } },
};
```

- Подстановки `{profession}`, `{professionLower}`, `{company}`; неизвестная — ошибка.
- Очки: верный `choice` — 1 из 1, механика — свои `{ score, max }`. Ответы — в `levels[id].answers[stepId]`.
- **Шаг `ai`** (и `input.ai`): `request({ progress, answers, answer?, tpl })` → `{ type, data, fallback, speaker?, mood? }`. Без `speaker` ответ идёт в окно советника, игрок не ждёт. С `speaker` (например, HR) — «...» в диалоге, затем реплика. Сбой ИИ → `fallback()`.
- **Проверка данных** в тесте уровня: `expect(checkLevel(level1)).toEqual([])` (подстановки, говорящие, варианты 2–4 с верным и объяснением к неверным, длина вариантов, глифы шрифта).
- **Регистрация:** `export const LEVELS: LevelRegistry = { level1 };` в `data/levels/index.ts`.

**Механика** — компонент `(props: MechanicProps<Config>)`:

```tsx
function Letter({ config, prompt, tpl, Zone, advisor, onDone }: MechanicProps<LetterConfig>) {
  return (
    <>
      <Zone name="scene"><LetterBoard … /></Zone>
      <Zone name="dialog"><DialogBox text={prompt ?? ''} … /></Zone>
      <Zone name="answer"><Choices … /></Zone>
    </>
  );
  // ошибка: advisor.say({ text: tpl('…') }, { auto: true }); конец: onDone({ score, max, answers })
}
```

- `Zone` (`scene`, `dialog`, `answer`, `side`, `overlay`) перекрывает то, что рисует движок; незанятые зоны остаются от движка.
- Содержимое `Zone` рендерится внутри `GameShell`: его контексты доступны, а контексты, объявленные над `<Zone>`, — нет. Состояние передавайте пропсами.
- Пример — `PickN` в `web/dev/level.pick.tsx`.

**Этап** — компонент `({ stage, onDone }: StageProps)` в `web/src/stages/`: пишет в прогресс, затем `onDone()` → карта. Зоны — `<Zone>` из `@/engine/Zones`. Хуки: `useTopBar({ title })`, `useAdvisor()` (`say`, `think`, `close`), `useAdvisorHint(text)` для «?», `useAdvisorWindow()` — советник окном (п. 9). **Регистрация:** `export const STAGES: StageRegistry = { start: StartScreen };` в `stages/registry.ts`.

### Как проверить

- `make lint`, `make test`, `make build`.
- `make dev` → http://localhost:5173/dev/level.html — демо-уровень; `?ai=slow` — ИИ отвечает через 1,5 с.
- http://localhost:5173/ — игра; в dev все этапы — заглушки, «Дальше» отмечает этап пройденным.

Проверено в preview: демо пройдено мышью и только клавиатурой на 1280×720 и 800×600, в том числе с `?ai=slow`; главная — все заглушки от «Старта» до «Финала» с клавиатуры, карта показывает пройденные станции и звёзды; пауза → «Карта» и «Начать заново» работают. После снятия звука: в `TopBar` только пауза и «?», в паузе три пункта.

### Отклонения

1. **Изменение объёма от заказчика:** звука нет — в игре нет кнопки «звук» и пункта «Звук» (`settings.sound` в прогрессе не тронут). П. 10 (класс «центр по целому px») не делался.
2. **`timerSec` у `input` нет:** таймер питча (T-19) — внутри механики. Нужен в движке — добавлю.
3. **Схема шагов шире архитектуры:** `replyBy`, `hint`, `wait`, `placeholder`, `tooShort`, `speaker`/`mood` у ИИ; механика — через `mechanicStep()` (без реестра механик и без `any`); `order`/`title`/`topic` уровня — в `data/stages.ts`.
4. **Звёзды:** уровень без очков (`max = 0`) — 3★; для `HR_RULE` механика передаёт `hrScores`.
5. **Zones — заявки, а не порталы:** так Esc, Tab и `useLayout` работают внутри слотов.
6. **`{company}` пока никто не передаёт** (проп `company` у `StageRouter`): подключит T-23; до этого уровень с `{company}` падает в dev.
7. **Прод:** этап без экрана — карта со станциями «скоро»; заглушки только в dev.
8. **Фокус:** советник с несколькими фразами — фокус на ▼, затем на «Понятно»; поле ввода получает фокус, если он ни у кого.
9. **Тексты `ui.demo` и `ui.server`** в `data/ui.ts` больше не используются (файл не из моей области).

## Правило про браузер

Проверяй страницу только во встроенном браузере (preview, `mcp__Claude_Browser__*`). Не запускай Firefox, Chrome или Safari на компьютере пользователя, в том числе headless.

## Вопросы

—

## Ревью

Принято, слито в `main` 2026-12-05 (`3373025`). После слияния волны 4: `make lint`, `make test` (862 теста фронта + `go test`), `make build` — зелёные.

Решения по отклонениям:

1. Объём (без звука, без класса центра) — принято, в `architecture.md`.
2. Таймер питча — внутри механики T-19, в движок не добавляем.
3. Схема шагов шире наброска — принято; в `architecture.md` отмечено, что источник правды — `engine/types.ts`.
4, 5, 7, 8 — приняты.
6. `{company}` подключил архитектор (`5b059cf`): `StageRouter` берёт `companyName(progress.professionId)`, проп `company` остался для тестов и демо. Тест в `StageRouter.test.tsx`.
9. `ui.demo` и `ui.server` удалены там же.

Там же `App` получил сетевой порт `createHttpAiPort()` (T-17).
