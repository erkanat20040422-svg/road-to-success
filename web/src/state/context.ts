import { createContext, type Dispatch } from 'react';
import type { ProgressAction } from './reducer';
import type { Progress } from './types';

export interface ProgressContextValue {
  progress: Progress;
  dispatch: Dispatch<ProgressAction>;
}

export const ProgressContext = createContext<ProgressContextValue | null>(null);
