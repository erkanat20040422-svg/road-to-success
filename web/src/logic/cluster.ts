// Профессия → кластер Холланда → контент мини-игр (T-23). Кластер — первая буква кода профессии.
import professions from '../../../shared/professions.json';
import { CLUSTERS } from '@/data/clusters';
import type { Cluster, ClusterContent, TplVar } from '@/data/clusters/types';
import { isRiasecKey } from '@/state/guards';
import { lowerFirst } from './tpl';

/** Одна реализация на игру: «HR-менеджер» остаётся как есть (logic/tpl.ts). */
export { lowerFirst };

interface ProfessionRow {
  id: string;
  name: string;
  code: string[];
}

const byId: ReadonlyMap<string, ProfessionRow> = new Map(professions.map((p) => [p.id, p]));

function professionRow(professionId: string): ProfessionRow {
  const row = byId.get(professionId);
  if (!row) throw new Error(`cluster: unknown profession "${professionId}"`);
  return row;
}

/** Кластер профессии: первая буква её кода Холланда. Неизвестный id — ошибка. */
export function clusterOf(professionId: string): Cluster {
  const first = professionRow(professionId).code[0];
  if (!isRiasecKey(first)) throw new Error(`cluster: bad code of "${professionId}"`);
  return first;
}

/** Контент мини-игр для профессии — контент её кластера. */
export function clusterContent(professionId: string): ClusterContent {
  return CLUSTERS[clusterOf(professionId)];
}

/** Значения подстановок `{profession}`, `{professionLower}`, `{company}` для `tpl()` (T-12). */
export function clusterVars(professionId: string): Record<TplVar, string> {
  const { name } = professionRow(professionId);
  return {
    profession: name,
    professionLower: lowerFirst(name),
    company: clusterContent(professionId).company.name,
  };
}

/** {company} для профессии игрока; профессия не выбрана или неизвестна — undefined. */
export function companyName(professionId: string | undefined): string | undefined {
  if (professionId === undefined || !byId.has(professionId)) return undefined;
  return clusterContent(professionId).company.name;
}

/** id профессий кластера в порядке `professions.json`. */
export function professionsOf(cluster: Cluster): string[] {
  return professions.filter((p) => p.code[0] === cluster).map((p) => p.id);
}

/** Имена подстановок в тексте, по порядку: «{company}, {profession}» → ['company', 'profession']. */
export function placeholders(text: string): string[] {
  return Array.from(text.matchAll(/\{([^{}]*)\}/g), (m) => m[1] ?? '');
}
