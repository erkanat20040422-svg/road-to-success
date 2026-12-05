// Типы уровня — docs/architecture.md, «Схема данных», с уточнениями T-12 (отклонения — в отчёте
// docs/tickets/T-12-level-engine.md). Название и номер уровня — в data/stages.ts, здесь их нет.
import { createElement, type ComponentType, type ReactNode } from 'react';
import type { AiData, AiTextType } from '@/ai/port';
import type { AdvisorMood, AssetId } from '@/assets/registry';
import type { StarRule } from '@/logic/stars';
import type { Tpl, TplVars } from '@/logic/tpl';
import type { LevelId, Progress } from '@/state';
import type { ZoneProps } from './Zones';

export type { StarRule, Tpl, TplVars };

/**
 * Кто говорит. `narrator` — инструкция без плашки с именем; `advisor` — ИИ-советник;
 * `hero` — герой. Имена остальных — в `LevelDef.speakers`.
 */
export type SpeakerId = 'hero' | 'advisor' | 'narrator' | (string & {});

/** Эмоция советника: обычная, «подсказка», «одобряю». */
export type Mood = AdvisorMood;

/** Персонаж на сцене. Герой пишется `{ who: 'hero', sprite: 'hero-1' }`: спрайт подменит движок. */
export interface SceneActorDef {
  who: SpeakerId;
  sprite: AssetId;
  /** Где центр спрайта: доля ширины сцены 0..1. */
  x: number;
}

export interface SceneDef {
  bg: AssetId;
  actors: readonly SceneActorDef[];
}

export interface AdvisorLine {
  text: Tpl;
  mood?: Mood;
}

export interface ChoiceOption {
  text: Tpl;
  correct: boolean;
  /** Реплика собеседника на этот вариант (говорит `ChoiceStep.replyBy`). */
  reply?: Tpl;
  /** Объяснение советника при ошибке; эмоция по умолчанию — «подсказка». */
  advisor?: AdvisorLine;
}

/** Что видит функция запроса к ИИ. */
export interface AiContext {
  progress: Progress;
  /** Ответы шагов этой попытки по id шага. */
  answers: Readonly<Record<string, unknown>>;
  /** Ответ игрока на этот шаг (у `input.ai`). */
  answer?: string;
  /** Раскрыть подстановки. */
  tpl: (text: Tpl) => string;
}

/** Запрос к ИИ из шага: для `AiPort.text` и указание, кто показывает ответ. */
export interface AiStepRequest {
  type: AiTextType;
  data: AiData;
  /** Заготовка на любой сбой ИИ (офлайн-порт отдаёт сразу её). */
  fallback: () => string;
  /**
   * Кто показывает ответ: `advisor` (по умолчанию) — окно советника, игрок идёт дальше,
   * пока окно открыто; другой говорящий — реплика в диалоге (HR в `hr_reaction`), «дальше» по ▼.
   */
  speaker?: SpeakerId;
  /** Эмоция советника для ответа; по умолчанию обычная. */
  mood?: Mood;
}

export type AiRequestFn = (ctx: AiContext) => AiStepRequest;

interface StepBase {
  /** Подсказка по «?» к этому шагу. Нет — подсказка этапа. */
  hint?: Tpl;
}

/** Реплика: «дальше» по клику, Пробелу или Enter. */
export interface LineStep extends StepBase {
  kind: 'line';
  /** id нужен, только если на реплику ссылаются (ответов у неё нет). */
  id?: string;
  speaker: SpeakerId;
  text: Tpl;
}

/** Выбор: инструкция или вопрос в диалоге, 2–4 варианта. Верный = 1 очко. */
export interface ChoiceStep extends StepBase {
  kind: 'choice';
  id: string;
  /** Кто спрашивает. Нет — инструкция без плашки. */
  speaker?: SpeakerId;
  prompt: Tpl;
  options: readonly ChoiceOption[];
  /** Кто произносит `reply` вариантов. По умолчанию `speaker`. */
  replyBy?: SpeakerId;
}

/** Ответ своими словами. Текст сохраняется в ответы шага, затем — запрос к ИИ, если задан. */
export interface InputStep extends StepBase {
  kind: 'input';
  id: string;
  speaker?: SpeakerId;
  prompt: Tpl;
  /** Подсказка в пустом поле; по умолчанию общая из data/uiGame.ts. */
  placeholder?: Tpl;
  minWords: number;
  maxChars: number;
  /** Сообщение, если слов меньше minWords; по умолчанию общее. */
  tooShort?: Tpl;
  /** Запрос к ИИ: ответ игрока — в `ctx.answer`. */
  ai?: AiRequestFn;
}

