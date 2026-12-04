# Архитектура (фаза 0, черновик на утверждение)

Источник требований — `docs/spec.md`. Логика и тексты переносятся из `reference/prototype.html`.
Здесь: как устроен экран, схема данных, компоненты, ИИ-запросы, звёзды и решения, принятые по ходу.

## Принятые решения

| Решение | Почему |
| --- | --- |
| Деплой на Railway (`railway.toml`, сборка по Dockerfile, healthcheck `/healthz`, порт из `$PORT`) | Выбор заказчика вместо Render |
| `AI_PROVIDER=openai` по умолчанию, anthropic тоже реализован за общим интерфейсом | Есть ключ OpenAI; стек из задания не меняем |
| Состояние: `useReducer` + Context, один `Progress` | Чистый редьюсер легко тестировать, нет лишней зависимости |
| Звёзды считаются только правилами на клиенте; исключение — уровень 5 (средняя оценка HR, как в ТЗ), там при сбое ИИ работает `heurEval` | Результат воспроизводим, одинаков с ИИ и без |
| Пройденный уровень всегда даёт 1–3★; 0★ значит «ещё не пройден» | В ТЗ «от 1 до 3», в задании «0–3» — так совпадают оба |
| Клиент шлёт `professionId`, а не описание профессии; данные профессий — один файл `shared/professions.json`, Vite импортирует, Go встраивает копию (копирует Makefile/Dockerfile) | Клиент не может подсунуть произвольный текст в промпт, данные не дублируются руками |
| Уровень 3 без запросов к ИИ: признаки мошенничества — заготовленный текст | В ТЗ ИИ нужен там, где ответ «живой»; здесь объяснение одинаково для всех |
| Для `letter_feedback`, `info_interview`, `resume_review` клиент шлёт **тексты** выбранных блоков, а не id; сервер ограничивает число блоков (≤ 8) и длину каждого (≤ 300 символов) | Тексты уровней остаются в `web/src/data/levels/`, их правит не программист в одном месте. Шаблон промпта фиксирован на сервере, поэтому свободный текст не превращает эндпоинт в прокси — так же, как ответы игрока до 1500 символов (вопрос T-05) |
| `hint` получает поле `step` из whitelist: `interview` — промпт прототипа; `pitch`, `why`, `goal` — общий вариант «игрок затрудняется с заданием …» с теми же запретами (наводящие вопросы, без готового ответа) | Промпт прототипа написан только под вопрос HR (вопрос T-05) |
| Фолбэк `profile_note` — длинный текст прототипа (с описанием обоих типов) для любого сбоя | В новой игре один путь «ИИ не ответил»; длинный полезнее (вопрос T-05) |
| Сервер: отсутствующий файл в `/assets/` → 404, а не `index.html`; не-GET/HEAD вне `/api/` → 405; логгер через `config.Logger` | Приняты решения исполнителя T-03 |
| Данные для Go: `server/content/` не в git, его заполняет `make sync-data` (зависимость целей `dev`, `build-server`, `test-server`, `lint`) и Dockerfile | Один канон в `shared/`, копия не расходится с ним |
| `/api/ask` сверх тикета: 415 (тело не `application/json`), 405 (не POST), 500 (шаблон не выполнился); в строке лога ещё код ошибки и `upstream_status` — коды, без текста; `info_interview` — ровно 3 вопроса, `letter_feedback` — объект из 5 слотов, навыки `career_plan` — только из списка профессии и soft; `AI_REASONING_EFFORT`. Контракт — `docs/api.md` | Приняты решения исполнителя T-16. Без кода ошибки в логах на Railway не отличить неверный ключ от кончившейся квоты |
| `AI_MODEL` задаётся явно в Railway Variables; значения по умолчанию в коде — запасные | Доступ ключа заказчика к конкретной модели заранее не известен (вопрос T-16) |
| Редьюсер не навязывает порядок уровней: уровни и план открыты после выбора профессии, финал — после плана. Какие уровни доступны игроку, решает `RouteMap` (пройденные + следующий) | Иначе MVP из уровней 1 и 5 не пройти (вопрос T-11) |
| Переигрывание уровня хранит лучшую попытку целиком: больше звёзд, при равных — не меньше очков | Решение исполнителя T-11 |
| Смена профессии сбрасывает `why`, все уровни и весь `plan`, включая цель | Цель плана пишется под профессию (вопрос T-11) |
| «Начать заново» стирает всё, кроме `settings.sound` | Звук — настройка устройства, а не ответ игрока (вопрос T-11) |
| Оценка HR (`InterviewEval`) хранится в `levels.level5.answers` под id шага; «Пройти тест заново» — действие `resetHolland` в T-14 | Вопросы T-11 |
| Кольцо фокуса — токен `--focus-ring`: `--c-accent` на тёмной `TopBar`, `--c-accent-dark` на светлом; `--c-ai-dark` = `#1d6a64` | Контраст ≥ 3:1 для фокуса и ≥ 4.5:1 для имени советника (T-07) |
| Подбор `k` под дробный `devicePixelRatio` (Windows 125 %, 150 %) — в T-29 | Вопрос T-07, не блокирует MVP |
| Плейсхолдеры спрайтов генерирует `node web/dev/placeholders.js` из `palette.css`. После правки палитры его перезапускают; `sprites.test.ts` падает, если в SVG цвет не из палитры | При слиянии волны 2 спрайты советника остались со старым `--c-ai-dark` |
| В данных уровней герой — `{ who: 'hero', sprite: 'hero-1' }`; `LevelRunner` (T-12) подменяет спрайт на `heroAsset(hero.look)` | Вопрос T-10 |
| Тест `noInlineText` (нет кириллицы в коде компонентов) расширяется на весь `web/src` в T-12 | Вопрос T-07 |
| Строки в окнах переносит код по таблице ширин глифов Ark Pixel (`web/src/ui/text/`), а не браузер | Печать по буквам без прыжков слов, одинаковые страницы в браузере и тестах; длину текстов в данных можно проверять тестами (T-08) |
| Что не влезает в зону ответа 28 px (длинные варианты, `QuizGrid`, ввод текста), раскрывается вверх в `AnswerPanel` высотой ≤ 120 px поверх диалога и низа сцены; вопрос — в плашке панели | Одна механика для всех длинных ответов (T-08) |
| Вариант ответа — не длиннее 2 строк при ширине 224 (≈ 70 символов); проверка экспортируется для тестов данных | Иначе 4 варианта не влезают в `AnswerPanel` (T-08) |
| Хоткеи игры молчат, пока открыто окно `[aria-modal="true"]` (советник на узком экране, пауза, заставка) | Одно правило вместо ручного включения и выключения (T-08, T-09) |
| Пауза и заставка уровня — в слоте `overlay` у `GameShell`: поверх экрана 320×180, а не всего окна | T-09 |
| Кнопка «?» — в `TopBar`, справа рядом с паузой и звуком | ТЗ: «в углу» (T-09) |
| Названия этапов и уровней — только в `web/src/data/stages.ts`, `LevelDef` берёт их оттуда | Один источник для `TopBar`, карты, заставки и итога (T-09) |
| Итог уровня = карточка со звёздами в сцене (`LevelResult`) + фраза советника в `DialogBox` + «Дальше» / «Сыграть ещё раз» через `Choices`; так же карта: `RouteMap` в сцене, подпись в диалоге | Один каркас экрана на всё, компоненты T-08 и T-09 не зависят друг от друга |
| На карте станции нереализованных этапов — «скоро» и пропускаются при выборе следующей | В MVP только уровни 1 и 5 (T-09) |
| Тексты интерфейса волны 3 — в отдельных файлах `data/uiControls.ts` (T-08) и `data/uiScreens.ts` (T-09) | T-08 и T-09 идут параллельно без конфликтов в одном файле |

