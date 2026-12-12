/**
 * Asignación de mascotas a hogares (REQ-HOUSE2-003, SC-017). Solo el Propietario Legal asigna y desasigna
 * (ASSIGN_PET_TO_HOUSEHOLDS = OWNER); quien ve la mascota sin serlo recibe 403 al escribir. Listar (021, #148) es de todo rol con acceso, filtrado a sus Tipis y quien no la ve, 404 (acceso antes que
 * cualquier otra comprobación). El dueño debe ser miembro ACTIVE del hogar destino (INV-HOUSE-004): si nunca lo fue, salió
 * o fue expulsado, 403 ERR-ACC-FORBIDDEN y no se escribe nada. Asignar es idempotente (sin cambio, sin fila). Cada alta o
 * baja efectiva escribe una fila ASSIGN/UNASSIGN con entityId = HMAC de "<petId>:<householdId>" (REQ-AUD-001, T262).
 *
 * @implements REQ-HOUSE2-003, INV-HOUSE-004, INV-OWN2-001, ERR-ACC-FORBIDDEN, ERR-PET-NOT-FOUND, INV-ARCH-001, REQ-FOT23-003
 */

import { purgeAssistantHistoryOnAccessLoss } from './ai-history-access.ts';
import { DomainError, type PetAssignment } from '../../generated/index.ts';
import type { PetAssignmentRecord, RepositorySet } from '../ports/repositories.port.ts';
import { PetsLinkRevocation } from '../sharing/pets-link-revocation.ts';
import { assignmentAuditId, recordAudit } from './audit-support.ts';
import { runOwnershipTransaction } from './co-ownership-support.ts';
import { dropNoticesForUnassignedPet } from './notification-retention.ts';
import { capCaregiversOfHouseholdOnPet } from './care-photo-access-loss.ts';
import { requireActiveMembership } from '../../domain/households/household-policies.ts';
import { parseAssignPetsInput } from '../../domain/households/household-pet-ids.ts';
import { can } from '../../domain/access/rbac.ts';
import { requirePetAction, requireReadablePet, type ApplicationDeps } from './use-case-support.ts';

/**
 * Proyección al contrato de 002 (`assignedByUserId` es texto): tras la supresión de la cuenta de quien asignó (FK `ON DELETE SET NULL`, REQ-OWN12-007, NFR-012-009)
 * la asignación pasa a ser del principal actual, el ancla de compatibilidad.
 */
export const toPetAssignment = (record: PetAssignmentRecord, principalUserId: string): PetAssignment => ({ ...record, assignedByUserId: record.assignedByUserId ?? principalUserId });

/** @implements REQ-HOUSE2-003, INV-OWN2-001, ERR-ACC-FORBIDDEN, ERR-PET-NOT-FOUND */
export class ListPetAssignmentsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string): Promise<PetAssignment[]> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      // 021 (#148 punto 4): leer es de todo rol con acceso a la ficha (404 si no la ve); escribir sigue siendo ASSIGN_PET_TO_HOUSEHOLDS.
      const { pet, role } = await requireReadablePet(repositories, userId, petId);
      const memberHouseholds = new Set((await repositories.households.listMembershipsOfUsers([userId])).filter((m) => m.status === 'ACTIVE').map((m) => m.householdId));
      const all = await repositories.assignments.listByPet(petId);
      // Quien no gestiona asignaciones solo ve los Tipis de los que es miembro ACTIVE: nunca el householdId de un Tipi ajeno.
      const visible = can(role, 'ASSIGN_PET_TO_HOUSEHOLDS')
        ? all
        : all.filter((a) => memberHouseholds.has(a.householdId));
      return visible.map((a) => toPetAssignment(a, pet.ownerUserId));
    });
  }
}

/** @implements REQ-HOUSE2-003, INV-HOUSE-004, SC-017, ERR-ACC-FORBIDDEN, ERR-PET-NOT-FOUND */
export class AssignPetToHouseholdUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string, householdId: string): Promise<PetAssignment> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const { pet } = await requirePetAction(repositories, userId, petId, 'ASSIGN_PET_TO_HOUSEHOLDS');
      return toPetAssignment(await assignOwnedPetToHousehold(this.deps, repositories, userId, pet, householdId), pet.ownerUserId);
    });
  }
}

/**
 * Regla única de alta de asignación (REQ-HOUSE2-003, INV-HOUSE-004): el dueño debe ser miembro ACTIVE del hogar, si no
 * ERR-ACC-FORBIDDEN. Idempotente. La usan la asignación directa y el alta con `baseHouseholdId`, dentro de la misma transacción.
 *
 * @implements REQ-HOUSE2-003, INV-HOUSE-004, ERR-ACC-FORBIDDEN, REQ-AUD-001
 */
export async function assignOwnedPetToHousehold(
  deps: ApplicationDeps,
  repositories: RepositorySet,
  executorUserId: string,
  pet: { readonly id: string; readonly ownerUserId: string },
  householdId: string,
): Promise<PetAssignmentRecord> {
  const petId = pet.id;
  // REQ-OWN12-007: cada propietario asigna SOLO a hogares donde es miembro ACTIVE; la asignación queda a su nombre (`assigned_by_user_id`).
  const ownerIsActive = (await repositories.households.listMembershipsOfUsers([executorUserId])).some(
    (m) => m.householdId === householdId && m.status === 'ACTIVE',
  );
  if (!ownerIsActive) throw new DomainError('ERR-ACC-FORBIDDEN', undefined, 'householdId');
  const existing = (await repositories.assignments.listByPet(petId)).find((a) => a.householdId === householdId);
  if (existing !== undefined) return existing;
  const created: PetAssignmentRecord = { petId, householdId, assignedByUserId: executorUserId, assignedAt: deps.clock.nowIsoTimestamp() };
  await repositories.assignments.save(created);
  await recordAudit(deps, repositories, { executorUserId, mutationType: 'ASSIGN', entityType: 'PET_ASSIGNMENT', entityId: assignmentAuditId(deps, petId, householdId), previous: null, next: created });
  return created;
}

