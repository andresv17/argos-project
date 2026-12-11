/**
 * Puerto de persistencia de `email_invitations` (feature 023, Bloque F, T3626; REQ-INV23-003, REQ-INV23-005, REQ-INV23-010, INV-023-003). Solo hashes: el token (SHA-256) y el correo (HMAC) nunca se guardan en claro.
 * No hay clave foránea al invitador ni al invitado: la fila sobrevive como `REVOKED`/`CONSUMED` (sin datos personales) hasta su purga.
 *
 * @implements REQ-INV23-003, REQ-INV23-005, REQ-INV23-010, INV-023-003
 */
import type { EmailInvitationContextKind, EmailInvitationStatus } from '../../domain/invitations/email-invitation.ts';

export interface EmailInvitationRecord {
  readonly id: string;
  readonly inviterUserId: string;
  readonly emailHash: string;
  /** Version de la clave HMAC (`ARGOS_INVITE_HMAC_VERSION`) que firmo `emailHash`; otra version no coincide nunca (C-4). */
  readonly emailHashVersion: number;
  readonly tokenHash: string;
  readonly expiresAt: string;
  readonly status: EmailInvitationStatus;
  readonly contextKind: EmailInvitationContextKind | null;
  /** Hogar de la invitación de Manada o cuidador (sin dato personal). */
  readonly contextRef: string | null;
  /** Rol propuesto en el hogar (`roleOnJoin`) cuando el contexto es Manada o cuidador. */
  readonly contextRole: string | null;
  readonly createdAt: string;
  readonly lastSentAt: string;
  readonly resendCount: number;
  readonly consumedAt: string | null;
  readonly consumedByUserId: string | null;
}

export interface EmailInvitationRepositoryPort {
  insert(record: EmailInvitationRecord): Promise<void>;
  findById(id: string): Promise<EmailInvitationRecord | null>;
  findByTokenHash(tokenHash: string): Promise<EmailInvitationRecord | null>;
  /** Invitaciones del invitador en estado `PENDING` (vencidas incluidas, el llamador las marca), de la más reciente a la más antigua. */
  listPendingByInviter(inviterUserId: string): Promise<EmailInvitationRecord[]>;
  /** `PENDING` con `expiresAt > now`: cuenta contra el tope de invitaciones activas. */
  countActiveByInviter(inviterUserId: string, now: string): Promise<number>;
  /** `PENDING` del invitador con ese hash de correo y vigente, o null (evita duplicar). */
  findActiveByInviterAndEmail(inviterUserId: string, emailHash: string, now: string): Promise<EmailInvitationRecord | null>;
  /** Reenvío: sustituye el hash del token (el anterior deja de servir), renueva el vencimiento y suma 1 al contador. Solo si sigue `PENDING`; devuelve si cambió. */
  rotateToken(id: string, tokenHash: string, expiresAt: string, sentAt: string): Promise<boolean>;
  /** `PENDING` → `REVOKED`; devuelve si cambió (idempotente). */
  revoke(id: string): Promise<boolean>;
  /** Consumo de un solo uso: `PENDING` y vigente → `CONSUMED` con el invitado; devuelve `false` si ya no estaba vigente (carrera). */
  consume(id: string, consumedByUserId: string, now: string): Promise<boolean>;
  /** Revoca todas las `PENDING` del invitador (cuenta eliminada, EDGE-023-007); devuelve cuántas. */
  revokePendingByInviter(inviterUserId: string): Promise<number>;
  /** «Invitado por X» (REQ-INV23-008): para cada cuenta de `userIds` que consumio una invitacion, el invitador (solo ids; sin correo). */
  listInvitersOfConsumers(userIds: readonly string[]): Promise<ReadonlyArray<{ readonly consumedByUserId: string; readonly inviterUserId: string }>>;
  /** Cuenta que consumio una invitacion (H-05): la fila CONSUMED mas reciente de ese invitado, o null. */
  findByConsumer(consumedByUserId: string): Promise<EmailInvitationRecord | null>;
  /**
   * Supresion de cuenta (C-5): las PENDING del usuario como invitador pasan a REVOKED; `inviter_user_id` de sus filas pasa al seudonimo, `consumed_by_user_id` de las que consumio pasa a NULL y `email_hash` de todas
   * ellas se pone a ceros (64): la fila ya no enlaza a la persona ni a su correo. Devuelve cuantas filas toco.
   */
  anonymizeForUser(userId: string, pseudonym: string): Promise<number>;
  /** Rotacion de la clave (C-4): las PENDING firmadas con otra version pasan a REVOKED (no se pueden recalcular: el correo no se guarda). Devuelve cuantas. */
  retireOtherKeyVersions(currentVersion: number): Promise<number>;
  /** Retención (H-03): borra, como mucho `limit`, las filas con `expiresAt <= cutoff` (terminales o vencidas; el plazo corre desde el vencimiento, no desde la creación) salvo la invitación consumida por una cuenta aún PENDING (se conserva «Invitado por X» hasta decidir la solicitud); devuelve cuántas. */
  purgeBefore(cutoff: string, limit: number): Promise<number>;
}
