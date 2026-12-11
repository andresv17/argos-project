/**
 * Retencion y purga de la foto opcional del cuidador (023, Bloque I, T3695, [GH:#112]; REQ-FOT23-003, INV-023-006, EDGE-023-011; contrato `care-action-photo` 0.1.0 APPROVED, D23-12, B2): barrido diario de fila y objeto.
 * El recalculo al revocar (`capPurgeForLink`, `capPurgeForUserOnPet`) vive en los casos de uso que revocan (`recordRevoked`, `RemoveCaregiverAccessUseCase`).
 *
 * @implements REQ-FOT23-003, INV-023-006, EDGE-023-011, INV-GCS-002
 */
import { bogotaCivilDate } from '../../domain/care/care-time.ts';
import { shiftIsoTimestamp } from '../../domain/shared/date-utils.ts';
import { CARE_PHOTO_PURGE_BATCH } from '../../domain/platform/feature-023-limits.ts';
import { purgeObjects } from './media-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Conteos del barrido de fotos del cuidador: solo numeros. */
export interface CareActionPhotoMaintenanceResult {
  readonly photosPurged: number;
  readonly daysPurged: number;
}

const PURGE_LOCK_TIMEOUT_MS = 2_000;
const PURGE_STEP_BUDGET_MS = 10_000;

/**
 * Purga de fotos del cuidador (023, Bloque I, T3695; REQ-FOT23-003, INV-023-006, EDGE-023-011): borra, por lotes, fila y objeto de las fotos con `purgeAfter` <= ahora (lo que ocurra primero: fin o revocacion del acceso,
 * o 90 dias) y los contadores diarios de mas de 2 dias. La clave pasa a `media_deletion_queue` (`DELETE`) en la MISMA transaccion que borra la fila; tras el commit se borra el objeto de inmediato (si falla, la cola lo reintenta).
 * Idempotente, reanudable, una UoW con `lock_timeout` corto por lote y presupuesto de tiempo; solo conteos. Nunca lanza. Con la funcionalidad apagada igual purga lo que haya (la retencion no depende del interruptor).
 */
export async function purgeCareActionPhotos(deps: Pick<ApplicationDeps, 'uow' | 'clock' | 'media'>): Promise<CareActionPhotoMaintenanceResult> {
  const startedAt = deps.clock.nowIsoTimestamp();
  let photosPurged = 0;
  let daysPurged = 0;
  try {
    for (;;) {
      const keys = await deps.uow.runInTransaction(async (r) => {
        const due = await r.careActionPhotos.listDue(startedAt, CARE_PHOTO_PURGE_BATCH);
        for (const row of due) await r.mediaQueue.enqueue(row.objectKey, 'DELETE', startedAt);
        await r.careActionPhotos.deleteByIds(due.map((row) => row.id));
        return due.map((row) => row.objectKey);
      }, { lockTimeoutMs: PURGE_LOCK_TIMEOUT_MS });
      photosPurged += keys.length;
      if (keys.length > 0) await purgeObjects(deps as unknown as ApplicationDeps, keys);
      if (keys.length < CARE_PHOTO_PURGE_BATCH || Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= PURGE_STEP_BUDGET_MS) break;
    }
  } catch {
    // sin identificadores; la siguiente pasada reanuda (la cola de borrado conserva lo encolado)
  }
  try {
    const cutoff = bogotaCivilDate(shiftIsoTimestamp(startedAt, -2 * 86_400_000));
    daysPurged = await deps.uow.runInTransaction((r) => r.careActionPhotos.purgeDaysBefore(cutoff), { lockTimeoutMs: PURGE_LOCK_TIMEOUT_MS });
  } catch {
    // la siguiente pasada lo reintenta
  }
  return { photosPurged, daysPurged };
}
