/**
 * Correos propios de la cuenta (Feature 023, Bloque A, E1; contrato `auth-registration` 0.2.0, `SelfEmailsDelta`; REQ-AUT23-011, REQ-AUT23-012): correo local, correo de Google y fuente del principal.
 * Solo para el titular (la vista de sesión, `PATCH /account/profile` y `PUT /account/primary-email`); nunca en perfiles públicos ni en `/admin`. Desde 0.4.0 (E3, D23-24) incluye `birthDateSet` (= `birth_date IS NOT NULL`,
 * derivado de la persistencia, sin columna nueva), lo único de la fecha que se expone. `undefined` = sin correo de Google y sin fecha guardada (forma de siempre; ausente se lee como `birthDateSet` false).
 *
 * @implements REQ-AUT23-011, REQ-AUT23-012, INV-023-009
 */
import type { SelfEmails } from '../../domain/auth/email-in-use.ts';
import type { AuthIdentityRecord } from '../ports/auth-identity.port.ts';
import type { UserAccount } from '../ports/repositories.port.ts';

export function selfEmailsOf(account: UserAccount, identities: readonly AuthIdentityRecord[]): SelfEmails | undefined {
  const googleAddress = identities.find((identity) => identity.provider === 'GOOGLE' && identity.email !== undefined)?.email;
  // Sin Google y sin fecha guardada se conserva la forma de siempre (`emails` ausente = `birthDateSet` false): los esquemas cerrados generados aun no conocen `emails` (compile-contracts sin rama 023).
  if (googleAddress === undefined && account.birthDate === undefined) return undefined;
  return {
    primarySource: account.primaryEmailSource ?? 'LOCAL',
    local: account.email === null || account.email === '' ? null : { address: account.email, verified: account.emailVerifiedAt !== undefined },
    google: googleAddress === undefined ? null : { address: googleAddress },
    birthDateSet: account.birthDate !== undefined,
  };
}