/**
 * 017 (T2333, INV-MPT17-001): autoriza TODAS las mascotas del lote (ASSIGN_PET_TO_HOUSEHOLDS, rol efectivo OWNER) antes de escribir nada. Una mascota que el solicitante no ve da 404
 * ERR-PET-NOT-FOUND y una que ve sin ser titular o co-propietario ACTIVE da 403 ERR-ACC-FORBIDDEN, igual para inexistente y ajena; se corta en la primera que falla (solo lecturas).
 * @implements INV-MPT17-001, REQ-MPT17-003, ERR-ACC-FORBIDDEN, ERR-PET-NOT-FOUND
 */
export async function authorizePetsToAssign(repositories: RepositorySet, userId: string, petIds: readonly string[]): Promise<Array<{ readonly id: string; readonly ownerUserId: string }>> {
  const pets: Array<{ readonly id: string; readonly ownerUserId: string }> = [];
  for (const petId of petIds) pets.push((await requirePetAction(repositories, userId, petId, 'ASSIGN_PET_TO_HOUSEHOLDS')).pet);
  return pets;
}

/**
 * `PUT /households/{householdId}/pet-assignments` (017, T2333): asigna en lote, TODO O NADA y en una sola UoW, mascotas propias a un Tipi del que el solicitante es miembro ACTIVE.
 * Orden: acceso al Tipi (404 ERR-HOUSE-NOT-FOUND uniforme, como el resto de rutas con id de hogar) -> forma del cuerpo (422, sin leer mascotas) -> autorizacion de cada mascota -> escrituras.
 * Idempotente: una asignacion ya vigente no escribe fila ni auditoria. Devuelve las asignaciones del lote en el orden recibido.
 * @implements REQ-MPT17-003, INV-MPT17-001, AD-17-04, ERR-HOUSE-NOT-FOUND, ERR-ACC-FORBIDDEN, ERR-PET-NOT-FOUND, ERR-SCHEMA-VALIDATION-FAILED
 */
export class AssignPetsToHouseholdUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, householdId: string, body: unknown): Promise<PetAssignment[]> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      requireActiveMembership(await repositories.households.listMemberships(householdId), householdId, userId);
      const petIds = parseAssignPetsInput(body);
      const pets = await authorizePetsToAssign(repositories, userId, petIds);
      const assigned: PetAssignment[] = [];
      for (const pet of pets) assigned.push(toPetAssignment(await assignOwnedPetToHousehold(this.deps, repositories, userId, pet, householdId), pet.ownerUserId));
      return assigned;
    });
  }
}

/** @implements REQ-HOUSE2-003, SC-017, ERR-ACC-FORBIDDEN, ERR-PET-NOT-FOUND */
export class UnassignPetFromHouseholdUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string, householdId: string): Promise<204> {
    return runOwnershipTransaction(this.deps, async (repositories) => {
      const { pet } = await requirePetAction(repositories, userId, petId, 'ASSIGN_PET_TO_HOUSEHOLDS');
      await repositories.pets.findOwnershipForUpdate(petId); // ENM-005-E §6 (1): el disparador de la fila 1 toma el bloqueo de la mascota (la autorización precede al FOR UPDATE)
      const existing = (await repositories.assignments.listByPet(petId)).find((a) => a.householdId === householdId);
      // REQ-OWN12-007: cada propietario solo desasigna las asignaciones que hizo; las huérfanas (asignador suprimido) son del principal.
      if (existing !== undefined && (existing.assignedByUserId ?? pet.ownerUserId) !== userId) throw new DomainError('ERR-ACC-FORBIDDEN', undefined, 'householdId');
      if (existing !== undefined) {
        // 006 (T863, REQ-ESC6-030, D6-17): la desasignación retira y purga la imagen vigente y cancela el intento en vuelo, ANTES de quitar la asignación y en la misma transacción.
        await this.deps.sceneHooks?.onPetUnassigned(repositories, { petId, householdId, now: this.deps.clock.nowIsoTimestamp() });
      }
      await repositories.assignments.remove(petId, householdId);
      if (existing !== undefined) {
        // ENM-005-E §5.1 fila 1 (PN-08, E-1): la mascota deja de estar asignada al hogar: se revocan los `PETS` activos del hogar que la contienen y se borra su fila, en esta misma transacción.
        await PetsLinkRevocation.revokeForPetLeftHousehold(this.deps, repositories, { petId, householdId, actorUserId: userId, now: this.deps.clock.nowIsoTimestamp() });
        await dropNoticesForUnassignedPet(repositories, petId, householdId); // 016 REQ-RET16-003: misma transacción
        await capCaregiversOfHouseholdOnPet(repositories, householdId, petId, this.deps.clock.nowIsoTimestamp()); // 023 I (ALTA-2 de /rama T3699, REQ-FOT23-003): los CAREGIVER del hogar pierden el acceso; sus fotos se acotan a ahora
        await purgeAssistantHistoryOnAccessLoss(this.deps, repositories, { executorUserId: userId, cause: 'UNASSIGNED', petIds: [petId] }); // 022 E1 (D22-20): los miembros del hogar sin otra via de acceso pierden su historial
        await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UNASSIGN', entityType: 'PET_ASSIGNMENT', entityId: assignmentAuditId(this.deps, petId, householdId), previous: existing, next: null });
      }
      return 204 as const;
    });
  }
}
