/**
 * Base del barrido de notificaciones dentro de `runMaintenance` (feature 016, Bloque C, T2234; `REQ-EMI16-008`, `Q16-09` = A, `Q16-12` = A, `Q16-13` = B): genera los avisos que no nacen de una mutación
 * (`CARE_ROUTINE_OVERDUE`, `CARE_LINK_EXPIRING`) y reconcilia `CHIP_CLAIM_RECEIVED`. SIN job nuevo y sin tocar los 5 conteos del contrato 003 (el resultado solo cuenta filas creadas y lotes fallidos).
 *
 * Reglas (`L16-08`, `H-16-03`, `L16-05`): una UoW por LOTE (≤ `NOTIFICATION_PURGE_BATCH` filas; nunca una global) con `lock_timeout` corto (`NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS`); presupuesto de tiempo por paso
 * (`NOTIFICATION_SWEEP_STEP_BUDGET_MS`, medido con el reloj inyectado: agotado, el paso termina y sigue en la próxima pasada); ventana fija `NOTIFICATION_SWEEP_LOOKBACK_DAYS` (14 < retención mínima de 30:
 * la purga y el barrido no pueden recrear un aviso); idempotente por `dedupe_key` (la ocurrencia de una rutina vencida es su `due_at`, no el día del barrido); destinatarios con el acceso VIGENTE al ejecutarse,
 * leído en la misma UoW; el fallo de un lote (incluido `55P03`) NO aborta el mantenimiento ni los demás pasos; ningún log incluye identificadores.
 *
 * Cadencia: cada 15 min por el cron del MISMO job (cambio de Nivel 2 que `/link` prepara en T2286); la instancia SQLite local sigue cada 24 h (`scheduleMaintenance`).
 *
 * Bloque D (T2243): añade el paso `VACCINE_DUE_SOON`/`DEWORMING_DUE_SOON` (ancla = fecha de vencimiento en `[hoy, hoy + 15 d]`; purga → barrido = 0 filas, `EDGE-016-029`).
 *
 * @implements REQ-EMI16-003, REQ-EMI16-005, REQ-EMI16-008, REQ-EMI16-009, REQ-EMI16-011, EDGE-016-018, EDGE-016-029, EDGE-016-032, SC-016-010, SC-016-015, EDGE-016-030
 */
import { bogotaCivilDate, bogotaInstantMs, isoFromEpochMs } from '../../domain/care/care-time.ts';
import { computeCareOccurrences } from '../../domain/care/care-occurrences.ts';
import { evaluateDewormingAlerts, evaluateVaccinationAlerts } from '../../domain/alerts/sanitary-alert-evaluator.ts';
import { shiftIsoTimestamp } from '../../domain/shared/date-utils.ts';
import { NOTIFICATION_DUE_SOON_THRESHOLD_DAYS, NOTIFICATION_LINK_EXPIRING_HOURS, NOTIFICATION_PURGE_BATCH, NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS, NOTIFICATION_SWEEP_LOOKBACK_DAYS, NOTIFICATION_SWEEP_STEP_BUDGET_MS } from '../../domain/platform/feature-016-limits.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { careLinkNotificationRef } from './care-notifications.ts';
import { asMembers, emitNotifications, petNameOf, titularsOf } from './notification-emitter.ts';
import { emitChipClaimReceived } from './ownership-notifications.ts';
import { runRegistrationSummary } from './admin-pending-notice.ts';
import { retentionCutoffDay } from '../../domain/admin/usage-stats.ts';
import type { ApplicationDeps } from './use-case-support.ts';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** Mascotas por lote de la rutina vencida (cada una recorre ≤ 15 días de ocurrencias). */
const PET_PAGE = 50;

export interface NotificationSweepResult {
  /** Filas creadas (nunca suma a los 5 conteos del contrato 003). */
  readonly created: number;
  /** Lotes que fallaron (p. ej. `55P03`); se reintentan en la siguiente pasada. */
  readonly failedBatches: number;
}

/** `due_at` en UTC al minuto para la `dedupe_key`: `2026-11-26T15:00`. */
const dueKey = (iso: string): string => iso.slice(0, 16);

