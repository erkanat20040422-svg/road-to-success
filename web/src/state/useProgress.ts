import { useContext } from 'react';
import { ProgressContext, type ProgressContextValue } from './context';

/** Прогресс и dispatch. Только внутри `ProgressProvider`. */
export function useProgress(): ProgressContextValue {
  const value = useContext(ProgressContext);
  if (value === null) throw new Error('useProgress: нет ProgressProvider выше по дереву');
  return value;
}
