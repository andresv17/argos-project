/**
 * Clasificación de la violación de los índices únicos de correo (Feature 023, REQ-AUT23-009, INV-023-010, EDGE-023-020): `users_email_unique` y `auth_identities_email_unique`. El caso de uso
 * comprueba el correo antes de escribir, pero dos altas simultáneas pueden pasar ambas la comprobación; la base es la última defensa y la violación se traduce a 409 `ERR-AUTH23-EMAIL-IN-USE`.
 * El error del driver nunca se copia al error de dominio.
 *
 * @implements REQ-AUT23-009, INV-023-010, EDGE-023-020, ERR-AUTH23-EMAIL-IN-USE
 */
import { EmailInUseError } from '../../domain/auth/email-in-use.ts';
import { isUniqueViolationOf, type UniqueConstraintName } from './unique-violation.ts';

const EMAIL_INDEXES: readonly UniqueConstraintName[] = [
  { pgConstraint: 'users_email_unique', sqliteMessage: "UNIQUE constraint failed: index 'users_email_unique'" },
  { pgConstraint: 'auth_identities_email_unique', sqliteMessage: "UNIQUE constraint failed: index 'auth_identities_email_unique'" },
];

export const isEmailUniqueViolation = (error: unknown): boolean => EMAIL_INDEXES.some((index) => isUniqueViolationOf(error, index));

/** Ejecuta el guardado y mapea SOLO la violación de los índices únicos de correo a `EmailInUseError`. */
export async function mapEmailViolation<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isEmailUniqueViolation(error)) throw new EmailInUseError();
    throw error;
  }
}