export async function runNotificationSweep(deps: ApplicationDeps): Promise<NotificationSweepResult> {
  let created = 0;
  let failedBatches = 0;
  const batch = async (work: (repositories: RepositorySet) => Promise<number>): Promise<boolean> => {
    try {
      created += await deps.uow.runInTransaction(work, { lockTimeoutMs: NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS });
      return true;
    } catch {
      failedBatches += 1; // sin identificadores; el lote se reintenta en la próxima pasada
      deps.structuredLog?.warn('notification.sweep_batch_failed', {});
      return false;
    }
  };
  const startedMs = (): number => Date.parse(deps.clock.nowIsoTimestamp());
  const withinBudget = (from: number): boolean => startedMs() - from < NOTIFICATION_SWEEP_STEP_BUDGET_MS;

  // 1. Reconciliación de CHIP_CLAIM_RECEIVED (un aviso perdido del best-effort): reclamaciones PENDING dentro de la ventana; idempotente por `CHIP_CLAIM_RECEIVED:<id>`.
  await batch(async (repositories) => {
    const now = deps.clock.nowIsoTimestamp();
    let made = 0;
    for (const id of await repositories.notifications.sweepPendingChipClaimIds(shiftIsoTimestamp(now, -NOTIFICATION_SWEEP_LOOKBACK_DAYS * DAY_MS), NOTIFICATION_PURGE_BATCH)) made += await emitChipClaimReceived(deps, repositories, id, now);
    return made;
  });

  // 2. CARE_LINK_EXPIRING (Q16-09 = A): enlaces que vencen en las próximas 24 h; a quien lo creó y a los titulares, con el acceso vigente.
  await batch(async (repositories) => {
    const now = deps.clock.nowIsoTimestamp();
    let made = 0;
    for (const link of await repositories.notifications.sweepLinksExpiring(now, shiftIsoTimestamp(now, NOTIFICATION_LINK_EXPIRING_HOURS * HOUR_MS), NOTIFICATION_PURGE_BATCH)) {
      const petName = await petNameOf(repositories, link.petId);
      if (petName === null) continue;
      const titulars = await titularsOf(repositories, link.petId);
      made += await emitNotifications(deps, repositories, {
        type: 'CARE_LINK_EXPIRING',
        now,
        actorUserId: null,
        recipients: asMembers(link.createdByUserId === null ? titulars : [link.createdByUserId, ...titulars]),
        target: { kind: 'PET_CARE', ref: link.petId },
        petId: link.petId,
        sourceId: null,
        dedupeKey: `CARE_LINK_EXPIRING:${careLinkNotificationRef(link.id)}`,
        emailCareLinkId: link.id,
        params: { petName, occurredAt: link.expiresAt },
      });
    }
    return made;
  });

  // 3. CARE_ROUTINE_OVERDUE (Q16-12 = A): ocurrencias de la ventana de 14 días sin registrar tras la gracia; ocurrencia = `due_at`; a titulares y co-propietarios. Paginado por mascota (keyset).
  const stepStart = startedMs();
  let after: string | null = null;
  while (withinBudget(stepStart)) {
    const pets: string[] = [];
    const ok = await batch(async (repositories) => {
      pets.push(...(await repositories.notifications.sweepPetIdsWithActiveRoutines(after, PET_PAGE)));
      const now = deps.clock.nowIsoTimestamp();
      const windowStartMs = Date.parse(now) - NOTIFICATION_SWEEP_LOOKBACK_DAYS * DAY_MS;
      let made = 0;
      for (const petId of pets) {
        const routines = (await repositories.careRoutines.listByPet(petId)).filter((r) => r.active);
        if (routines.length === 0) continue;
        const entries = await repositories.careLog.listByPet(petId);
        const petName = await petNameOf(repositories, petId);
        if (petName === null) continue;
        const titulars = await titularsOf(repositories, petId);
        const today = bogotaCivilDate(now);
        for (let back = 0; back <= NOTIFICATION_SWEEP_LOOKBACK_DAYS; back += 1) {
          const date = bogotaCivilDate(isoFromEpochMs(Date.parse(`${today}T12:00:00.000Z`) - back * DAY_MS));
          const dayEntries = entries.filter((e) => e.occurrenceDate === date);
          for (const occurrence of computeCareOccurrences({ routines, entries: dayEntries, date, now }).items) {
            if (occurrence.state !== 'OVERDUE') continue;
            const dueMs = bogotaInstantMs(occurrence.occurrenceDate, occurrence.occurrenceTime);
            if (dueMs < windowStartMs) continue;
            const dueAt = isoFromEpochMs(dueMs);
            made += await emitNotifications(deps, repositories, {
              type: 'CARE_ROUTINE_OVERDUE',
              now,
              actorUserId: null,
              recipients: asMembers(titulars),
              target: { kind: 'PET_CARE', ref: petId },
              petId,
              sourceId: null,
              dedupeKey: `CARE_ROUTINE_OVERDUE:${occurrence.routineId}:${dueKey(dueAt)}`,
              params: { petName, occurredAt: dueAt },
            });
          }
        }
      }
      return made;
    });
    if (!ok || pets.length < PET_PAGE) break;
    after = pets[pets.length - 1] ?? null;
  }

  // 4. VACCINE_DUE_SOON / DEWORMING_DUE_SOON (Q16-09 = A, REQ-EMI16-008): ancla = FECHA DE VENCIMIENTO en `[hoy, hoy + 15 d]` (las ya vencidas son OVERDUE y no se avisan); el estado lo decide el evaluador sanitario
  // vigente (`DUE_SOON`, sin regla clínica nueva, y sin las SUPERSEDED). Una vez por (registro, fecha, umbral): editar la fecha genera un aviso nuevo (EDGE-016-030). Paginado por mascota (keyset), a titulares y co-propietarios.
  const today = deps.clock.todayIsoDate();
  const dueUntil = shiftIsoTimestamp(`${today}T12:00:00.000Z`, NOTIFICATION_DUE_SOON_THRESHOLD_DAYS * DAY_MS).slice(0, 10);
  const dueStart = startedMs();
  let afterDue: string | null = null;
  while (withinBudget(dueStart)) {
    const pets: string[] = [];
    const ok = await batch(async (repositories) => {
      pets.push(...(await repositories.notifications.sweepPetIdsWithDueRecords(today, dueUntil, afterDue, PET_PAGE)));
      const now = deps.clock.nowIsoTimestamp();
      let made = 0;
      for (const petId of pets) {
        const pet = await repositories.pets.findById(petId);
        if (pet === null || pet.lifeStatus === 'DECEASED') continue;
        const records = await repositories.records.listForPet(petId);
        const due: Array<{ readonly type: 'VACCINE_DUE_SOON' | 'DEWORMING_DUE_SOON'; readonly recordId: string; readonly date: string }> = [];
        for (const { record, alert } of evaluateVaccinationAlerts(records.vaccinations, today)) if (alert?.status === 'DUE_SOON' && record.nextBoosterAt) due.push({ type: 'VACCINE_DUE_SOON', recordId: record.id, date: record.nextBoosterAt });
        for (const { record, alert } of evaluateDewormingAlerts(records.dewormings, today)) if (alert?.status === 'DUE_SOON' && record.nextSuggestedDoseAt) due.push({ type: 'DEWORMING_DUE_SOON', recordId: record.id, date: record.nextSuggestedDoseAt });
        if (due.length === 0) continue;
        const titulars = await titularsOf(repositories, petId);
        for (const item of due) {
          made += await emitNotifications(deps, repositories, {
            type: item.type,
            now,
            actorUserId: null,
            recipients: asMembers(titulars),
            target: { kind: 'PET_RECORDS', ref: petId },
            petId,
            sourceId: null,
            dedupeKey: `${item.type}:${item.recordId}:${item.date}:${NOTIFICATION_DUE_SOON_THRESHOLD_DAYS}`,
            params: { petName: pet.name, occurredAt: isoFromEpochMs(bogotaInstantMs(item.date, '00:00')) },
          });
        }
      }
      return made;
    });
    if (!ok || pets.length < PET_PAGE) break;
    afterDue = pets[pets.length - 1] ?? null;
  }
  // 024 Bloque F (T4015, D24-12 = A): resumen de solicitudes retenidas dentro del intervalo; un fallo nunca rompe el barrido.
  await runRegistrationSummary(deps).catch(() => deps.structuredLog?.warn('registration_summary_failed', {}));
  // 024 Bloque M (T4137, REQ-EST24-005): retencion de 24 meses de los contadores agregados de uso; un fallo nunca rompe el barrido.
  await deps.uow
    .runInTransaction((repositories) => repositories.usageCounters.purgeBefore(retentionCutoffDay(deps.clock.nowIsoTimestamp())), { lockTimeoutMs: NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS })
    .catch(() => deps.structuredLog?.warn('usage_counters_purge_failed', {}));
  return { created, failedBatches };
}
