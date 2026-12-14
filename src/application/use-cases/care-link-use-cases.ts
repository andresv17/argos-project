/** @implements SC-015-017, SC-015-018, SC-015-020, SC-015-021, SC-015-023, SC-015-025, SC-015-030, EDGE-015-017, EDGE-015-020, EDGE-015-025, EDGE-015-046, INV-ENL15-004, INV-ENL15-011, ERR-ENL15-LINK-NOT-FOUND */
/**
 * Casos de uso del enlace temporal de cuidador (Feature 015, Bloque E, GH #90; T2056; `contracts/openapi/care-links.openapi.yaml` 0.4.0).
 * TITULAR (sesión): crear (token UNA sola vez; solo se guarda su SHA-256), listar, revocar y opt-in por rutina de medicación. PÚBLICO (capacidad por token del cuerpo): abrir, marcar `DONE` y deshacer lo propio.
 * Autoridad del titular: propietario principal o co-propietario ACTIVE (el ADMIN de hogar no): sin lectura de la mascota, 404 `ERR-PET-NOT-FOUND`; con lectura y sin potestad, 403 `ERR-ACC-FORBIDDEN`.
 * Orden del titular: 404 → 403 → 422 → 409 → 429 (gancho `beforeWrite`). Orden público: token (404 uniforme, cualquier fallo) → 429 por token (gancho `afterToken`) → esquema (422) → dominio (409/422).
 * Registro y revocación se serializan bajo el bloqueo por mascota; el token se vuelve a validar tras el bloqueo (EDGE-015-046). Elegibilidad de opt-in: la de dominio, expuesta como `eligible`/`ineligibleReason` (D3 = A, 0.4.0).
 *
 * @implements REQ-ENL15-001, REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-006, REQ-ENL15-008, INV-ENL15-001, INV-ENL15-003, INV-ENL15-006, INV-ENL15-009, INV-ENL15-010, MAG-E-01, MAG-E-03, EDGE-015-045, EDGE-015-046, EDGE-015-049
 */
import { recordUsage } from './usage-recorder.ts';
import { DomainError } from '../../generated/v39/index.ts';
import { assertActorCanRevert, linkActor, type LinkActor } from '../../domain/care/care-actor.ts';
import { assertCareLinkCapacity, assertCareLinkLabel, assertCareLinkTtl, computeCareLinkExpiry, deriveCareLinkState, resolveActiveCareLink } from '../../domain/care/care-link.ts';
import { assertLinkCanLog, assertLinkRevertMedication, checkMedicationRoutineForLink, type LinkRoutineInput } from '../../domain/care/care-link-medication.ts';
import { CARE_LINK_OTHER_AUTHOR_LABEL, nextCareLinkOccurrence } from '../../domain/care/care-link-view.ts';
import { assertLogWindow } from '../../domain/care/care-log.ts';
import { computeCareOccurrences, type OccurrenceRoutine } from '../../domain/care/care-occurrences.ts';
import { speciesToDoseGroup } from '../../domain/care/care-species-group.ts';
import { bogotaCivilDate, bogotaInstantMs, isoFromEpochMs, MINUTE_MS } from '../../domain/care/care-time.ts';
import { CARE_LOG_UNDO_MINUTES } from '../../domain/platform/feature-012-limits.ts';
import { CARE_LINK_AUDIT_VISIBLE_DAYS } from '../../domain/platform/feature-015-limits.ts';
import { isIsoCalendarDate } from '../../domain/shared/date-utils.ts';
import type { CareLinkRecord } from '../ports/care-link.port.ts';
import { CARE_LOG_UNIQUE_SQLITE_MESSAGE, type CareLogRecord, type CareRoutineRecord } from '../ports/care.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { coveringVersion, occursOn } from './care-log-use-cases.ts';
import { forbidden, invalidField, petNotFound, requireCareContext, type AfterAuthorization } from './care-support.ts';
import { hashCareLinkToken, presentCareLink, recordRevoked } from './care-link-support.ts';
import { isUniqueViolationOf } from './unique-violation.ts';
import { lockPet, type ApplicationDeps } from './use-case-support.ts';
import { notifyCareDone, notifyCareLinkFirstUse, notifyCareReverted } from './care-notifications.ts';
import { purgePhotoOfRevertedAction } from './care-photo-revert.ts';
import { purgeObjects } from './media-use-cases.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const OCCURRENCE_UNIQUE = { pgConstraint: 'care_log_entries_occurrence', sqliteMessage: CARE_LOG_UNIQUE_SQLITE_MESSAGE } as const;
const DAY_MS = 86_400_000;

