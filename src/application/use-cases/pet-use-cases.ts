/**
 * Casos de uso de mascotas. Orden de comprobación: acceso (INV-ACC-001/002, 404 antes que 403), luego
 * esquema y dominio dentro de las funciones de pet-invariants.
 * - UpdatePetUseCase aplica INV-PET-006 con las fechas de todos los registros de la mascota.
 * - DeletePetUseCase borra la mascota y sus 6 colecciones en una sola transacción (REQ-PET-004).
 * - RegisterPet y UpdatePet NO consultan antes por propietario: el microchip es único en todo el sistema y lo impone la restricción
 *   `pets_microchip_global` al guardar; `mapMicrochipViolation` mapea solo esa violación al mismo ERR-PET-MICROCHIP-DUPLICATE para un
 *   duplicado propio o ajeno (REQ-PET4-001, INV-PET4-001).
 * - ListMyPetsUseCase devuelve las mascotas propias y las visibles por asignación a hogares, sin cupo, con el filtro
 *   (REQ-PET2-002) y el orden de REQ-PET-005; fuera de un hogar el colorToken del dueño es null (EDGE-030).
 * - GetPetDashboardUseCase aplica INV-ACC2-001 y devuelve myRole y permissions de la matriz REQ-RBAC-001 (reemplazan canEdit).
 *
 * - UpdatePetUseCase (007): toma `lockPet` como PRIMERA operación (REQ-FAL7-011, EDGE-007-010), exige `If-Match` con la `version` de la ficha (412
 *   ERR-PET-VERSION-CONFLICT si no coincide, sin cambios ni auditoría; EDGE-007-009) y valida `lifeStatus`/`deceasedAt` sobre el estado resultante.
 * - Una mascota `DECEASED` no genera alertas ni cuenta en `alertsSummary`/`globalAlertStatus` y su edad llega hasta `deceasedAt` (REQ-FAL7-004, REQ-FAL7-007).
 *
 * REQ-BIO8-001/002 (008, #21): `UpdatePetUseCase` ya cubre la biografía (acción `EDIT_PET_BASICS`, `If-Match`, recorte y 0..280 en el dominio); la auditoría guarda solo la huella (REQ-AUD-001).
 *
 * @implements SC-017-002, EDGE-017-005, REQ-BIO8-001, REQ-BIO8-002, REQ-BIO8-003, REQ-FAL7-001, REQ-FAL7-002, REQ-FAL7-004, REQ-FAL7-007, REQ-FAL7-008, REQ-FAL7-011, ERR-PET-VERSION-CONFLICT, EDGE-007-009, EDGE-007-010, REQ-PET4-001, INV-PET4-001, REQ-PET2-001, REQ-PET2-002, REQ-PET-001, REQ-PET-002, REQ-PET-003, REQ-PET-004, REQ-PET-005, INV-ACC-001, INV-ACC-002, INV-PET-003, ERR-PET-MICROCHIP-DUPLICATE, ERR-PET-NOT-FOUND, ERR-ACC-FORBIDDEN, INV-ARCH-001, INV-ARCH-002
 */

import { recordUsage } from './usage-recorder.ts';
import { purgeAssistantHistoryOnAccessLoss } from './ai-history-access.ts';
import { revokeCareLinksOfDeceasedPet } from './care-link-support.ts';
import { normalizePetProfile } from '../../domain/pet/pet-invariants.ts';
import { DomainError, type components, type Species } from '../../generated/index.ts';
import { DomainError as DomainErrorV38 } from '../../generated/v38/index.ts';
import type { PetProfile } from '../../domain/pet/pet-invariants.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { can, petPermissionsFor } from '../../domain/access/rbac.ts';
import { ownerTag } from '../../domain/households/household-policies.ts';
import { collectRecordEventDates, computedAgeOf, createPetProfile, updatePetProfile } from '../../domain/pet/pet-invariants.ts';
import { mapMicrochipViolation } from './microchip-violation.ts';
import { assertMicrochipWithinLimit, withDuplicateRecording } from './microchip-rate-limit.ts';
import { computeWeightEvolutionSeries, withOccurredTime, withSymptomFields } from '../../domain/records/record-invariants.ts';
import { matchesPetListFilter, sortHistoricalRecords, sortPetsForListing, type PetListFilter } from '../../domain/sorting/deterministic-sorter.ts';
import { assignOwnedPetToHousehold } from './assignment-use-cases.ts';
import { assertPetNotFrozen } from './co-ownership-support.ts';
import { countChipAttempt, type ChipRequestContext } from './chip-ip-rate-limit.ts';
import { PetsLinkRevocation } from '../sharing/pets-link-revocation.ts';
import { assertMicrochipAvailable } from './chip-uniqueness.ts';
import { auditPetView, recordAudit } from './audit-support.ts';
import { purgeObjects, reinforcePrefix } from './media-use-cases.ts';
import {
  buildPetCard,
  sanitaryAlertViewFor,
  listVisiblePets,
  lockPet,
  publicProfilesById,
  requirePetAction,
  requireReadablePet,
  type ApplicationDeps,
  type PetCardView,
  type PetProfileView,
} from './use-case-support.ts';