## Экран и масштабирование

- Весь экран игры — логический прямоугольник **320×180**. `GameShell` подбирает целый множитель `k` (×2, ×3, ×4, …) под окно, остаток — letterbox. Все размеры в CSS задаются в логических единицах через `calc(var(--u) * N)`, где `--u = k px`. Так интерфейс и сцена масштабируются вместе и остаются чёткими.
- Ниже 640 px по ширине (телефон) — дробный масштаб, текст остаётся читаемым, пиксели чуть мягче. Телефон в ТЗ «желателен, но не обязателен».
- Раскладка по вертикали (в логических px): `TopBar` 12 · `Scene` 96 · `DialogBox` 44 · зона ответа 28 = 180. `DialogBox` — 3 строки по 12 px (Ark Pixel 10px: верх Й/Ё и хвосты р/у/д не налезают друг на друга) + рамка; плашка с именем говорящего заходит на верхнюю рамку. Текст длиннее 3 строк листается ▼ (решение по T-06).
- Шрифты (T-06, `docs/fonts.md`): основной — **Ark Pixel 10px Proportional**, строка 12 px, ~52 символа на 300 px; заголовки (заставки, паспорт, названия экранов) — **Press Start 2P** 8 или 16 px. `TopBar` набирается основным шрифтом.
- Сцена — фон 320×96 и спрайты (реестр `web/src/assets/registry.ts`, файлы `web/public/sprites/`); фон и спрайты рисуются `<img>`/`<div>` с `image-rendering: pixelated`, не canvas — проще подменять картинки и проще доступность.
- Строка ввода для длинных ответов (до 1500 символов) при фокусе разворачивается вверх на место диалогового окна, вопрос остаётся видимым в плашке над полем.
- Советник открыт: правая колонка 96 логических px (30%), сцена, диалог и ответы ужимаются до 224 px. Позиции героя и собеседника заданы долями ширины, поэтому они остаются в кадре. Окно уже 900 CSS px — советник модальным окном поверх.

