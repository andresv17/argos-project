/**
 * Puerto de persistencia de `email_invitations` (feature 023, Bloque F, T3626; REQ-INV23-003, REQ-INV23-005, REQ-INV23-010, INV-023-003; contrato `email-invitations` 0.2.0 APPROVED, D23-27).
 * Token: solo su hash SHA-256. Correo: su HMAC (deduplicar, limitar, comparar) y, SOLO mientras la invitacion esta `PENDING`, el correo CIFRADO (AES-256-GCM) en `email_ciphertext` + `email_key_version`.
 * M-3 (trinity): el ciphertext NUNCA forma parte de `EmailInvitationRecord`, ni de `COLUMNS`, ni de ningun `SELECT *`; solo lo leen/escriben los metodos dedicados de abajo. M-2: toda transicion fuera de `PENDING`
 * lo pone a NULL en la MISMA sentencia (los tres adaptadores). El CHECK de la base lo impone por construccion.
 * No hay clave foránea al invitador ni al invitado: la fila sobrevive como `REVOKED`/`CONSUMED`/`EXPIRED` (sin correo) hasta su purga.
 *
 * @implements REQ-INV23-003, REQ-INV23-005, REQ-INV23-010, INV-023-003
 */
import type { EmailInvitationContextKind, EmailInvitationStatus } from '../../domain/invitations/email-invitation.ts';
import type { SealedEmail } from './invite-email-cipher.port.ts';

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
  /** Hogar de la invitación de Tipi o cuidador (sin dato personal). */
  readonly contextRef: string | null;
  /** Rol propuesto en el hogar (`roleOnJoin`) cuando el contexto es Tipi o cuidador. */
  readonly contextRole: string | null;
  readonly createdAt: string;
  readonly lastSentAt: string;
  readonly resendCount: number;
  readonly consumedAt: string | null;
  readonly consumedByUserId: string | null;
}

/** Invitacion PENDING vigente con su correo cifrado: lo unico que el metodo dedicado de lectura devuelve (sin hashes ni token). */
export interface SealedInvitation {
  readonly id: string;
  readonly inviterUserId: string;
  readonly expiresAt: string;
  readonly createdAt: string;
  readonly sealed: SealedEmail;
}

export interface EmailInvitationRepositoryPort {
  /** Inserta la fila; `sealed` es el correo cifrado (solo con `status = PENDING`; `null` = sin ciphertext). */
  insert(record: EmailInvitationRecord, sealed: SealedEmail | null): Promise<void>;
  findById(id: string): Promise<EmailInvitationRecord | null>;
  findByTokenHash(tokenHash: string): Promise<EmailInvitationRecord | null>;
  /**
   * Lectura DEDICADA del ciphertext (M-3): SOLO del invitador dado, `PENDING`, vigente (`expiresAt > now`) y con ciphertext, filtrado en SQL; de la más reciente a la más antigua.
   * Las filas previas a 0.2.0 (sin ciphertext) no aparecen: se curan al reenviar. Nunca devuelve token ni hashes.
   */
  listPendingSealedByInviter(inviterUserId: string, now: string): Promise<SealedInvitation[]>;
  /** Re-cifrado perezoso de la rotacion de clave: solo si sigue `PENDING` y con la version `fromKeyVersion`; devuelve si cambio. */
  rewriteSealed(id: string, fromKeyVersion: number, sealed: SealedEmail): Promise<boolean>;
  /** M-1: las `PENDING` con `expiresAt <= now` pasan a `EXPIRED` y su ciphertext y su version quedan en NULL en la misma sentencia. Devuelve cuántas. */
  expireDue(now: string): Promise<number>;
  /** `PENDING` con `expiresAt > now`: cuenta contra el tope de invitaciones activas. */
  countActiveByInviter(inviterUserId: string, now: string): Promise<number>;
  /** `PENDING` del invitador con ese hash de correo y vigente, o null (evita duplicar). */
  findActiveByInviterAndEmail(inviterUserId: string, emailHash: string, now: string): Promise<EmailInvitationRecord | null>;
  /** Reenvío: sustituye el hash del token (el anterior deja de servir), renueva el vencimiento y suma 1 al contador; con `sealed` vuelve a cifrar el correo (nonce nuevo; cura una fila previa sin ciphertext, I-3). Solo si sigue `PENDING`; devuelve si cambió. */
  rotateToken(id: string, tokenHash: string, expiresAt: string, sentAt: string, sealed: SealedEmail | null): Promise<boolean>;
  /** `PENDING` → `REVOKED` (ciphertext a NULL en la misma sentencia); devuelve si cambió (idempotente). */
  revoke(id: string): Promise<boolean>;
  /** Consumo de un solo uso: `PENDING` y vigente → `CONSUMED` con el invitado (ciphertext a NULL en la misma sentencia); devuelve `false` si ya no estaba vigente (carrera). */
  consume(id: string, consumedByUserId: string, now: string): Promise<boolean>;
  /** Revoca todas las `PENDING` del invitador (cuenta eliminada, EDGE-023-007); devuelve cuántas. */
  revokePendingByInviter(inviterUserId: string): Promise<number>;
  /** «Invitado por X» (REQ-INV23-008): para cada cuenta de `userIds` que consumio una invitacion, el invitador (solo ids; sin correo). */
  listInvitersOfConsumers(userIds: readonly string[]): Promise<ReadonlyArray<{ readonly consumedByUserId: string; readonly inviterUserId: string }>>;
  /** Cuenta que consumio una invitacion (H-05): la fila CONSUMED mas reciente de ese invitado, o null. */
  findByConsumer(consumedByUserId: string): Promise<EmailInvitationRecord | null>;
  /**
   * Supresion de cuenta (C-5): las PENDING del usuario como invitador pasan a REVOKED; `inviter_user_id` de sus filas pasa al seudonimo, `consumed_by_user_id` de las que consumio pasa a NULL y `email_hash` de todas
   * ellas se pone a ceros (64) y su ciphertext a NULL: la fila ya no enlaza a la persona ni a su correo. Devuelve cuantas filas toco.
   */
  anonymizeForUser(userId: string, pseudonym: string): Promise<number>;
  /** Rotacion de la clave (C-4): las PENDING firmadas con otra version pasan a REVOKED (no se pueden recalcular: el correo no se guarda). Devuelve cuantas. */
  /** 024 (T4174): con `keepVersion` (la `_PREV` de la clave de invitaciones) tambien se conservan las PENDING firmadas con esa version durante la transicion. */
  retireOtherKeyVersions(currentVersion: number, keepVersion?: number): Promise<number>;
  /** Retención (H-03): borra, como mucho `limit`, las filas con `expiresAt <= cutoff` (terminales o vencidas; el plazo corre desde el vencimiento, no desde la creación) salvo la invitación consumida por una cuenta aún PENDING (se conserva «Invitado por X» hasta decidir la solicitud); devuelve cuántas. */
  purgeBefore(cutoff: string, limit: number): Promise<number>;
}
