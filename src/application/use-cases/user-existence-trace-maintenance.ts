/**
 * Barrido de la traza de usuarios (023, Bloque C, T3574; REQ-USR23-005, D23-05): borra las filas cuya `purge_after` (baja + 36 meses) ya venció; la misma fecha libera la reserva del nombre (D23-05 b, sin segundo reloj).
 * Una transacción; devuelve solo el conteo y nunca lanza (la siguiente pasada lo reintenta). No registra nombres.
 *
 * @implements REQ-USR23-005, REQ-USR23-013, INV-023-002
 */
import type { ApplicationDeps } from './use-case-support.ts';

export async function purgeUserExistenceTrace(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  try {
    const now = deps.clock.nowIsoTimestamp();
    return await deps.uow.runInTransaction((r) => r.userExistenceTrace.purgeDue(now));
  } catch {
    return 0;
  }
}
