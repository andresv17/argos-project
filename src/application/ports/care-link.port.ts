/**
 * Puertos de repositorio del enlace temporal de cuidador (Feature 015, Bloque E, GH #90; T2055): `care_links`, `care_link_routine_optins` y `care_link_audit` (migración SQLite 0044 / PostgreSQL 0040).
 * Filas en camelCase, idénticas en memoria, SQLite y PostgreSQL. El estado del enlace es DERIVADO (ADR-015-07): no hay columna de estado, solo `expiresAt` y `revokedAt`; el reloj llega por parámetro (servidor).
 * El token NUNCA se persiste: solo `tokenHash` (SHA-256 hex). La traza de auditoría guarda únicamente `care_links.id` (N-1): ni etiqueta ni derivado de la etiqueta ni token ni hash.
 *
 * @implements REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, REQ-ENL15-009, INV-ENL15-003, ADR-015-07, NFR-015-002, NFR-015-004, MAG-E-01
 */
import type { CareLinkRevokeReason } from '../../domain/care/care-link-lifecycle.ts';

export interface CareLinkRecord {
  readonly id: string;
  readonly petId: string;
  /** SHA-256 hex (64): nunca el token. */
  readonly tokenHash: string;
  /** Texto libre 1..60 que puede ser el nombre de un tercero: solo vive aquí y en la autoría de los registros del enlace; nunca en la traza. */
  readonly label: string;
  /** `null` tras el borrado de la cuenta del creador (FK SET NULL; el enlace se revoca antes con `ACCOUNT_DELETED`). */
  readonly createdByUserId: string | null;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
  readonly revokedByUserId: string | null;
  readonly revokeReason: CareLinkRevokeReason | null;
  readonly version: number;
}

export interface CareLinkRevocation {
  readonly revokedAt: string;
  /** `null` si la revocación es automática (salida del creador, borrado de cuenta, fallecimiento). */
  readonly revokedByUserId: string | null;
  readonly reason: CareLinkRevokeReason;
}

export interface CareLinkRepositoryPort {
  /** La violación del UNIQUE de `token_hash` o de la FK de la mascota lanza la violación del motor. */
  insert(row: CareLinkRecord): Promise<void>;
  /** Solo si el enlace pertenece a la mascota; si no, `null` (404 uniforme). */
  findById(petId: string, id: string): Promise<CareLinkRecord | null>;
  /** Resolución pública por el hash del token (el servidor deriva el estado con su reloj); `null` si no existe. */
  findByTokenHash(tokenHash: string): Promise<CareLinkRecord | null>;
  /** Todos los enlaces (activos, vencidos y revocados aún no purgados) de la mascota, por `createdAt` e `id`. */
  listByPet(petId: string): Promise<CareLinkRecord[]>;
  /** Enlaces ACTIVOS de la mascota (`revokedAt` nulo y `now < expiresAt`): base del tope de 3 bajo el bloqueo por mascota (INV-ENL15-003). */
  countActive(petId: string, now: string): Promise<number>;
  /** Revoca si sigue sin revocar (idempotente): `true` si cambió la fila, `false` si ya estaba revocada o no existe. Sube `version`. */
  revoke(petId: string, id: string, revocation: CareLinkRevocation): Promise<boolean>;
  /** Revoca los enlaces ACTIVOS de la mascota creados por `userId` (salida del creador, EDGE-015-019). Devuelve los enlaces revocados (para la traza). */
  revokeActiveOfCreatorOnPet(petId: string, userId: string, revocation: CareLinkRevocation): Promise<CareLinkRecord[]>;
  /** Revoca TODOS los enlaces ACTIVOS creados por `userId` en cualquier mascota (borrado de cuenta, EDGE-015-023): se llama ANTES de `users.delete` (la FK pondría `created_by_user_id` en NULL). */
  revokeActiveOfCreator(userId: string, revocation: CareLinkRevocation, now: string): Promise<CareLinkRecord[]>;
  /** Revoca todos los enlaces ACTIVOS de la mascota (fallecimiento, `PET_DECEASED`, INV-ENL15-007), en la misma transacción del hook de 007. */
  revokeActiveOfPet(petId: string, revocation: CareLinkRevocation, now: string): Promise<CareLinkRecord[]>;
  /**
   * Identificadores purgables, hasta `limit`: enlaces ya no activos cuyo `min(expiresAt, revokedAt)` es anterior o igual a `cutoff` (= ahora - `CARE_LINK_PURGE_DAYS`, REQ-ENL15-009). Orden estable por `id`.
   * Un enlace purgable nunca está activo (si `cutoff <= now`).
   */
  listPurgeableIds(cutoff: string, limit: number): Promise<string[]>;
  /** Borra los enlaces (la FK deja `performed_by_link_id` y `reverted_by_link_id` en NULL). Devuelve cuántos borró. Se usa DESPUÉS de `careLog.anonymizeLinkAuthorship`, en la misma transacción. */
  deleteByIds(ids: readonly string[]): Promise<number>;
}

/** Opt-in del titular por rutina `MEDICATION` para el enlace (MAG-E-01): sin fila = no habilitada. */
export interface CareLinkRoutineOptInRecord {
  readonly routineId: string;
  readonly enabledByUserId: string | null;
  readonly enabledAt: string;
}

export interface CareLinkRoutineOptInRepositoryPort {
  /** Habilita (idempotente: conserva la fila existente). La FK a la rutina impide habilitar una inexistente; que sea `MEDICATION` lo valida el dominio. */
  enable(row: CareLinkRoutineOptInRecord): Promise<void>;
  /** `true` si había fila; idempotente. */
  disable(routineId: string): Promise<boolean>;
  find(routineId: string): Promise<CareLinkRoutineOptInRecord | null>;
  /** Las filas de las rutinas de la mascota (una consulta; no N+1). */
  listByPet(petId: string): Promise<CareLinkRoutineOptInRecord[]>;
}

export type CareLinkAuditEvent = 'CREATED' | 'REVOKED' | 'EXPIRED';

/** Traza interna del ciclo del enlace (REQ-ENL15-008): solo `care_links.id`, sin etiqueta ni derivado, sin token ni hash. Una fila por (enlace, evento). */
export interface CareLinkAuditRecord {
  readonly linkId: string;
  readonly event: CareLinkAuditEvent;
  readonly petId: string;
  /** Quién (cuenta); `null` en eventos automáticos y tras el borrado de esa cuenta (FK SET NULL). */
  readonly actorUserId: string | null;
  readonly occurredAt: string;
  readonly expiresAt: string | null;
  readonly revokeReason: CareLinkRevokeReason | null;
}

export interface CareLinkAuditRepositoryPort {
  /** Idempotente por (enlace, evento): la segunda escritura no cambia nada. */
  record(row: CareLinkAuditRecord): Promise<void>;
  /** Registra `EXPIRED` (idempotente) de los enlaces sin revocar con `expiresAt <= now` (vencer genera traza; el estado sigue derivado). Devuelve cuántas filas nuevas escribió. */
  recordExpired(now: string): Promise<number>;
  listByLink(linkId: string): Promise<CareLinkAuditRecord[]>;
  /** Retención (`CARE_LINK_AUDIT_RETENTION_DAYS`): borra las filas con `occurredAt` anterior a `before`. Devuelve cuántas borró. */
  purgeBefore(before: string): Promise<number>;
}
