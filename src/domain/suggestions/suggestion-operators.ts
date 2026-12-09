/**
 * Personajes de presentacion («operadores») de Sugerencias (022, Bloque F; REQ-SUG22-003, EDGE-022-008, decision 10): texto de cara al usuario, NO personas reales. La eleccion la hace el servidor
 * con un aleatorio INYECTADO (dominio sin `Math.random`); la BD no guarda quien lo vio. Invariante: >= 1 activo.
 *
 * @implements REQ-SUG22-003, EDGE-022-008
 */
export interface OperatorNode {
  readonly id: string;
  readonly active: boolean;
}

/** Elige uno de los ACTIVOS con `unit` en [0, 1] (se acota); sin activos = `null`. */
export function pickOperator<T extends OperatorNode>(operators: readonly T[], unit: number): T | null {
  const active = operators.filter((o) => o.active);
  if (active.length === 0) return null;
  const u = Number.isFinite(unit) ? Math.min(Math.max(unit, 0), 1) : 0;
  return active[Math.min(Math.floor(u * active.length), active.length - 1)] ?? null;
}

/** Borrar o desactivar `operatorId` deja al menos un activo (o el personaje ya estaba inactivo). */
export function canRemoveOperator(operators: readonly OperatorNode[], operatorId: string): boolean {
  const target = operators.find((o) => o.id === operatorId);
  if (target === undefined || !target.active) return true;
  return operators.some((o) => o.active && o.id !== operatorId);
}
