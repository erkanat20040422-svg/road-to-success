// Контент мини-игр по 6 кластерам Холланда (T-23). По id профессии — `clusterContent()` в
// `logic/cluster.ts`; здесь только таблица кластеров.
import { A } from './A';
import { C } from './C';
import { E } from './E';
import { I } from './I';
import { R } from './R';
import { S } from './S';
import type { Cluster, ClusterContent } from './types';

export const CLUSTERS: Readonly<Record<Cluster, ClusterContent>> = { R, I, A, S, E, C };

export * from './types';
