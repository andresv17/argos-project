/**
 * Correos propios de la cuenta (Feature 023, Bloque A, E1; contrato `auth-registration` 0.2.0, `SelfEmailsDelta`; REQ-AUT23-011, REQ-AUT23-012): correo local, correo de Google y fuente del principal.
 * Solo para el titular (la vista de sesión y la respuesta de `PUT /account/primary-email`); nunca en perfiles públicos ni en `/admin`. `undefined` = la cuenta no tiene correo de Google (forma de siempre).
 *
 * @implements REQ-AUT23-011, REQ-AUT23-012, INV-023-009
 */
import type { SelfEmails } from '../../domain/auth/email-in-use.ts';
import type { AuthIdentityRecord } from '../ports/auth-identity.port.ts';
import type { UserAccount } from '../ports/repositories.port.ts';

export function selfEmailsOf(account: UserAccount, identities: readonly AuthIdentityRecord[]): SelfEmails | undefined {
  const googleAddress = identities.find((identity) => identity.provider === 'GOOGLE' && identity.email !== undefined)?.email;
  if (googleAddress === undefined) return undefined;
  return {
    primarySource: account.primaryEmailSource ?? 'LOCAL',
    local: account.email === null || account.email === '' ? null : { address: account.email, verified: account.emailVerifiedAt !== undefined },
    google: { address: googleAddress },
  };
}
