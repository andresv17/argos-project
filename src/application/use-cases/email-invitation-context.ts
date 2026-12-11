/**
 * Enlace del contexto de la invitación por correo con la cuenta recién creada (feature 023, Bloque F, T3629; REQ-INV23-007). Si la invitación venía de invitar a una Manada (o a un cuidador, que es un rol de Manada) o de
 * co-propiedad, al terminar el alta queda una invitación dirigida a la cuenta nueva, lista en «Solicitudes» cuando la cuenta se apruebe. Si el contexto ya no es válido (hogar borrado, invitador sin potestad, mascota con
 * más de un titular que exige aprobación conjunta, etc.) simplemente no se crea nada: la cuenta nace igual y el alta no falla.
 *
 * @implements REQ-INV23-007
 */
import { isPrincipalOfPet } from '../../domain/access/pet-ownership.ts';
import { addMillis } from '../../domain/auth/utc-timestamp.ts';
import { inviteMember } from '../../domain/households/household-policies.ts';
import { assertRoomForCoOwner } from '../../domain/pet/co-ownership.ts';
import { CO_OWNER_INVITE_TTL_DAYS, DAY_MS } from '../../domain/platform/feature-012-limits.ts';
import type { PetCoOwnerRecord } from '../ports/co-ownership.port.ts';
import type { EmailInvitationRecord } from '../ports/email-invitation.port.ts';
import type { InvitationRecord, RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export async function linkInvitationContext(deps: ApplicationDeps, r: RepositorySet, invitation: EmailInvitationRecord, account: UserAccount, now: string): Promise<void> {
  if (invitation.contextRef === null) return;
  if (invitation.contextKind === 'HOUSEHOLD' || invitation.contextKind === 'CAREGIVER') await linkHousehold(deps, r, invitation, account, now);
  else if (invitation.contextKind === 'CO_OWNER') await linkCoOwner(deps, r, invitation, account, now);
}

async function linkHousehold(deps: ApplicationDeps, r: RepositorySet, invitation: EmailInvitationRecord, account: UserAccount, now: string): Promise<void> {
  const householdId = invitation.contextRef!;
  const memberships = await r.households.listMemberships(householdId);
  const roleOnJoin = (invitation.contextRole ?? 'READER') as NonNullable<Parameters<typeof inviteMember>[0]['roleOnJoin']>;
  let eligible = false;
  try {
    eligible = inviteMember({ memberships, householdId, actorUserId: invitation.inviterUserId, invitee: account, membershipId: deps.ids.nextId(), nowIsoTimestamp: now, roleOnJoin }) !== null;
  } catch {
    return; // el invitador ya no gestiona el hogar o el hogar no existe: no se crea nada
  }
  if (!eligible || (await r.invitations.findOpen(householdId, account.username)) !== null) return;
  const row: InvitationRecord = { invitationId: deps.ids.nextId(), householdId, inviteeUsername: account.username, inviteeUserId: account.id, roleOnJoin, invitedByUserId: invitation.inviterUserId, status: 'INVITED', createdAt: now, respondedAt: null, inviteChannel: 'EMAIL' };
  await r.invitations.save(row);
}

async function linkCoOwner(deps: ApplicationDeps, r: RepositorySet, invitation: EmailInvitationRecord, account: UserAccount, now: string): Promise<void> {
  const petId = invitation.contextRef!;
  const state = await r.pets.findOwnershipForUpdate(petId);
  if (state === null || !isPrincipalOfPet(invitation.inviterUserId, state)) return;
  const rows = await r.coOwners.listByPet(petId);
  // Con otro titular ACTIVE la invitación exige aprobación conjunta de todos: no se resuelve sola al registrarse.
  if (rows.some((row) => row.status === 'ACTIVE')) return;
  try {
    assertRoomForCoOwner(rows);
  } catch {
    return;
  }
  const record: PetCoOwnerRecord = {
    id: deps.ids.nextId(),
    petId,
    userId: account.id,
    userPseudonym: null,
    status: 'INVITED',
    invitedByUserId: invitation.inviterUserId,
    invitedAt: now,
    expiresAt: addMillis(now, CO_OWNER_INVITE_TTL_DAYS * DAY_MS),
    joinedAt: null,
    leftAt: null,
    promotionKind: null,
    promotionNoticeAckAt: null,
    version: 1,
  };
  await r.coOwners.insert(record);
}
