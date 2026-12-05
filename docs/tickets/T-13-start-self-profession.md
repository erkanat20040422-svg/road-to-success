# T-13 · T-14 · T-15 · Начало игры: старт, «Познай себя», выбор профессии

**Статус:** todo · **Фаза:** 3 · **MVP** · **Зависит от:** T-12, T-17 (done)
**Область:** `web/src/stages/start/**`, `web/src/stages/self/**`, `web/src/stages/profession/**` (новые), `web/src/data/screens/start.ts`, `self.ts`, `profession.ts` (новые), строки этих трёх этапов в `web/src/stages/registry.ts`; действие `resetHolland` в `web/src/state/` (`types.ts`, `reducer.ts` + тест).
**Не трогать:** `web/src/engine/**`, `web/src/ai/**`, `web/src/logic/**`, `web/src/ui/**` (только импорт), `web/src/data/levels/**`, `web/src/data/clusters/**`, `web/src/mechanics/**`, `shared/**`, `web/package.json`. Параллельно идут T-18, T-19, T-24: они тоже добавляют строку в реестр. Конфликт в реестре решит архитектор при слиянии.

## Цель

Три первых этапа игры (ТЗ, «Структура игры», строки 0–2). Игрок выбирает внешность и соглашается участвовать. Затем проходит тест Холланда и видит свой профиль. Потом выбирает профессию из трёх подходящих и пишет, почему. Логику и тексты берём из прототипа, вёрстку — нет: всё живёт в экране 320×180 и его зонах.

Прочитай:
- `CLAUDE.md`;
- `docs/spec.md` — «Структура игры», «ИИ-советник»;
- `docs/architecture.md` — «Принятые решения»;
- `docs/tickets/T-12-level-engine.md` — «API для авторов этапов и уровней» (этап = компонент `StageProps`, `Zone`, `useTopBar`, `useAdvisor`, `useAdvisorHint`, `useAdvisorWindow`);
- `reference/prototype.html` — `V.intro`, `V.quiz`, `V.profile`, `V.prof`, их обработчики, `profNote`;
- `docs/prompts.md` — `profile_note`, `why_feedback`, `hint` (`step: 'why'`);
- `web/src/ai/` (`profileNoteRequest`, `whyFeedbackRequest`, `hintRequest`), `web/src/logic/holland.ts` (`counts`, `code`, `matches`);
- `web/src/state/` (действия `setHeroLook`, `setConsent`, `answerHolland`, `hollandBack`, `pickProfession`, `setWhyText`, `setWhyFeedback`; `isStageComplete`);
- `shared/holland.json`, `shared/professions.json`;
- компоненты `web/src/ui/` (`DialogBox`, `Choices`, `QuizGrid`, `TextInput`, `Scene`).

## Сделать

1. **Старт** (`start`, фон `bg-room`).
   - Выбор внешности героя из 4 вариантов (`setHeroLook`).
   - Условия участия — 4 пункта из `V.intro` прототипа. Длинный текст листается в `DialogBox` или в окне советника.
   - Согласие (`setConsent`), кнопка «Начать игру». Без согласия дальше не пройти.
2. **«Познай себя»** (`self`, фон `bg-room-diary`).
   - **Тест.** 6 вопросов из `shared/holland.json`, порядок вариантов как в прототипе. `QuizGrid` 2×3, советник окном (`useAdvisorWindow`, решение в `architecture.md`). «Назад» — `hollandBack`. Номер вопроса виден.
   - **Профиль.** Код из двух букв и названия типов. Счёт по шести типам — простые пиксельные полоски в сцене, без анимаций.
   - **Описание от ИИ.** `profile_note` в окне советника; пока ждём — «думает», сбой — фолбэк T-17. Ответ держи в состоянии экрана, в прогресс не пиши.
   - **Кнопки.** «Дальше: выбрать профессию» и «Пройти тест заново». Для второй добавь в `state/` действие `resetHolland`: очищает ответы теста и всё, что от них зависит, как `restartQuiz` в прототипе. Нужен тест редьюсера.
3. **Выбор профессии** (`profession`, фон `bg-board`).
   - **Доска.** 3 подходящие профессии по `matches()` с процентом совпадения и «Показать все», как `S.all` в прототипе.
   - **Карточка профессии.** Чем занимается, навыки, образование, где работать, рост. Длинное — листается.
   - **Выбор.** «Выбрать» → `pickProfession`. Затем строка ввода «почему эта профессия» (`TextInput`) → `setWhyText` → `why_feedback` в окне советника → `setWhyFeedback` → этап пройден.
   - **«?» на шаге «почему».** `hintRequest` со `step: 'why'` и **своей** заготовкой в `fallback` (решение по вопросу T-17). Текст заготовки — в `data/screens/profession.ts`.
4. **Регистрация.** `start`, `self`, `profession` — в `STAGES`. `onDone()` вызывается, когда `isStageComplete` для этапа уже true.
5. **Тесты.**
   - Каждый этап проходится мышью и клавиатурой (по образцу `app/Game.test.tsx`) на офлайн-порту ИИ: фолбэки показаны, прогресс записан, `onDone` вызван.
   - Для `self` — «Назад» и «Пройти тест заново».
   - `noInlineText` зелёный: все тексты в `data/screens/*.ts`.

## Не делать

Новые компоненты в `ui/`, анимации, правки движка и ИИ-клиента. Не хватает API движка — вопрос в тикет. Без dev-страниц и длинного отчёта.

## Критерии приёмки

- [ ] `make lint`, `make test` зелёные; без `any`.
- [ ] Тесты из п. 5.
- [ ] `make dev` → http://localhost:5173 во встроенном браузере. Старт → тест → профиль → профессия проходятся без ключа ИИ, на 1280×720 и 800×600. Тексты не обрезаны, советник и фолбэки на месте.
- [ ] Отчёт — 5–10 строк: что сделано, как проверить, отклонения.

## Правило про браузер

Проверяй страницу только во встроенном браузере (preview, `mcp__Claude_Browser__*`). Не запускай Firefox, Chrome или Safari на компьютере пользователя, в том числе headless. Для `make dev` из превью: `.claude/launch.json` с `"runtimeExecutable": "/bin/sh", "runtimeArgs": ["-c", "PORT=8080 exec make dev < /dev/null"]`, порт 5173.

## Вопросы

—

## Ревью

—