/**
 * PetDashboardView del OpenAPI con `profile` tipado como PetProfile: el tipo generado de `profile`
 * ($ref al archivo pet.schema.json completo) incluye una propiedad `$defs` obligatoria (H-108-3).
 */
export type PetDashboardView = Omit<components['schemas']['PetDashboardView'], 'profile'> & { profile: PetProfileView };

/** Filtro del listado de REQ-PET2-002 (parámetro `filter` del OpenAPI). */
export type PetListGroup = 'ALL' | 'CANINE' | 'FELINE' | 'OTHERS' | 'WITH_ALERTS';

export interface PetListQuery {
  readonly q?: string;
  /**
   * Alias heredado de la 001 (especie exacta). T228 PENDIENTE: el contrato 002 solo declara `filter`; `species` se
   * conserva porque el cliente web y las rutas de hogar lo envían hasta T284 y T238.
   */
  readonly species?: Species;
  readonly filter?: PetListGroup;
}

/** Parte del filtro que decide el dominio por mascota (nombre, especie y grupo); WITH_ALERTS necesita la tarjeta. */
export function petListFilterOf(query: PetListQuery): PetListFilter {
  const group = query.filter === undefined || query.filter === 'WITH_ALERTS' ? undefined : query.filter;
  return {
    ...(query.q === undefined ? {} : { q: query.q }),
    ...(query.species === undefined ? {} : { species: query.species }),
    ...(group === undefined ? {} : { group }),
  };
}

/** WITH_ALERTS: solo las tarjetas con alertas sanitarias activas (REQ-PET2-002). */
export function keepsCard(query: PetListQuery, card: Pick<PetCardView, 'alertsSummary'>): boolean {
  return query.filter !== 'WITH_ALERTS' || card.alertsSummary.totalActiveAlerts > 0;
}

/** Hogar base opcional del alta (REQ-HOUSE2-003): ya validado por createPetProfile; aquí solo se lee. */
function baseHouseholdIdOf(input: unknown): string | undefined {
  const value = (input as { readonly baseHouseholdId?: unknown }).baseHouseholdId;
  return typeof value === 'string' ? value : undefined;
}

/** @implements REQ-PET2-001, ERR-PET-MICROCHIP-DUPLICATE, INV-ARCH-001, INV-ARCH-002 */
export class RegisterPetUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown, context: ChipRequestContext = {}): Promise<PetProfileView> {
    // REQ-CHP12-005: TODO intento con `microchipId` cuenta (usuario, IP, global) ANTES de resolver y fuera de la transacción de negocio; el 429 es uniforme.
    await countChipAttempt(this.deps, userId, input, context);
    return withDuplicateRecording(this.deps, userId, () =>
      this.deps.uow.runInTransaction(async (repositories) => {
        const pet = createPetProfile({
          id: this.deps.ids.nextId(),
          ownerUserId: userId,
          input,
          today: this.deps.clock.todayIsoDate(),
          nowIsoTimestamp: this.deps.clock.nowIsoTimestamp(),
        });
        // REQ-PET4-002: chequeo previo del límite de duplicados (429 sin guardar), tras validar la entrada y antes de guardar.
        await assertMicrochipWithinLimit(this.deps, repositories, userId, pet.microchipId !== null);
        // REQ-CHP12-001/006: comprobador ÚNICO de unicidad y reserva (split de error); el índice global queda como red de seguridad ante carreras.
        if (pet.microchipId !== null) await assertMicrochipAvailable(this.deps, repositories, userId, pet.microchipId);
        await mapMicrochipViolation(() => repositories.pets.save(pet));
        await recordUsage(repositories, this.deps.clock.nowIsoTimestamp(), 'PETS_CREATED'); // 024 (Bloque M, T4134): contador agregado, best-effort.
        await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'CREATE', entityType: 'PET', entityId: pet.id, previous: null, next: auditPetView(pet) });
        const baseHouseholdId = baseHouseholdIdOf(input);
        if (baseHouseholdId !== undefined) await assignOwnedPetToHousehold(this.deps, repositories, userId, pet, baseHouseholdId);
        return { ...pet, avatarVersion: null, avatarFocus: null }; // una mascota nueva no tiene avatar
      }),
    );
  }
}