/** Gancho de la capa HTTP tras resolver un token válido (límite por token, REQ-ENL15-007); puede lanzar el 429. Recibe el hash, nunca el token. */
export type AfterToken = (tokenHash: string) => void;

function objectInput(raw: unknown, allowed: readonly string[]): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw invalidField('body');
  for (const key of Object.keys(raw)) if (!allowed.includes(key)) throw invalidField(key);
  return raw as Record<string, unknown>;
}

async function requireTitularContext(repositories: RepositorySet, userId: string, petId: string, now: string): Promise<{ species: string }> {
  const ctx = await requireCareContext(repositories, userId, petId, now);
  if (!ctx.titular) throw forbidden();
  return ctx.pet;
}

/** Crea el enlace; devuelve `{ link, token, path }` (el token no se vuelve a ver). @implements REQ-ENL15-001, INV-ENL15-003, INV-ENL15-010 */
export class CreateCareLinkUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  execute(actorUserId: string, petId: string, rawInput: unknown, beforeWrite?: AfterAuthorization): Promise<{ link: Record<string, unknown>; token: string; path: string }> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      await lockPet(repositories, petId);
      const now = this.deps.clock.nowIsoTimestamp();
      await requireTitularContext(repositories, actorUserId, petId, now);
      const input = objectInput(rawInput, ['label', 'ttlHours']);
      if (typeof input['label'] !== 'string') throw invalidField('label');
      const label = assertCareLinkLabel(input['label']);
      const ttlHours = input['ttlHours'];
      if (typeof ttlHours !== 'number') throw invalidField('ttlHours');
      assertCareLinkTtl(ttlHours);
      assertCareLinkCapacity({ activeCount: await repositories.careLinks.countActive(petId, now) });
      beforeWrite?.();
      const token = this.deps.tokens.nextConfirmationToken();
      const row: CareLinkRecord = {
        id: this.deps.ids.nextId(),
        petId,
        tokenHash: hashCareLinkToken(token),
        label,
        createdByUserId: actorUserId,
        createdAt: now,
        expiresAt: computeCareLinkExpiry(now, ttlHours),
        revokedAt: null,
        revokedByUserId: null,
        revokeReason: null,
        version: 1,
      };
      await repositories.careLinks.insert(row);
      await recordUsage(repositories, now, 'LINKS_CARE'); // 024 (Bloque M, T4134): contador agregado, best-effort.
      await repositories.careLinkAudit.record({ linkId: row.id, event: 'CREATED', petId, actorUserId, occurredAt: now, expiresAt: row.expiresAt, revokeReason: null });
      return { link: presentCareLink(row, now), token, path: `/c/#${token}` };
    });
  }
}

/** Lista los enlaces de la mascota (activos y los vencidos o revocados de los últimos 30 días), sin token ni hash. @implements REQ-ENL15-008 */
export class ListCareLinksUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  execute(actorUserId: string, petId: string): Promise<Array<Record<string, unknown>>> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const now = this.deps.clock.nowIsoTimestamp();
      await requireTitularContext(repositories, actorUserId, petId, now);
      const horizon = Date.parse(now) - CARE_LINK_AUDIT_VISIBLE_DAYS * DAY_MS;
      const rows = (await repositories.careLinks.listByPet(petId)).filter((l) => {
        if (deriveCareLinkState(l, now) === 'ACTIVE') return true;
        return Math.min(Date.parse(l.expiresAt), l.revokedAt === null ? Infinity : Date.parse(l.revokedAt)) >= horizon;
      });
      return rows.reverse().slice(0, 50).map((l) => presentCareLink(l, now));
    });
  }
}