/** Ответ ИИ без ввода (например, отзыв на письмо после механики). Текст — в ответы шага. */
export interface AiStep extends StepBase {
  kind: 'ai';
  id: string;
  request: AiRequestFn;
  /** Реплика в диалоге, пока ждём ответ в окне советника; по умолчанию общая. */
  wait?: Tpl;
}

/** Что сообщает механика по окончании. */
export interface MechanicResult {
  score: number;
  max: number;
  /** Ответы механики — сохранятся в ответы уровня под id шага. */
  answers?: unknown;
  /** Оценки HR 1..5 для правила hrAverage (уровень 5). */
  hrScores?: readonly number[];
}

/** Советник для механик и экранов: `useAdvisor()` даёт то же самое. */
export interface AdvisorApi {
  /** Открыть окно и сказать (тексты уже без подстановок). auto — открылся сам. */
  say: (lines: AdvisorLine | readonly AdvisorLine[], options?: { auto?: boolean }) => void;
  /** Окно открыто, советник «думает». */
  think: (options?: { auto?: boolean }) => void;
  close: () => void;
  readonly open: boolean;
}

/** Что получает компонент механики. */
export interface MechanicProps<C> {
  config: C;
  /** id шага: под ним сохранятся ответы. */
  stepId: string;
  /** Инструкция шага (уже раскрыта); механика может показать её сама. */
  prompt?: string;
  tpl: (text: Tpl) => string;
  /** Зоны GameShell: `<Zone name="scene">…</Zone>` (то же, что импорт из engine/Zones). */
  Zone: ComponentType<ZoneProps>;
  advisor: AdvisorApi;
  progress: Progress;
  onDone: (result: MechanicResult) => void;
}

/** Всё, кроме config: это даёт движок. */
export type MechanicRuntime = Omit<MechanicProps<never>, 'config'>;

/** Механика уровня: компонент и его настройки в самом шаге, без общего реестра. */
export interface MechanicStep extends StepBase {
  kind: 'mechanic';
  id: string;
  /** Инструкция в диалоге, пока механика не заняла зону диалога сама. */
  prompt?: Tpl;
  /**
   * Компонент механики и его настройки — для чтения и тестов данных (тип стёрт: у каждой механики
   * свои настройки). Рисует их `render`. Шаг создаётся `mechanicStep()`, руками не пишется.
   */
  component: object;
  config: unknown;
  /** Рисует механику с её настройками. */
  render: (runtime: MechanicRuntime) => ReactNode;
}

export type Step = LineStep | ChoiceStep | InputStep | MechanicStep | AiStep;

/**
 * Шаг механики: компонент и настройки проверяются вместе (config должен подходить компоненту).
 *
 * ```ts
 * mechanicStep({ id: 'cafe', prompt: 'Выбери 3 вопроса', component: PickN, config: { n: 3, options } })
 * ```
 */
export function mechanicStep<C>(def: {
  id: string;
  prompt?: Tpl;
  hint?: Tpl;
  component: ComponentType<MechanicProps<C>>;
  config: C;
}): MechanicStep {
  const { component, config } = def;
  return {
    kind: 'mechanic',
    id: def.id,
    prompt: def.prompt,
    hint: def.hint,
    component,
    config,
    render: (runtime) => createElement(component, { ...runtime, config }),
  };
}

/** Часть уровня: своя сцена и шаги. */
export interface LevelPart {
  id: string;
  scene: SceneDef;
  steps: readonly Step[];
}

export interface LevelDef {
  id: LevelId;
  /** Имена на плашке диалога: `{ secretary: 'Секретарь' }`. hero, advisor — общие. */
  speakers?: Readonly<Partial<Record<SpeakerId, Tpl>>>;
  /** Советник в начале уровня: открывается сам, фразы листаются по очереди. */
  intro: readonly AdvisorLine[];
  /** 1–3 части, каждая со своей сценой. */
  parts: readonly LevelPart[];
  stars: StarRule;
  /** Фраза советника на экране итога по числу звёзд. */
  result: { advisor: Readonly<Record<1 | 2 | 3, Tpl>> };
}
