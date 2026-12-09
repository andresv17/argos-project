/**
 * Grupos de Sugerencias (022, Bloque F, #34): estado cerrado, grupo EFECTIVO (siguiendo `merged_into` hasta el destino), cupo de pendientes DERIVADO (REQ-SUG22-009) y fusion sin ciclos
 * (EDGE-022-007). Dominio puro sobre un mapa de nodos ya cargado.
 *
 * @implements REQ-SUG22-006, REQ-SUG22-009, EDGE-022-007
 */
export const SUGGESTION_STATUSES = ['Pending Review', 'Duplicate / Grouped', 'Planned', 'In Progress', 'Done', 'Declined'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];
export const SUGGESTION_PRIORITIES = ['P0', 'P1', 'P2', 'P3'] as const;
export type SuggestionPriority = (typeof SUGGESTION_PRIORITIES)[number];
export const SUGGESTION_CATEGORIES = ['Nueva funcionalidad', 'Mejora UX/UI', 'Error / Falla', 'Seguridad / Privacidad', 'Otro'] as const;
export type SuggestionCategory = (typeof SUGGESTION_CATEGORIES)[number];
export type ClassificationStatus = 'DONE' | 'UNCLASSIFIED';

export interface GroupNode {
  readonly id: string;
  readonly status: SuggestionStatus;
  readonly mergedInto: string | null;
}

/**
 * Grupo efectivo de `groupId`: sigue `mergedInto` hasta un grupo sin destino. Destino ausente del mapa (borrado) = el ultimo alcanzable (el `SET NULL` deja `mergedInto=null` en la BD);
 * `null` si el grupo inicial no existe o hay un ciclo (imposible por construccion, defensivo).
 */
export function effectiveGroupId(groupId: string, groups: ReadonlyMap<string, GroupNode>): string | null {
  let current = groups.get(groupId);
  if (current === undefined) return null;
  const seen = new Set<string>([current.id]);
  while (current.mergedInto !== null) {
    const next = groups.get(current.mergedInto);
    if (next === undefined) return current.id;
    if (seen.has(next.id)) return null;
    seen.add(next.id);
    current = next;
  }
  return current.id;
}

/** Sugerencias del usuario (una entrada por sugerencia, con su `groupId`) cuyo grupo efectivo sigue en `Pending Review`. */
export function countPendingForUser(suggestionGroupIds: readonly string[], groups: ReadonlyMap<string, GroupNode>): number {
  let pending = 0;
  for (const id of suggestionGroupIds) {
    const effective = effectiveGroupId(id, groups);
    if (effective !== null && groups.get(effective)?.status === 'Pending Review') pending += 1;
  }
  return pending;
}

/** Se puede fusionar `sourceId` en `targetId` si ambos existen, son distintos y `targetId` no es descendiente de `sourceId` (nadie en la cadena de `target` llega a `source`). */
export function canMergeInto(sourceId: string, targetId: string, groups: ReadonlyMap<string, GroupNode>): boolean {
  if (sourceId === targetId || !groups.has(sourceId) || !groups.has(targetId)) return false;
  const seen = new Set<string>();
  let current = groups.get(targetId);
  while (current !== undefined && !seen.has(current.id)) {
    if (current.id === sourceId) return false;
    seen.add(current.id);
    current = current.mergedInto === null ? undefined : groups.get(current.mergedInto);
  }
  return true;
}
