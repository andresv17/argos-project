/**
 * Clave HMAC DEDICADA del correo de las invitaciones y de la verificacion (feature 023, Bloque F, C-4; `ARGOS_INVITE_HMAC_SECRET` y `ARGOS_INVITE_HMAC_VERSION`). La version viaja en cada fila: una fila firmada con otra version
 * nunca coincide (el correo no se guarda y no se puede recalcular), de modo que rotar la clave INVALIDA los hashes pendientes (el mantenimiento retira esas filas). Sin la clave dedicada (pruebas) cae a la de auditoria, version 1.
 *
 * @implements REQ-INV23-010, INV-023-003
 */
import { hashInviteEmail } from '../../domain/invitations/email-invitation.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export interface InviteKey {
  readonly secret: string;
  readonly version: number;
}

type KeyDeps = Partial<Pick<ApplicationDeps, 'inviteHmac' | 'auditHmacSecret'>>;

export const inviteKeyOf = (deps: KeyDeps): InviteKey => deps.inviteHmac ?? { secret: deps.auditHmacSecret ?? '', version: 1 };

/** HMAC del correo normalizado con la clave vigente. */
export const emailHashOf = (deps: KeyDeps, email: string): string => {
  const key = inviteKeyOf(deps);
  return hashInviteEmail(email, key.secret, key.version);
};

/** La fila esta firmada con la clave vigente y su hash coincide con el correo escrito. */
export const matchesEmailHash = (deps: KeyDeps, row: { readonly emailHash: string; readonly emailHashVersion: number }, email: string): boolean =>
  row.emailHashVersion === inviteKeyOf(deps).version && row.emailHash === emailHashOf(deps, email);