## Структура игры

```
Старт → Познай себя → Профессия → Ур.1 → Ур.2 → Ур.3 → Ур.4 → Ур.5 → План → Финал
```

Карта маршрута — 9 станций (без «Старта»). `TopBar` в мини-играх показывает «Уровень N из 5 · Название» и звёзды уровня, на остальных этапах — название этапа.

## Схема данных (TS)

```ts
// ── общие ──
type RiasecKey = 'R' | 'I' | 'A' | 'S' | 'E' | 'C';
type Cluster = RiasecKey;                 // кластер профессии = первая буква её кода
type AssetId = keyof typeof registry;     // union из 30 ключей реестра src/assets/registry.ts, проверяется компилятором
type SpeakerId = 'hero' | 'advisor' | 'secretary' | 'hr' | 'specialist' | 'narrator' | string;
type Mood = 'normal' | 'hint' | 'approve'; // эмоции советника
type Tpl = string;                        // текст с подстановками: {profession}, {company}, {hero}

interface Profession {                    // shared/professions.json, перенос P из прототипа
  id: string; name: string; code: [RiasecKey, RiasecKey];
  duty: string; skills: string[]; edu: string; where: string; grow: string;
  interviewQuestion: string;              // iq из прототипа
}

// ── этапы и уровни ──
type StageId = 'start' | 'self' | 'profession' | 'level1' | 'level2' | 'level3' | 'level4' | 'level5' | 'plan' | 'final';

interface LevelDef {
  id: 'level1' | 'level2' | 'level3' | 'level4' | 'level5';
  order: 1 | 2 | 3 | 4 | 5;
  title: string;                          // «Первый контакт»
  topic: string;                          // «Деловой контакт с работодателем»
  intro: AdvisorLine[];                   // советник в начале уровня
  parts: LevelPart[];                     // 1–3 части, каждая со своей сценой
  stars: StarRule;
  result: { advisor: Record<1 | 2 | 3, string> };
}

interface LevelPart {
  id: string;
  scene: SceneDef;
  steps: Step[];
}

interface SceneDef { bg: AssetId; actors: { who: SpeakerId; sprite: AssetId; x: number /* 0..1 */ }[] }
interface AdvisorLine { text: Tpl; mood?: Mood }

type Step =
  | { kind: 'line'; speaker: SpeakerId; text: Tpl }
  | { kind: 'choice'; id: string; speaker?: SpeakerId; prompt: Tpl;
      options: ChoiceOption[] }                            // 2–4 варианта
  | { kind: 'input'; id: string; prompt: Tpl; minWords: number; maxChars: number;
      timerSec?: number;                                   // питч: 60
      ai?: AiType; fallback: FallbackId }
  | { kind: 'mechanic'; id: string; prompt: Tpl; mechanic: Mechanic }
  | { kind: 'ai'; type: AiType; fallback: FallbackId };     // ответ ИИ после механики

interface ChoiceOption {
  text: Tpl;
  correct: boolean;
  reply?: Tpl;                            // реплика собеседника на этот вариант
  advisor?: AdvisorLine;                  // объяснение при ошибке
}

// ── механики ──
type Mechanic =
  | { type: 'letter'; slots: LetterSlot[] }                               // ур.1
  | { type: 'contacts'; nodes: ContactNode[]; edges: [string, string][];
      bestLength: number }                                                // ур.2
  | { type: 'pickN'; n: number; options: PickOption[] }                   // ур.2 (3 из 8), ур.5 (3 из 6)
  | { type: 'sort'; piles: [string, string, string]; cards: SortCard[] }  // ур.3
  | { type: 'fair'; timePoints: number; stands: FairStand[] }             // ур.3
  | { type: 'match'; items: { who: string; text: Tpl }[];
      answers: string[]; correct: number[] }                              // ур.4: персонаж → вид резюме
  | { type: 'resume'; blocks: ResumeBlock[]; maxBlocks: number }          // ур.4, drag + ↑ ↓ ✕
  | { type: 'interview'; questions: Tpl[] };                              // ур.5, вопросы из ivQs

interface LetterSlot { name: string /* «Тема» */; options: ChoiceOption[] }
interface ContactNode { id: string; name: Tpl; role: Tpl; sprite: AssetId; isTarget?: boolean;
                        hint?: Tpl /* что о нём известно */ }
interface PickOption { text: Tpl; good: boolean; feedback: Tpl }
interface SortCard { source: 'site' | 'paper' | 'telegram'; title: Tpl; body: Tpl;
                     pile: 0 | 1 | 2; weight?: number /* подозрительные ×2 */; why: Tpl }
interface FairStand { name: Tpl; cost: number; relevant: boolean; questions: PickOption[] }
interface ResumeBlock { id: string; text: Tpl; keep: boolean; order?: number; why?: Tpl }

// ── контент под профессию ──
// Общее для всех: тексты уровней с подстановками {profession}, навыки/образование из Profession.
// Пишется по кластерам (6 шт., по первой букве кода):
interface ClusterContent {
  contactBridge: string;                  // через кого из знакомых короче всего дойти до специалиста
  fairStands: FairStand[];                // ур.3
  portfolio: PickOption[];                // ур.5, 6 работ, 3 удачные
}

// ── звёзды ──
type StarRule =
  | { kind: 'ratio'; thresholds: [number, number] }      // доля очков: ≥t1 → 2★, ≥t2 → 3★, иначе 1★
  | { kind: 'hrAverage'; thresholds: [number, number] }; // средняя оценка HR 1..5

// ── прогресс: единственный источник правды, localStorage ──
interface Progress {
  version: 1;
  consent: boolean;
  hero: { look: 0 | 1 | 2 | 3 };
  stage: StageId;
  holland: { answers: RiasecKey[] };
  professionId?: string;
  why?: { text: string; feedback?: string };
  levels: Partial<Record<LevelDef['id'], LevelState>>;
  plan?: { goal: string; skills: string[]; result?: CareerPlan };
  feedback: { rating: 0 | 1 | 2 | 3 | 4 | 5; text: string };
  settings: { sound: boolean };
}
interface LevelState { stars: 0 | 1 | 2 | 3; score: number; max: number; done: boolean;
                       answers: Record<string, unknown> /* по id шага */ }
interface CareerPlan { steps: { period: string; title: string; actions: string[] }[];
                       risks: string[]; first_step: string }
interface InterviewEval { scores: Record<string, number>; strengths: string[];
                          improve: string[]; verdict: string; src: 'ai' | 'rules' }
```