/** Revoca de inmediato (idempotente): cualquier titular; un `linkId` ajeno a la mascota es 404 `ERR-PET-NOT-FOUND`. @implements REQ-ENL15-005, REQ-ENL15-008 */
export class RevokeCareLinkUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  execute(actorUserId: string, petId: string, linkId: string, beforeWrite?: AfterAuthorization): Promise<void> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      await lockPet(repositories, petId);
      const now = this.deps.clock.nowIsoTimestamp();
      await requireTitularContext(repositories, actorUserId, petId, now);
      const link = UUID.test(linkId) ? await repositories.careLinks.findById(petId, linkId) : null;
      if (link === null) throw petNotFound();
      beforeWrite?.();
      const revocation = { revokedAt: now, revokedByUserId: actorUserId, reason: 'OWNER' } as const;
      if (await repositories.careLinks.revoke(petId, linkId, revocation)) await recordRevoked(repositories, [link], revocation);
    });
  }
}

/** Entrada de elegibilidad de una rutina: la v1 rige desde su `startDate` (R-2; una rutina que empieza más adelante es FUTURE_EFFECTIVE); las versiones, desde su `effectiveFrom`. */
function linkRoutineInput(r: CareRoutineRecord): LinkRoutineInput {
  return { kind: r.kind, doseAmount: r.doseAmount, doseUnit: r.doseUnit, effectiveFrom: r.supersedesRoutineId === null ? r.startDate : bogotaCivilDate(r.effectiveFrom), endDate: r.endDate, supersedesRoutineId: r.supersedesRoutineId, versionCreatedAt: r.createdAt };
}

/** `CareLinkRoutineOptIn` 0.4.0 (D3 = A): `eligible` e `ineligibleReason` salen de la elegibilidad del dominio con el reloj del servidor; `ineligibleReason = null` si es elegible. */
function presentOptIn(routine: CareRoutineRecord, enabledAt: string | null, species: string, now: string): Record<string, unknown> {
  const verdict = checkMedicationRoutineForLink({
    routine: linkRoutineInput(routine),
    optedIn: enabledAt !== null,
    now,
    speciesGroup: speciesToDoseGroup(species),
  });
  return { routineId: routine.id, enabled: enabledAt !== null, enabledAt, eligible: verdict.eligible, ineligibleReason: verdict.eligible ? null : verdict.reason };
}

/** Una fila por rutina `MEDICATION` activa de la mascota; sin opt-in, `enabled = false` (MAG-Q1 = A). @implements MAG-E-01 */
export class ListCareLinkRoutineOptInsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  execute(actorUserId: string, petId: string): Promise<Array<Record<string, unknown>>> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const now = this.deps.clock.nowIsoTimestamp();
      const pet = await requireTitularContext(repositories, actorUserId, petId, now);
      const enabled = new Map((await repositories.careLinkOptIns.listByPet(petId)).map((o) => [o.routineId, o.enabledAt] as const));
      return (await repositories.careRoutines.listByPet(petId)).filter((r) => r.active && r.kind === 'MEDICATION').map((r) => presentOptIn(r, enabled.get(r.id) ?? null, pet.species, now));
    });
  }
}

/** Habilita o deshabilita (idempotente) una rutina `MEDICATION` activa; otra clase es 422 y una rutina ajena o inactiva, 404. @implements MAG-E-01 */
export class SetCareLinkRoutineOptInUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  execute(actorUserId: string, petId: string, routineId: string, rawInput: unknown, beforeWrite?: AfterAuthorization): Promise<Record<string, unknown>> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      await lockPet(repositories, petId);
      const now = this.deps.clock.nowIsoTimestamp();
      const pet = await requireTitularContext(repositories, actorUserId, petId, now);
      const routine = UUID.test(routineId) ? await repositories.careRoutines.findById(petId, routineId) : null;
      if (routine === null || !routine.active) throw petNotFound();
      const input = objectInput(rawInput, ['enabled']);
      if (typeof input['enabled'] !== 'boolean') throw invalidField('enabled');
      if (routine.kind !== 'MEDICATION') throw invalidField('routineId');
      if (input['enabled']) {
        // La elegibilidad real manda: una rutina no elegible no se puede activar (mismo 422 que otra clase de rutina).
        const verdict = presentOptIn(routine, null, pet.species, now);
        if (verdict['ineligibleReason'] !== null && verdict['ineligibleReason'] !== 'NOT_OPTED_IN') throw invalidField('routineId');
      }
      beforeWrite?.();
      if (input['enabled']) {
        await repositories.careLinkOptIns.enable({ routineId, enabledByUserId: actorUserId, enabledAt: now });
        return presentOptIn(routine, (await repositories.careLinkOptIns.find(routineId))?.enabledAt ?? now, pet.species, now);
      }
      await repositories.careLinkOptIns.disable(routineId);
      return presentOptIn(routine, null, pet.species, now);
    });
  }
}