/** @implements REQ-PET2-001, INV-ACC-002, ERR-ACC-FORBIDDEN, ERR-PET-MICROCHIP-DUPLICATE, ERR-PET-NOT-FOUND */
export class UpdatePetUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /**
   * @param ifMatch `version` de la ficha leída por el cliente (cabecera `If-Match`); `null` si la petición no la trajo (EDGE-007-009).
   * Orden: candado de mascota, acceso (404 antes que 403), `If-Match` presente, comparación de la versión BAJO EL CANDADO (distinta: 412 sin cambios ni
   * auditoría), esquema y dominio sobre el estado resultante.
   */
  async execute(userId: string, petId: string, input: unknown, ifMatch: number | null, context: ChipRequestContext = {}): Promise<PetProfileView> {
    await countChipAttempt(this.deps, userId, input, context); // REQ-CHP12-005 (antes de resolver, fuera de la transacción de negocio)
    return withDuplicateRecording(this.deps, userId, () =>
      this.deps.uow.runInTransaction(async (repositories) => {
        await lockPet(repositories, petId); // REQ-FAL7-011, EDGE-007-010: candado de mascota antes de leer la mascota y los registros
        const { pet } = await requirePetAction(repositories, userId, petId, 'EDIT_PET_BASICS');
        if (ifMatch === null) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'Falta la cabecera If-Match con la versión de la ficha.', 'If-Match');
        if ((pet.version ?? 1) !== ifMatch) throw new DomainError('ERR-PET-VERSION-CONFLICT');
        const records = await repositories.records.listForPet(petId);
        const updated = updatePetProfile({
          pet,
          input,
          today: this.deps.clock.todayIsoDate(),
          nowIsoTimestamp: this.deps.clock.nowIsoTimestamp(),
          recordEventDates: collectRecordEventDates(petId, records),
          records,
        });
        // REQ-CHP12-004 (INV-CHP12-005): con una disputa abierta no se marca fallecida la mascota ni se cambia su chip (la reserva conserva el chip anterior).
        const chipChanged = updated.microchipId !== pet.microchipId;
        if (chipChanged || (updated.lifeStatus === 'DECEASED' && pet.lifeStatus !== 'DECEASED')) await assertPetNotFrozen(repositories, petId, this.deps.clock.nowIsoTimestamp());
        // REQ-PET4-002: solo si cambia el microchip (repetir el propio valor no puede violar `pets_microchip_global`).
        await assertMicrochipWithinLimit(this.deps, repositories, userId, updated.microchipId !== null && chipChanged);
        if (updated.microchipId !== null && chipChanged) await assertMicrochipAvailable(this.deps, repositories, userId, updated.microchipId);
        await mapMicrochipViolation(() => repositories.pets.save(updated));
        // 012 annex §10 (RAMA-T1683-02): solo la transición a DECEASED apaga la ficha QR, en esta misma transacción (si el hook lanza, el fallecimiento revierte). Volver a ALIVE no reactiva nada.
        if (updated.lifeStatus === 'DECEASED' && pet.lifeStatus !== 'DECEASED') await this.deps.emergencyLifecycle?.onPetDeceased(petId, repositories, userId);
        // 015 Bloque E (INV-ENL15-007, MAG-E-08): el fallecimiento revoca todos los enlaces temporales de cuidador de la mascota (`PET_DECEASED`), en la misma transacción.
        if (updated.lifeStatus === 'DECEASED' && pet.lifeStatus !== 'DECEASED') await revokeCareLinksOfDeceasedPet(repositories, petId, this.deps.clock.nowIsoTimestamp());
        await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'PET', entityId: petId, previous: auditPetView(pet), next: auditPetView(updated) });
        // `pets.save` no toca el avatar (INV-AVA-001); la respuesta lo refleja leyendo su versión actual.
        return { ...updated, biography: updated.biography ?? null, avatarVersion: (await repositories.pets.findAvatarVersions([petId])).get(petId) ?? null, avatarFocus: (await repositories.pets.findAvatarFocuses([petId])).get(petId) ?? null };
      }),
    );
  }
}

