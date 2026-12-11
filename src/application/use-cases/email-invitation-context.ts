/**
 * Enlace del contexto de la invitación por correo con la cuenta recién creada (feature 023, Bloque F, T3629; REQ-INV23-007). Mientras no existe la integración, no hace nada.
 *
 * @implements REQ-INV23-007
 */
import type { EmailInvitationRecord } from '../ports/email-invitation.port.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export async function linkInvitationContext(_deps: ApplicationDeps, _r: RepositorySet, _invitation: EmailInvitationRecord, _account: UserAccount, _now: string): Promise<void> {
  // T3629 lo completa.
}