/** Resuelve el enlace ACTIVO por el hash del token del cuerpo: cualquier fallo es el MISMO 404 (INV-ENL15-006). El hash y la consulta se hacen siempre. */
export async function resolveLink(repositories: RepositorySet, token: unknown, now: string): Promise<{ link: CareLinkRecord; tokenHash: string }> {
  const tokenHash = hashCareLinkToken(token);
  return { link: resolveActiveCareLink(await repositories.careLinks.findByTokenHash(tokenHash), now), tokenHash };
}

/** Resuelve, bloquea la mascota y vuelve a validar el token bajo el bloqueo (registro y revocación se serializan, EDGE-015-046). */
export async function resolveLocked(repositories: RepositorySet, token: unknown, now: string): Promise<{ link: CareLinkRecord; tokenHash: string; petId: string }> {
  const first = await resolveLink(repositories, token, now);
  await lockPet(repositories, first.link.petId);
  const again = await resolveLink(repositories, token, now);
  return { ...again, petId: again.link.petId };
}

/** Lectura sin candado global (S-1 de T2059): sin soporte en la unidad de trabajo, una transacción ordinaria. */
export function readOnly<T>(deps: Pick<ApplicationDeps, 'uow'>, work: (r: RepositorySet) => Promise<T>): Promise<T> {
  return deps.uow.runReadOnly === undefined ? deps.uow.runInTransaction(work) : deps.uow.runReadOnly(work);
}

/** Resuelve el token SIN tomar el candado: el 404 uniforme de un token inválido no entra a `runInTransaction` (S-1 de T2059). */
export function precheckToken(deps: Pick<ApplicationDeps, 'uow' | 'clock'>, token: unknown): Promise<void> {
  return readOnly(deps, async (repositories) => {
    await resolveLink(repositories, token, deps.clock.nowIsoTimestamp());
  });
}

const toOccurrenceRoutine = (r: CareRoutineRecord): OccurrenceRoutine => r;

/** Rutinas visibles para el enlace: toda categoría salvo `MEDICATION`, que exige opt-in vigente y elegibilidad del dominio (MAG-E-01, MAG-E-02). */
async function visibleRoutines(repositories: RepositorySet, petId: string, species: string, now: string): Promise<CareRoutineRecord[]> {
  const optedIn = new Set((await repositories.careLinkOptIns.listByPet(petId)).map((o) => o.routineId));
  const group = speciesToDoseGroup(species);
  return (await repositories.careRoutines.listByPet(petId)).filter(
    (r) => checkMedicationRoutineForLink({ routine: linkRoutineInput(r), optedIn: optedIn.has(r.id), now, speciesGroup: group }).eligible,
  );
}

const canRevertUntil = (performedAt: string): string => isoFromEpochMs(Date.parse(performedAt) + CARE_LOG_UNDO_MINUTES * MINUTE_MS);