Добавить уровень = новый `LevelDef` в `src/data/levels/` (+ при необходимости новый `Mechanic`).
Все реплики — только в `src/data/**`, компоненты текстов не содержат (кроме подписей кнопок из `src/data/ui.ts`).

## Звёзды по уровням (значения по умолчанию)

| Уровень | Очки | Правило |
| --- | --- | --- |
| 1 | 4 шага звонка + 5 блоков письма (верный = 1) | ratio [0.6, 0.85] |
| 2 | цепочка: оптимальная 3, +1 шаг 2, длиннее 1; вопросы: удачный = 1 (макс. 3) → из 6 | ratio [0.6, 0.85] |
| 3 | карточки: верно = 1, подозрительная верно = 2; ярмарка: релевантный стенд/вопрос = 1 | ratio [0.6, 0.85] |
| 4 | 3 вида резюме + блоки (нужный на месте, лишний выброшен) | ratio [0.6, 0.85] |
| 5 | средняя оценка HR (ИИ или `heurEval`) | hrAverage [3.2, 4.2] |

## Компоненты

Каркас: `GameShell`, `TopBar`, `Scene`, `DialogBox`, `Choices`, `TextInput`, `AdvisorPanel` (+ кнопка «?»), `RouteMap`, `LevelResult`, `PauseMenu` (продолжить · звук · карта · начать заново).

