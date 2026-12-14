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

/** 024 (T4174): la clave LEGADA que paso a `_PREV` al derivar la vigente por HKDF; `null` sin transicion. */
export const previousInviteKeyOf = (deps: KeyDeps): InviteKey | null => deps.inviteHmac?.previous ?? null;

/** HMAC del correo normalizado con la clave vigente. */
export const emailHashOf = (deps: KeyDeps, email: string): string => {
  const key = inviteKeyOf(deps);
  return hashInviteEmail(email, key.secret, key.version);
};

/**
 * La fila esta firmada con la clave vigente o, en la transicion HKDF (024, T4174), con la `_PREV`, y su hash coincide con el correo escrito. Equivale a `hash IN (h_nueva, h_prev)`: la version de la fila dice con cual de las dos
 * se calculo y solo se calcula esa (no se prueba la otra con una version ajena).
 */
export const matchesEmailHash = (deps: KeyDeps, row: { readonly emailHash: string; readonly emailHashVersion: number }, email: string): boolean => {
  const current = inviteKeyOf(deps);
  if (row.emailHashVersion === current.version) return row.emailHash === hashInviteEmail(email, current.secret, current.version);
  const previous = previousInviteKeyOf(deps);
  return previous !== null && row.emailHashVersion === previous.version && row.emailHash === hashInviteEmail(email, previous.secret, previous.version);
};