/** Vista mínima sin sesión: rutinas vigentes de hoy, ocurrencias y próxima (REQ-ENL15-002). No consume nada. @implements REQ-ENL15-002, REQ-ENL15-006, INV-ENL15-009 */
export class OpenCareLinkUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  execute(token: unknown): Promise<Record<string, unknown>> {
    return readOnly(this.deps, async (repositories) => {
      const now = this.deps.clock.nowIsoTimestamp();
      const { link } = await resolveLink(repositories, token, now);
      const pet = await repositories.pets.findById(link.petId);
      if (pet === null) throw new DomainError('ERR-ENL15-LINK-NOT-FOUND');
      const all = await visibleRoutines(repositories, link.petId, pet.species, now);
      const date = bogotaCivilDate(now);
      // Solo cuentan los `DONE`: el enlace no ve ni distingue omisiones (Q15-08 = A).
      const entries = (await repositories.careLog.listByPet(link.petId)).filter((e) => e.occurrenceDate === date && e.status === 'DONE');
      const routines = all.filter((r) => r.active && r.effectiveTo === null);
      const occurrences = computeCareOccurrences({ routines: all.map(toOccurrenceRoutine), entries, date, now });
      const byId = new Map(entries.map((e) => [e.id, e] as const));
      const today = occurrences.items.map((o) => {
        const entry = o.logEntry === null ? null : byId.get(o.logEntry.id)!;
        const own = entry !== null && entry.performedByLinkId === link.id;
        return {
          routineId: o.routineId,
          seriesId: o.seriesId,
          date: o.occurrenceDate,
          time: o.occurrenceTime,
          status: o.state === 'DONE' || o.state === 'OVERDUE' ? o.state : 'PENDING',
          loggedBy: entry === null ? null : own ? link.label : CARE_LINK_OTHER_AUTHOR_LABEL,
          loggedAt: entry === null ? null : entry.performedAt,
          entryId: own ? entry.id : null,
          canRevert: own && entry.revertedAt === null && Date.parse(now) - Date.parse(entry.performedAt) <= CARE_LOG_UNDO_MINUTES * MINUTE_MS,
        };
      });
      return {
        petName: pet.name,
        label: link.label,
        expiresAt: link.expiresAt,
        routines: routines.slice(0, 20).map((r) => ({ routineId: r.id, seriesId: r.seriesId, title: r.title, kind: r.kind, dose: r.doseAmount, unit: r.doseUnit, times: [...r.timesOfDay], instructions: r.instructions })),
        today,
        next: nextCareLinkOccurrence({ routines: routines.map(toOccurrenceRoutine), entriesToday: entries, now }),
      };
    });
  }
}

/** Marca `DONE` una ocurrencia desde el enlace. Mismo enlace y misma ocurrencia: 200 con la fila propia; otro autor: 409 con autoría genérica. @implements REQ-ENL15-003, INV-ENL15-009, EDGE-015-045, EDGE-015-046 */
export class LogViaCareLinkUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(token: unknown, rawInput: unknown, afterToken?: AfterToken): Promise<{ entry: Record<string, unknown>; created: boolean }> {
    await precheckToken(this.deps, token);
    return this.deps.uow.runInTransaction(async (repositories) => {
      const now = this.deps.clock.nowIsoTimestamp();
      const { link, tokenHash, petId } = await resolveLocked(repositories, token, now);
      afterToken?.(tokenHash);
      const input = objectInput(rawInput, ['token', 'routineId', 'date', 'time']);
      const { routineId, date, time } = input;
      if (typeof routineId !== 'string' || !UUID.test(routineId)) throw invalidField('routineId');
      if (typeof date !== 'string' || !isIsoCalendarDate(date)) throw invalidField('date');
      if (typeof time !== 'string' || !TIME.test(time)) throw invalidField('time');
      const pet = await repositories.pets.findById(petId);
      if (pet === null) throw new DomainError('ERR-ENL15-LINK-NOT-FOUND');
      const given = await repositories.careRoutines.findById(petId, routineId);
      if (given === null) throw invalidField('routineId');
      const series = (await repositories.careRoutines.listByPet(petId)).filter((r) => r.seriesId === given.seriesId);
      const covering = coveringVersion(series, bogotaInstantMs(date, time));
      if (covering === null || !occursOn(covering, date, time)) throw invalidField('time');
      const { late } = assertLogWindow({ occurrenceDate: date, occurrenceTime: time, status: 'DONE', now });
      const [eligible] = await visibleRoutines(repositories, petId, pet.species, now).then((rows) => rows.filter((r) => r.id === covering.id));
      assertLinkCanLog({ kind: covering.kind, status: 'DONE', late, eligible: eligible !== undefined });
      const existing = await repositories.careLog.findActiveByOccurrence(covering.seriesId, date, time);
      const present = (row: CareLogRecord, created: boolean) => ({ entry: { entryId: row.id, loggedBy: link.label, loggedAt: row.performedAt, canRevertUntil: canRevertUntil(row.performedAt) }, created });
      if (existing !== null) {
        if (existing.performedByLinkId === link.id && existing.status === 'DONE') return present(existing, false);
        // INV-ENL15-009: lo único que el 409 revela es la autoría genérica, la hora y el estado.
        throw Object.assign(new DomainError('ERR-CAR12-ALREADY-LOGGED'), { existing: { performedByDisplayName: CARE_LINK_OTHER_AUTHOR_LABEL, performedAt: existing.performedAt, status: existing.status } });
      }
      const row: CareLogRecord = {
        id: this.deps.ids.nextId(),
        petId,
        routineId: covering.id,
        seriesId: covering.seriesId,
        occurrenceDate: date,
        occurrenceTime: time,
        status: 'DONE',
        note: null,
        late,
        performedByUserId: null,
        performedByLinkId: link.id,
        performedByLabel: link.label,
        revertedByLinkId: null,
        performedAt: now,
        doseAmountAtTime: covering.doseAmount,
        doseUnitAtTime: covering.doseUnit,
        revertedAt: null,
        revertedByUserId: null,
        revertReason: null,
      };
      const firstUse = !(await repositories.careLog.listByPet(petId)).some((e) => e.performedByLinkId === link.id);
      try {
        await repositories.careLog.insert(row);
      } catch (error) {
        if (isUniqueViolationOf(error, OCCURRENCE_UNIQUE)) throw new DomainError('ERR-CAR12-ALREADY-LOGGED');
        throw error;
      }
      // 016 REQ-EMI16-003 (Q16-08 = B, Q16-10 = B): aviso genérico con la etiqueta constante «Cuidador temporal»; sin id, token ni hash del enlace.
      await notifyCareDone(this.deps, repositories, { petId, routine: covering, entry: row, actor: { userId: null }, now });
      if (firstUse) await notifyCareLinkFirstUse(this.deps, repositories, { petId, linkId: link.id, createdByUserId: link.createdByUserId, now });
      return present(row, true);
    });
  }
}

