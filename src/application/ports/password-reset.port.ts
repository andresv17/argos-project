/**
 * Puerto de persistencia de `password_reset_tokens` (feature 023, Bloque F, R1, T3738; D23-26, REQ-INV23-012, REQ-INV23-013, INV-023-013). Solo el hash SHA-256 del token; nunca el token ni el correo.
 * Solo el ultimo token de cada cuenta vale: emitir uno nuevo deja consumidos los anteriores (`invalidateForUser`).
 *
 * @implements REQ-INV23-012, REQ-INV23-013, INV-023-013
 */
export interface PasswordResetRecord {
  readonly id: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consumedAt: string | null;
}

export interface PasswordResetRepositoryPort {
  insert(record: PasswordResetRecord): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<PasswordResetRecord | null>;
  /** Marca como consumidos los tokens sin consumir de la cuenta (el nuevo reemplaza al anterior); devuelve cuantos. */
  invalidateForUser(userId: string, now: string): Promise<number>;
  /** Compare-and-set de un solo uso: sin consumir y vigente -> consumido; `false` si ya no estaba vigente (carrera o reuso). */
  consume(id: string, now: string): Promise<boolean>;
  /** Retencion: borra los consumidos o vencidos con `createdAt <= cutoff`, como mucho `limit`; devuelve cuantos. */
  purgeBefore(cutoff: string, limit: number): Promise<number>;
}
