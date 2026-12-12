/**
 * Mantenimiento de la foto opcional del cuidador (023, Bloque I, T3695, [GH:#112]; contrato `care-action-photo` 0.2.0 APPROVED, REQ-FOT23-003, INV-023-006).
 * 0.2.0 (D23-12 simplificada por Neo): NO hay purga de fotos ni `purgeAfter`; la foto se conserva asociada a la accion. Aqui solo queda el barrido de los contadores diarios (sin PII), que sigue vigente.
 *
 * @implements REQ-FOT23-003, INV-023-006
 */
import { bogotaCivilDate } from '../../domain/care/care-time.ts';
import { shiftIsoTimestamp } from '../../domain/shared/date-utils.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Conteo del barrido de contadores diarios: solo un numero. */
export interface CareActionPhotoMaintenanceResult {
  readonly daysPurged: number;
}

const SWEEP_LOCK_TIMEOUT_MS = 2_000;

/** Barre los contadores diarios de mas de 2 dias. Idempotente; nunca lanza. */
export async function sweepCareActionPhotoDays(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<CareActionPhotoMaintenanceResult> {
  try {
    const cutoff = bogotaCivilDate(shiftIsoTimestamp(deps.clock.nowIsoTimestamp(), -2 * 86_400_000));
    return { daysPurged: await deps.uow.runInTransaction((r) => r.careActionPhotos.purgeDaysBefore(cutoff), { lockTimeoutMs: SWEEP_LOCK_TIMEOUT_MS }) };
  } catch {
    return { daysPurged: 0 }; // la siguiente pasada lo reintenta
  }
}