Движок: `StageRouter` (по `Progress.stage`), `LevelRunner` (части → шаги), `StepView` (по `step.kind`), `useAsk(type, data, fallback)` (таймаут 25 с, фолбэк, индикатор ИИ), `useTypewriter`, `useHotkeys`, `tpl()` (подстановки).

Этапы: `StartScreen` (`HeroPicker` + `ConsentScreen`), `HollandQuiz` (`QuizGrid` 2×3), `ProfileView`, `ProfessionBoard`, `PlanBuilder`, `CareerPassport`, `FeedbackForm`.

Механики: `LetterBuilder`, `ContactGraph`, `PickN`, `CardSort`, `JobFair`, `MatchPairs`, `ResumeBuilder`, `PitchTimer` (обёртка над `TextInput` с таймером), `Interview`.

Чистые функции с тестами Vitest: `holland.ts` (`counts`, `code`, `matches`), `stars.ts`, `fallbacks.ts` (`heurEval`, `fallbackPlan`, реакции HR, заготовки советника), `tpl.ts`, редьюсер прогресса.

## ИИ-запросы → где используются

| type | Где | Ответ |
| --- | --- | --- |
| `profile_note` | Познай себя | text |
| `why_feedback` | Профессия | text |
| `letter_feedback` | Ур.1 | text |
| `info_interview` | Ур.2: специалист отвечает на 3 выбранных вопроса | text |
| `resume_review` | Ур.4 | text |
| `pitch_feedback` | Ур.5 | text |
| `hr_reaction` ×3, `hint` | Ур.5 | text |
| `interview_eval` | Ур.5 | json |
| `career_plan` | План | json |
| `advisor_chat` | поле «Спросить» в окне советника | text |

## Что взято из ранней переписки (ChatGPT, до ТЗ)

ТЗ — более поздняя и сведённая версия, при расхождении побеждает ТЗ. Из переписки берём только то, что ТЗ дополняет:

- **Советник — пиксельный робот** (оба источника называют его первым).
- **Ур.1:** пример-ловушка «Здравствуйте, у вас есть работа? Возьмёте меня?» / «Привет! Я ищу работу, посмотрите моё резюме» против делового варианта — в варианты реплик звонка и блоков письма.
- **Ур.3:** среди карточек «не моё» есть вакансии с завышенными требованиями (например, директор с опытом от 7 лет), а не только чужая профессия. В конце советник называет, где искать: enbek.kz, hh.kz, сайты компаний, профессиональные сообщества, ярмарки.
- **Переходы:** при входе в уровень — короткая заставка с названием («Уровень 2 · Сеть связей»), затем карта маршрута.
- **Тест Холланда:** кнопка «Назад» к предыдущему вопросу (есть и в прототипе).
- **Требования задания** (цель и аудитория, карьерные сценарии, персонализация, виртуальный консультант, достоверность, тестирование, этика ИИ) — в фазе 7 сведём в README таблицу «требование → где в игре», чтобы показать преподавателю.

Не берём (ТЗ решило иначе): баллы 0/100 вместо звёзд, свободное написание вопросов на ур.2 (в ТЗ выбор 3 из 8), «исправь резюме» на ур.4 (в ТЗ подбор вида и сборка из блоков), локации «город» и «офис» для профессии и плана, другой набор эмоций советника.

## Ответы на вопросы фазы 0

1. **Контент под профессию** — 6 кластеров по первой букве кода Холланда (`ClusterContent`) + подстановки `{profession}` и данные из `Profession`.
2. **Кнопка «?»** — сначала контекстная подсказка к текущему шагу (из данных шага; на шагах ввода — ИИ-тип `hint`), под ней поле «Спросить» → `advisor_chat`. Клиент шлёт не больше 6 последних реплик, сервер режет по длине.
3. **Тест Холланда** — все 6 вариантов сеткой 2×3, клавиши 1–6. `Choices` остаётся на 2–4 варианта, у теста свой компонент `QuizGrid`.
4. **Лимит ИИ** — два token bucket: 40 запросов на игровую сессию (анонимный id из `localStorage`, заголовок `X-Session-Id`) и 300 на IP в час. Любой исчерпан → 429 → фолбэк.
5. **Экран согласия** — вместо «ответы не сохраняются»: «Ответы хранятся только в твоём браузере и на сервер не сохраняются; ИИ видит их, только чтобы дать обратную связь. Кнопка “Начать заново” стирает всё».