/** @implements REQ-PET-004, INV-ACC-002, ERR-ACC-FORBIDDEN, ERR-PET-NOT-FOUND, INV-ARCH-005 */
/**
 * Baja de la mascota dentro de la transacción en curso (REQ-PET-004, REQ-GCS-004, REQ-ESC6-029): escena, cola de medios, registros, mascota y auditoría `DELETE`. Devuelve las claves de objetos que
 * deben borrarse DESPUÉS del COMMIT. La usan `DeletePetUseCase` y la ejecución de una solicitud `DELETE_PET` aprobada (feature 012, REQ-OWN12-004).
 * @implements REQ-PET-004, INV-PET-005, REQ-GCS-004
 */
export async function deletePetInTransaction(deps: ApplicationDeps, repositories: RepositorySet, executorUserId: string, pet: PetProfile): Promise<string[]> {
  // 006 (T862, REQ-ESC6-029/030): ANTES de borrar, la escena retira su imagen vigente si la mascota consta en ella (misma transacción; si lanza, la baja se revierte).
  await deps.sceneHooks?.onPetRemoved(repositories, { petId: pet.id, cause: 'PET_DELETED', now: deps.clock.nowIsoTimestamp() });
  // ENM-005-E §5.1 (EDGE-012-072): los `PETS` activos que contienen la mascota se revocan ENTEROS ANTES de la cascada: nunca queda un `PETS` activo con cero filas.
  await PetsLinkRevocation.revokeForPetDeleted(deps, repositories, { petId: pet.id, actorUserId: executorUserId, now: deps.clock.nowIsoTimestamp() });
  // REQ-GCS-004: los medios y el avatar vigentes entran en la cola en la MISMA transacción; GCS no participa de ella.
  const keys = await repositories.mediaQueue.enqueueObjectsOfPet(pet.id, deps.clock.nowIsoTimestamp());
  await repositories.records.deleteForPet(pet.id);
  // 022 E1 (D22-20, REQ-IAD22-024): el historial del asistente sobre la mascota se borra EN ESTA transaccion (auditado sin texto) antes de la baja; la FK `ON DELETE CASCADE` es la red de seguridad.
  await purgeAssistantHistoryOnAccessLoss(deps, repositories, { executorUserId, cause: 'PET_DELETED', petIds: [pet.id], force: true });
  await repositories.pets.delete(pet.id);
  await recordAudit(deps, repositories, { executorUserId, mutationType: 'DELETE', entityType: 'PET', entityId: pet.id, previous: auditPetView(pet), next: null });
  return keys;
}

export class DeletePetUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string): Promise<204> {
    const objectKeys = await this.deps.uow.runInTransaction(async (repositories) => {
      await lockPet(repositories, petId); // REQ-BOR-005: candado de mascota antes de cualquier otra lectura
      const { pet } = await requirePetAction(repositories, userId, petId, 'DELETE_PET');
      await assertPetNotFrozen(repositories, petId, this.deps.clock.nowIsoTimestamp()); // REQ-CHP12-004: la disputa abierta congela la baja
      // REQ-OWN12-004 (j): con más de un propietario ACTIVE la baja exige la aprobación conjunta (`POST /pets/{petId}/owner-requests`), nunca la ruta directa.
      if ((await repositories.coOwners.listByPet(petId)).some((row) => row.status === 'ACTIVE')) throw new DomainErrorV38('ERR-OWN12-APPROVAL-PENDING');
      return deletePetInTransaction(this.deps, repositories, userId, pet);
    });
    // Tras el COMMIT: borrado inmediato e idempotente de cada objeto, refuerzo por `list` del prefijo; lo que falle lo reintenta el mantenimiento.
    await purgeObjects(this.deps, objectKeys);
    await reinforcePrefix(this.deps, [petId]);
    return 204;
  }
}

