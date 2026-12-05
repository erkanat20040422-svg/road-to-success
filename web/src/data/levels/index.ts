// Реестр уровней: LevelId → LevelDef. Уровни добавляют T-18…T-22: файл levelN.ts с данными
// и строка здесь. Есть в реестре — уровень играется и горит на карте; нет — «скоро».
//
//   import { level1 } from './level1';
//   export const LEVELS: LevelRegistry = { level1 };
import type { LevelDef } from '@/engine/types';
import type { LevelId } from '@/state';
import { level1 } from './level1';
import { level2 } from './level2';
import { level3 } from './level3';
import { level4 } from './level4';
import { level5 } from './level5';

export type { LevelDef, LevelPart, Step } from '@/engine/types';

export type LevelRegistry = Readonly<Partial<Record<LevelId, LevelDef>>>;

export const LEVELS: LevelRegistry = { level1, level2, level3, level4, level5 };
