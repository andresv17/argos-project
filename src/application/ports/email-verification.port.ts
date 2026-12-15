/**
 * Puerto de persistencia de `email_verification_tokens` (feature 023, Bloque F, T3810; D23-19, REQ-AUT23-010). Solo hashes: SHA-256 del token y HMAC del correo que se verifica (si el correo local cambia, el token ya no sirve).
 * Un token vigente por cuenta: emitir uno nuevo deja los anteriores consumidos.
 *
 * @implements REQ-AUT23-010, INV-023-003
 */
export interface EmailVerificationRecord {
  readonly id: string;
  readonly userId: string;
  readonly emailHash: string;
  /** Version de la clave HMAC que firmo `emailHash` (C-4). */
  readonly emailHashVersion: number;
  readonly tokenHash: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consumedAt: string | null;
}

export interface EmailVerificationRepositoryPort {
  insert(record: EmailVerificationRecord): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<EmailVerificationRecord | null>;
  /** Marca como consumidos los tokens sin consumir de la cuenta (rotacion al reenviar o al cambiar el correo); devuelve cuantos. */
  invalidateForUser(userId: string, now: string): Promise<number>;
  /** Rotacion de la clave (C-4): consume los tokens sin consumir firmados con otra version; devuelve cuantos. */
  /** 024 (T4174): `keepVersion` conserva tambien los tokens firmados con la `_PREV` durante la transicion. */
  retireOtherKeyVersions(currentVersion: number, now: string, keepVersion?: number): Promise<number>;
  /** Compare-and-set de un solo uso: sin consumir y vigente -> consumido; `false` si ya no estaba vigente. */
  consume(id: string, now: string): Promise<boolean>;
  /** La cuenta tiene o tuvo algun token emitido (se registro con la verificacion activa). */
  hasAny(userId: string): Promise<boolean>;
  /** Retencion: borra los consumidos o vencidos con `createdAt <= cutoff`, como mucho `limit`, y NUNCA los de una cuenta aun PENDING (H-10: asi `hasAny` no se vacia mientras la solicitud pueda aprobarse; al purgarse la cuenta PENDING caen por la FK); devuelve cuantos. */
  purgeBefore(cutoff: string, limit: number): Promise<number>;
  /** `createdAt` del token MAS RECIENTE de la cuenta (consumido o no), o `null` si nunca se emitio uno; base del enfriamiento por cuenta de `requestOwnEmailVerification` (lectura aditiva, account-email-verification 0.1.0). */
  latestCreatedAt(userId: string): Promise<string | null>;
}