/** Deshace un registro PROPIO dentro de la ventana; ajeno o inexistente es el 404 uniforme; ya deshecho es 204. En `MEDICATION` exige `confirmNotGiven = true`. @implements REQ-ENL15-003, MAG-E-03, EDGE-015-049 */
export class RevertViaCareLinkUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(token: unknown, rawInput: unknown, afterToken?: AfterToken): Promise<void> {
    await precheckToken(this.deps, token);
    const photoKeys: string[] = [];
    await this.deps.uow.runInTransaction(async (repositories) => {
      const now = this.deps.clock.nowIsoTimestamp();
      const { link, tokenHash, petId } = await resolveLocked(repositories, token, now);
      afterToken?.(tokenHash);
      const input = objectInput(rawInput, ['token', 'entryId', 'confirmNotGiven']);
      const { entryId, confirmNotGiven } = input;
      if (typeof entryId !== 'string' || !UUID.test(entryId)) throw invalidField('entryId');
      if (confirmNotGiven !== undefined && typeof confirmNotGiven !== 'boolean') throw invalidField('confirmNotGiven');
      const entry = await repositories.careLog.findById(petId, entryId);
      if (entry === null) throw new DomainError('ERR-ENL15-LINK-NOT-FOUND');
      const actor: LinkActor = linkActor(link.id, link.label);
      const decision = assertActorCanRevert({ actor, entry: { performedByLinkId: entry.performedByLinkId ?? null, performedAt: entry.performedAt, revertedAt: entry.revertedAt }, now });
      if (decision.action === 'ALREADY_REVERTED') return;
      const routine = await repositories.careRoutines.findById(petId, entry.routineId);
      assertLinkRevertMedication({ linkId: link.id, entry: { kind: routine?.kind ?? 'OTHER' }, now, confirmNotGiven: confirmNotGiven === true });
      await repositories.careLog.update({ ...entry, revertedAt: now, revertedByUserId: null, revertReason: null, revertedByLinkId: link.id });
      photoKeys.push(...(await purgePhotoOfRevertedAction(repositories, entry.id, now))); // 023 I (MEDIA-2): deshacer purga la foto (fila + cola) en esta misma transaccion
      await notifyCareReverted(this.deps, repositories, { petId, entry, actor: { userId: null }, now }); // 016 REQ-EMI16-003
    });
    if (photoKeys.length > 0) await purgeObjects(this.deps, photoKeys);
  }
}
