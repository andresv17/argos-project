/**
 * Correos propios de la cuenta (Feature 023, Bloque A, E1; contrato `auth-registration` 0.2.0, `SelfEmailsDelta`; REQ-AUT23-011, REQ-AUT23-012): correo local, correo de Google y fuente del principal.
 * Solo para el titular (la vista de sesión, `PATCH /account/profile` y `PUT /account/primary-email`); nunca en perfiles públicos ni en `/admin`. Desde 0.4.0 (E3, D23-24) incluye `birthDateSet` (= `birth_date IS NOT NULL`,
 * derivado de la persistencia, sin columna nueva), lo único de la fecha que se expone. Se emite SIEMPRE (decisión de Neo 2026-12-10, T3819): sin Google `google` es `null`; sin correo local `local` es `null` (cuentas previas, D23-08); `birthDateSet` siempre es booleano.
 *
 * @implements REQ-AUT23-011, REQ-AUT23-012, INV-023-009
 */
import type { SelfEmails } from '../../domain/auth/email-in-use.ts';
import type { AuthIdentityRecord } from '../ports/auth-identity.port.ts';
import type { UserAccount } from '../ports/repositories.port.ts';

export function selfEmailsOf(account: UserAccount, identities: readonly AuthIdentityRecord[]): SelfEmails {
  const googleAddress = identities.find((identity) => identity.provider === 'GOOGLE' && identity.email !== undefined)?.email;
  return {
    primarySource: account.primaryEmailSource ?? 'LOCAL',
    local: account.email === null || account.email === '' ? null : { address: account.email, verified: account.emailVerifiedAt !== undefined },
    google: googleAddress === undefined ? null : { address: googleAddress },
    birthDateSet: account.birthDate !== undefined,
  };
}
