/**
 * Barrido de la traza de usuarios (023, Bloque C, T3574; REQ-USR23-005, D23-05): borra las filas cuya `purge_after` (baja + 36 meses) ya venció; la reserva del nombre es de 30 días y el historial/purga de 36 meses (D23-05 b).
 * Una transacción; devuelve solo el conteo y nunca lanza (la siguiente pasada lo reintenta). No registra nombres.
 *
 * @implements REQ-USR23-005, REQ-USR23-013, INV-023-002
 */
import type { ApplicationDeps } from './use-case-support.ts';

export async function purgeUserExistenceTrace(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  try {
    const now = deps.clock.nowIsoTimestamp();
    // 024 (Bloque B, T3927): el historial de reinicios de cuota (36 meses desde `reset_at`) se purga en el mismo barrido.
    return await deps.uow.runInTransaction(async (r) => (await r.userExistenceTrace.purgeDue(now)) + (await r.adminQuotaResetLog.purgeDue(now)));
  } catch (error) {
    // Sin datos personales: solo el tipo del error; la siguiente pasada reintenta.
    console.error('[maintenance] purgeUserExistenceTrace fallo; se reintenta en la siguiente pasada', error instanceof Error ? error.name : typeof error);
    return 0;
  }
}
