// Профессия → кластер Холланда → контент мини-игр (T-23). Кластер — первая буква кода профессии.
import professions from '../../../shared/professions.json';
import { CLUSTERS } from '@/data/clusters';
import type { Cluster, ClusterContent, TplVar } from '@/data/clusters/types';
import { isRiasecKey } from '@/state/guards';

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

/**
 * Название профессии с маленькой буквы для `{professionLower}`. Аббревиатуру в начале не трогаем:
 * «HR-менеджер» остаётся «HR-менеджер», а не «hr-менеджер».
 */
export function lowerFirst(name: string): string {
  const [first = '', second = ''] = Array.from(name);
  const isAbbreviation = second !== second.toLowerCase() && second === second.toUpperCase();
  if (isAbbreviation) return name;
  return first.toLowerCase() + name.slice(first.length);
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

/** id профессий кластера в порядке `professions.json`. */
export function professionsOf(cluster: Cluster): string[] {
  return professions.filter((p) => p.code[0] === cluster).map((p) => p.id);
}

/** Имена подстановок в тексте, по порядку: «{company}, {profession}» → ['company', 'profession']. */
export function placeholders(text: string): string[] {
  return Array.from(text.matchAll(/\{([^{}]*)\}/g), (m) => m[1] ?? '');
}
