/**
 * Auditoría de los casos de uso mutadores (REQ-AUD-001, INV-AUD-001, SC-012, INV-ARCH-005).
 * Regla de filas: una por operación del usuario sobre la entidad raíz; las entidades hijas o en cascada no generan fila
 * propia. Única excepción: cada asignación podada genera una fila UNASSIGN/PET_ASSIGNMENT.
 * Los hashes son SHA-256 sin clave de la vista pública canónica (dominio); `null` en creación (anterior) y borrado (nuevo).
 * Todas las funciones reciben el `RepositorySet` de la transacción en curso: sin transacción propia, la fila y la
 * mutación confirman o se revierten juntas. El reloj y los ids salen de los puertos (INV-ARCH-001, INV-ARCH-002).
 *
 * @implements REQ-AUD-001, INV-AUD-001, SC-012, INV-ARCH-001, INV-ARCH-002, INV-ARCH-005
 */

import { stateHash } from '../../domain/audit/state-hash.ts';
import { toCanonicalView } from '../../domain/audit/canonical-view.ts';
import { canonicalJson } from '../../domain/audit/canonical-json.ts';
import type { AuditEntityType, AuditMutationType } from '../../generated/v31/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { RecordModule } from '../../domain/records/record-invariants.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export interface AuditChange {
  readonly executorUserId: string;
  readonly mutationType: AuditMutationType;
  readonly entityType: AuditEntityType;
  readonly entityId: string;
  /** Estado de la entidad antes de la mutación; `null` en creación. */
  readonly previous: unknown;
  /** Estado de la entidad después de la mutación; `null` en borrado. */
  readonly next: unknown;
  /** 024 (T3944): huella con HMAC-SHA256 de clave del servidor (no SHA-256 sin clave) para estados de baja de baja entropia; nadie sin la clave puede verificar una identidad contra el hash. */
  readonly keyedHash?: boolean;
}

/** Entidad de auditoría de cada módulo de registros clínicos. */
export const RECORD_ENTITY_TYPE: Readonly<Record<RecordModule, AuditEntityType>> = {
  weights: 'WEIGHT_RECORD',
  bodyMeasurements: 'BODY_MEASUREMENT',
  vaccinations: 'VACCINATION_RECORD',
  dewormings: 'DEWORMING_RECORD',
  medicalVisits: 'APPOINTMENT_RECORD',
  customParameters: 'CUSTOM_PARAMETER',
};

/**
 * Vista de la mascota para los hashes de auditoría: sin `version` (contador de control optimista, EDGE-007-009; cambia en cada edición y no es un dato de la
 * mascota). `lifeStatus` y `deceasedAt` SÍ entran (REQ-AUD-001; la transición Fallecido -> Vivo queda auditada con la fecha anterior, EDGE-007-016).
 * @implements REQ-AUD-001, EDGE-007-016
 */
export function auditPetView<T extends { readonly version?: number | undefined }>(pet: T): Omit<T, 'version'> {
  const { version: _version, ...view } = pet;
  return view;
}

/**
 * 023 (INV-023-001, REQ-AUT23-005): la fecha de nacimiento de la CUENTA no entra en ninguna huella de auditoría (un hash de una fecha de baja entropía se podría revertir por fuerza bruta).
 * Solo aplica a `USER`: `birthDate` de una mascota (REQ-AUD-001) sí se audita. Función pura; no muta la entrada.
 */
function withoutAccountBirthDate(entityType: AuditEntityType, state: unknown): unknown {
  if (entityType !== 'USER' || state === null || typeof state !== 'object' || Array.isArray(state) || !('birthDate' in state)) return state;
  const { birthDate: _birthDate, ...rest } = state as Record<string, unknown>;
  return rest;
}

const hashOf = (deps: ApplicationDeps, change: AuditChange, state: unknown): string =>
  change.keyedHash === true ? deps.auditPseudonym.hmacUserId(canonicalJson(toCanonicalView(state)), deps.auditHmacSecret) : stateHash(state);

/** Añade la fila de auditoría de una mutación exitosa dentro de la transacción en curso. */
export async function recordAudit(deps: ApplicationDeps, repositories: RepositorySet, rawChange: AuditChange): Promise<void> {
  const change: AuditChange = { ...rawChange, previous: withoutAccountBirthDate(rawChange.entityType, rawChange.previous), next: withoutAccountBirthDate(rawChange.entityType, rawChange.next) };
  await deps.auditLog.append(repositories, {
    id: deps.auditIds.nextId(),
    timestamp: deps.clock.nowIsoTimestamp(),
    executorUserId: change.executorUserId,
    mutationType: change.mutationType,
    entityType: change.entityType,
    entityId: change.entityId,
    previousStateHash: change.previous === null ? null : hashOf(deps, change, change.previous),
    newStateHash: change.next === null ? null : hashOf(deps, change, change.next),
  });
}

/** `entityId` determinista de una asignación: HMAC de "<petId>:<householdId>" (sin identificadores en claro). */
export function assignmentAuditId(deps: ApplicationDeps, petId: string, householdId: string): string {
  return deps.auditPseudonym.hmacUserId(`${petId}:${householdId}`, deps.auditHmacSecret);
}

/** Fila UNASSIGN de una asignación retirada (poda por transferencia, baja o salida de un miembro). */
export async function recordAssignmentRemoved(
  deps: ApplicationDeps,
  repositories: RepositorySet,
  executorUserId: string,
  assignment: { readonly petId: string; readonly householdId: string },
): Promise<void> {
  await recordAudit(deps, repositories, {
    executorUserId,
    mutationType: 'UNASSIGN',
    entityType: 'PET_ASSIGNMENT',
    entityId: assignmentAuditId(deps, assignment.petId, assignment.householdId),
    previous: assignment,
    next: null,
  });
}