export class ListMyPetsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, query: PetListQuery = {}): Promise<PetCardView[]> {
    const today = this.deps.clock.todayIsoDate();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const filter = petListFilterOf(query);
      const visible = await listVisiblePets(repositories, userId);
      const roleOf = new Map(visible.map((v) => [v.pet.id, v.role]));
      const owners = await publicProfilesById(repositories, visible.map((v) => v.pet.ownerUserId));
      const pets = sortPetsForListing(visible.map((v) => v.pet).filter((pet) => matchesPetListFilter(pet, filter)));
      const avatars = await repositories.pets.findAvatarVersions(pets.map((pet) => pet.id)); // una sola lectura (sin N+1)
      const focuses = await repositories.pets.findAvatarFocuses(pets.map((pet) => pet.id)); // 021 Bloque N: otra lectura, sin N+1
      const cards: PetCardView[] = [];
      for (const pet of pets) {
        const card = buildPetCard(pet, ownerTag(owners.get(pet.ownerUserId)!, null), roleOf.get(pet.id)!, await repositories.records.listForPet(pet.id), today, avatars.get(pet.id) ?? null, focuses.get(pet.id) ?? null);
        if (keepsCard(query, card)) cards.push(card);
      }
      return cards;
    });
  }
}

/** @implements REQ-PET2-003, REQ-PET-003, REQ-PET-002, REQ-RBAC-001, INV-ACC2-001, INV-ACC-001, INV-ACC-002, ERR-PET-NOT-FOUND */
export class GetPetDashboardUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string): Promise<PetDashboardView> {
    const today = this.deps.clock.todayIsoDate();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const { pet, role } = await requireReadablePet(repositories, userId, petId);
      const owner = (await publicProfilesById(repositories, [pet.ownerUserId])).get(pet.ownerUserId)!;
      const records = await repositories.records.listForPet(petId);
      const avatarVersion = (await repositories.pets.findAvatarVersions([petId])).get(petId) ?? null;
      const avatarFocus = (await repositories.pets.findAvatarFocuses([petId])).get(petId) ?? null;
      // 012 (anexo §1) + MIN-01/H-INV-01 (018): las alergias criticas son dato sanitario; sin READ_ALERTS (solo READER) se devuelve [] (esquema APPROVED 0..5) y ni se lee.
      const criticalAllergies = can(role, 'READ_ALERTS') ? await repositories.emergencyCards.findAllergies(petId) : [];
      const deceased = pet.lifeStatus === 'DECEASED';
      const { currentVaccinations, supersededVaccinations, currentDewormings, supersededDewormings, alertsSummary } = sanitaryAlertViewFor(role, deceased, records, today); // AD-17-01: unico helper, neutro sin READ_ALERTS
      return {
        // REQ-BIO8-002: la ficha expone la biografía (null si no hay); la tarjeta del listado, el resumen veterinario y la escena no la llevan.
        profile: { ...normalizePetProfile(pet), biography: pet.biography ?? null, avatarVersion, avatarFocus, criticalAllergies },
        owner: ownerTag(owner, null),
        myRole: role,
        permissions: petPermissionsFor(role),
        computedAge: computedAgeOf(pet, today), // REQ-FAL7-007: hasta deceasedAt si falleció
        alertsSummary,
        weights: computeWeightEvolutionSeries(records.weights),
        bodyMeasurements: sortHistoricalRecords(records.bodyMeasurements),
        // REQ-REC2-002: particion vigentes/reemplazados calculada por el helper unico ANTES de neutralizar (el READER ve el mismo historial, sin alertas).
        vaccinations: currentVaccinations,
        supersededVaccinations,
        dewormings: currentDewormings,
        supersededDewormings,
        medicalVisits: sortHistoricalRecords(records.medicalVisits),
        customParameters: sortHistoricalRecords(records.customParameters).map((c) => withOccurredTime(withSymptomFields(c))),
      };
    });
  }
}
