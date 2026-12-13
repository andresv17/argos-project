/**
 * Registro con invitación por correo (feature 023, Bloque F, T3628/T3629; REQ-INV23-006, REQ-INV23-007, REQ-INV23-008, EDGE-023-002, EDGE-023-003). El enlace `/register?invite=<token>` lleva el token; la persona escribe su
 * correo (sin precarga) y el servidor lo compara con el HMAC guardado. Todo fallo es el mismo 404 `ERR-INV23-NOT-FOUND`. El consumo ocurre en la transacción del alta.
 *
 * @implements REQ-INV23-006, REQ-INV23-007, REQ-INV23-008, EDGE-023-002, EDGE-023-003, ERR-INV23-NOT-FOUND, SC-023-006
 */
import { DomainError as DomainErrorV46 } from '../../generated/v46/index.ts';
import { DomainError } from '../../generated/index.ts';
import { linkInvitationContext } from './email-invitation-context.ts';
import { matchesEmailHash } from './invite-key.ts';
import type { EmailInvitationRecord } from '../ports/email-invitation.port.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import { findLiveInvitation } from './email-invitation-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Separa `inviteToken` del cuerpo de registro; un valor que no es texto es 422 (forma). */
export function splitInviteToken(input: unknown): { readonly rest: unknown; readonly token: string | undefined } {
  if (typeof input !== 'object' || input === null || Array.isArray(input) || !Object.hasOwn(input, 'inviteToken')) return { rest: input, token: undefined };
  const { inviteToken, ...rest } = input as Record<string, unknown>;
  if (typeof inviteToken !== 'string' || inviteToken.length === 0 || inviteToken.length > 256) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'inviteToken no es válido.', 'inviteToken');
  return { rest, token: inviteToken };
}

/** Invitación vigente del token cuyo correo coincide con el escrito, o el 404 uniforme. */
export async function requireInvitationFor(deps: ApplicationDeps, r: RepositorySet, token: string, email: string, now: string): Promise<EmailInvitationRecord> {
  const row = await findLiveInvitation(r, token, now);
  if (row === null || !matchesEmailHash(deps, row, email)) throw new DomainErrorV46('ERR-INV23-NOT-FOUND');
  return row;
}

/** Al APROBAR la cuenta invitada se crea la invitacion de su contexto (la ventana de 7 dias corre desde ahora, no desde el alta). Sin invitacion consumida o sin contexto no hace nada. */
export async function linkApprovedAccountContext(deps: ApplicationDeps, r: RepositorySet, account: UserAccount, now: string): Promise<void> {
  const invitation = await r.emailInvitations.findByConsumer(account.id);
  if (invitation !== null) await linkInvitationContext(deps, r, invitation, account, now);
}

/** Consume el token (un solo uso) y deja el contexto listo en Solicitudes; si perdió la carrera, 404 y la transacción se revierte. */
export async function consumeInvitationAtSignup(_deps: ApplicationDeps, r: RepositorySet, invitation: EmailInvitationRecord, account: UserAccount, now: string): Promise<void> {
  if (!(await r.emailInvitations.consume(invitation.id, account.id, now))) throw new DomainErrorV46('ERR-INV23-NOT-FOUND');
  // H-05: el contexto (Tipi, cuidador, co-propiedad) NO se enlaza aqui: la cuenta nace PENDING y su ventana de 7 dias corre desde la APROBACION (`linkApprovedAccountContext`).
}

/** Variante por id (alta con Google: el id viaja en el estado del flujo OAuth, nunca el token): vigente y con el correo de Google igual al invitado, o el mismo 404 uniforme (EDGE-023-003). */
export async function requireInvitationById(deps: ApplicationDeps, r: RepositorySet, invitationId: string, email: string, now: string): Promise<EmailInvitationRecord> {
  const row = await r.emailInvitations.findById(invitationId);
  if (row === null || row.status !== 'PENDING' || row.expiresAt <= now || !matchesEmailHash(deps, row, email)) throw new DomainErrorV46('ERR-INV23-NOT-FOUND');
  return row;
}
