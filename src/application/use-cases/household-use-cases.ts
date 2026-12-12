/**
 * Casos de uso de hogares compartidos.
 * Las reglas son las de household-policies (STATE-HOUSE-MEMBERSHIP-001, INV-HOUSE-001..005); aquí se cargan y
 * guardan las membresías en una transacción.
 * - Visibilidad: sin membresía ACTIVE, ERR-HOUSE-NOT-FOUND (INV-HOUSE-004,).
 * - Las invitaciones viven solo en household_invitations (T246, resolución de Neo): household_members no guarda filas
 *   INVITED, y aceptar, rechazar, cancelar y listar leen y escriben ahí; al aceptar nace la membresía ACTIVE con roleOnJoin.
 * - InviteMemberUseCase comprueba primero que el actor sea gestor (OWNER o ADMIN, requireManager; REQ-HOUSE2-001), después valida la entrada
 *   (el username no se recorta ni se normaliza al guardar; la búsqueda del invitado y la invitación abierta comparan por LOWER, REQ-LOG-002), aplica el límite de frecuencia y responde siempre 202 {received:true} (REQ-HOUSE2-001).
 * - ListMyHouseholdsUseCase ordena por createdAt del hogar y luego id (la spec no fija el orden).
 *
 * - ChangeMemberRoleUseCase y TransferHouseholdOwnershipUseCase (T246) guardan solo las filas que cambian; la transferencia
 *   también actualiza el propietario del hogar. REMOVE y LEAVE podan las asignaciones de las mascotas del miembro saliente.
 *
 * - SearchInviteesUseCase (008, #24) autocompleta por prefijo de username: gestor, prefijo válido (>= 3, sin consultar si no), límite de tasa por usuario e IP, y SIEMPRE
 *   la misma secuencia de lecturas (candidatos, miembros, invitaciones) con o sin coincidencias; sin auditoría ni escritura.
 *
 * @implements REQ-HOUSE-001, REQ-HOUSE2-001, REQ-HOUSE2-002, REQ-HOUSE2-003, REQ-HOUSE-003, REQ-HOUSE-004, REQ-HOUSE-005, INV-HOUSE2-001, INV-ARCH-001, INV-ARCH-002, REQ-INV8-001, REQ-INV8-003, REQ-INV8-004, INV-INV8-001, REQ-INV23-002
 */

import { purgeAssistantHistoryOnAccessLoss } from './ai-history-access.ts';
import type { PetProfile } from '../../domain/pet/pet-invariants.ts';
import {
  DomainError,
  validateChangeRoleInput,
  validateTransferHouseholdOwnershipInput,
  type components,
  type Household,
  type UserPublicProfile,
  type InviteMemberInput,
  type ChangeRoleInput,
  type TransferHouseholdOwnershipInput,
} from '../../generated/index.ts';
// 3.1.0 (feature 004): el username de la invitación admite mayúsculas (REQ-LOG-002); el top-level generado sigue en 3.0.0.
import { validateInviteMemberInput, validateInviteeSearchPrefix, type InviteeSearchResult } from '../../generated/v31/index.ts';
import { validateInviteMemberByEmail, type InviteMemberByEmail } from '../../generated/v42/index.ts';
import { emailInviteLabel, isEmailInvite, withNormalizedEmail } from './invite-by-email.ts';
import {
  applyMembershipEvent,
  changeMemberRole,
  assertHouseholdCapacity,
  createHousehold,
  activeMembersInOrder,
  householdPets,
  householdView,
  isOwnerRow,
  type LegacyHouseholdMember,
  inviteMember,
  membershipFromAcceptedInvitation,
  ownerColorTokens,
  requireActiveMembership,
  requireManager,
  requireOwner,
  transferHouseholdOwnership,
} from '../../domain/households/household-policies.ts';
import { splitCreateHouseholdInput } from '../../domain/households/household-pet-ids.ts';
import { INVITEE_SEARCH_MAX_RESULTS, selectInvitees } from '../../domain/households/invitee-search.ts';
import { ipLimitKey } from '../../domain/sharing/ip-limit-key.ts';
import { matchesPetListFilter } from '../../domain/sorting/deterministic-sorter.ts';
import type { InviteeSearchLimiterPort } from '../ports/invitee-search-limiter.port.ts';
import type { InvitationRecord, RepositorySet } from '../ports/repositories.port.ts';
import { assignOwnedPetToHousehold, authorizePetsToAssign } from './assignment-use-cases.ts';
import { PetsLinkRevocation } from '../sharing/pets-link-revocation.ts';
import { notifyHouseholdMemberLeft, notifyInviteAccepted } from './activity-notifications.ts';
import { anonymizeActorNotices, dropNoticesWithoutAccess } from './notification-retention.ts';
import { capCaregiverPetPairs, capCaregiversOfHouseholdOnPet, capMemberOnHouseholdPets, listCaregiverPetsOfHousehold } from './care-photo-access-loss.ts';
import { recordAssignmentRemoved, recordAudit } from './audit-support.ts';
import { runOwnershipTransaction } from './co-ownership-support.ts';
import { notifyHouseholdInvited } from './ownership-notifications.ts';
import { deliverIntegrationInvitation, issueForIntegration, type PendingDelivery } from './email-invitation-use-cases.ts';
import { keepsCard, petListFilterOf, type PetListQuery } from './pet-use-cases.ts';
import {
  assertMatchesSchema,
  buildPetCard,
  publicProfilesById,
  type ApplicationDeps,
  type PetCardView,
} from './use-case-support.ts';

export type HouseholdView = components['schemas']['HouseholdView'];
export type HouseholdMemberView = components['schemas']['HouseholdMemberView'];
/** HouseholdPetsView con las tarjetas de PetCardView (profile como PetProfile, H-108-3). */
export type HouseholdPetsView = Omit<components['schemas']['HouseholdPetsView'], 'pets'> & { pets: PetCardView[] };
export type InvitationView = components['schemas']['InvitationView'];
/** Cuerpo único de la respuesta de invitar, idéntico exista o no el username (REQ-HOUSE2-001). */
export type InviteAccepted = components['schemas']['InviteAccepted'];

/** Valida el cuerpo de PATCH /households/{id}/members/{userId} (ChangeRoleInput). */
export function parseChangeRoleInput(input: unknown): ChangeRoleInput {
  return assertMatchesSchema<ChangeRoleInput>('ChangeRoleInput', validateChangeRoleInput, input);
}

function parseTransferInput(input: unknown): TransferHouseholdOwnershipInput {
  return assertMatchesSchema<TransferHouseholdOwnershipInput>('TransferHouseholdOwnershipInput', validateTransferHouseholdOwnershipInput, input);
}

function parseInviteMemberInput(input: unknown): InviteMemberInput {
  return assertMatchesSchema<InviteMemberInput>('InviteMemberInput', validateInviteMemberInput, input);
}

/**
 * Fila heredada de la 001 proyectada al HouseholdMember 3.0.0.
 * T237 PENDIENTE: OWNER -> ADMIN con isHouseholdOwner; MEMBER -> READER (conservador, sin permisos de escritura);
 * el rol de Cuidador y el rol inicial de la invitación son decisiones de la rebanada 3.
 */
function toMemberDto(row: LegacyHouseholdMember, user: UserPublicProfile): HouseholdMemberView['membership'] {
  const owner = isOwnerRow(row);
  return {
    membershipId: row.membershipId,
    householdId: row.householdId,
    userId: row.userId,
    username: user.username,
    displayName: user.displayName,
    role: owner ? 'ADMIN' : row.role === 'MEMBER' ? 'READER' : (row.role as HouseholdMemberView['membership']['role']),
    isHouseholdOwner: owner,
    status: row.status as HouseholdMemberView['membership']['status'],
    joinedAt: row.joinedAt!,
    firstJoinedAt: row.firstJoinedAt!,
    updatedAt: row.updatedAt,
  };
}

/**
 * Vista del hogar para el actor (lanza ERR-HOUSE-NOT-FOUND sin membresía ACTIVE). members trae solo ACTIVE;
 * pendingInvitations sale de household_invitations (INVITED con usuario) y solo para el propietario o un ADMIN;
 * las invitaciones inertes (username inexistente) nunca se muestran (INV-AUTH-006).
 */
async function viewOf(repositories: RepositorySet, household: Household, memberships: readonly LegacyHouseholdMember[], actorUserId: string): Promise<HouseholdView> {
  const users = await publicProfilesById(repositories, memberships.map((m) => m.userId));
  const view = householdView(household, memberships, users, actorUserId);
  const me = memberships.find((m) => m.householdId === household.id && m.userId === actorUserId && m.status === 'ACTIVE')!;
  const owner = isOwnerRow(me);
  const myRole = owner ? 'ADMIN' : me.role === 'MEMBER' ? 'READER' : (me.role as HouseholdView['myRole']);
  const invited =
    owner || me.role === 'ADMIN'
      ? (await repositories.invitations.listByHousehold(household.id))
          .filter((i) => i.status === 'INVITED' && i.inviteeUserId !== null)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.invitationId.localeCompare(b.invitationId))
      : [];
  return {
    household: view.household,
    myRole,
    isHouseholdOwner: owner,
    members: view.members
      .filter((entry) => entry.membership.status === 'ACTIVE')
      .map((entry) => ({ membership: toMemberDto(entry.membership, entry.user), colorToken: entry.colorToken })),
    pendingInvitations: invited.map((i) => ({
      invitationId: i.invitationId,
      householdId: i.householdId,
      inviteeUsername: i.inviteeUsername,
      roleOnJoin: i.roleOnJoin,
      invitedByUserId: i.invitedByUserId,
      status: 'INVITED' as const,
      createdAt: i.createdAt,
      respondedAt: null,
    })),
  };
}

async function memberView(repositories: RepositorySet, memberships: readonly LegacyHouseholdMember[], row: LegacyHouseholdMember): Promise<HouseholdMemberView> {
  const user = (await publicProfilesById(repositories, [row.userId])).get(row.userId)!;
  return { membership: toMemberDto(row, user), colorToken: ownerColorTokens(memberships, row.householdId).get(row.userId) ?? null };
}

/**
 * Tope de hogares activos (REQ-HOG11-004, INV-HOG11-001): toma el candado del usuario (`SELECT ... FOR UPDATE` en PostgreSQL; SQLite ya serializa con `BEGIN IMMEDIATE`)
 * ANTES de contar, para que dos operaciones concurrentes del mismo usuario no lean el mismo conteo; conteo e inserción van en la misma transacción del llamador.
 * Cuenta solo membresías ACTIVE (EDGE-011-016).
 * @implements REQ-HOG11-004, INV-HOG11-001, SC-011-053, SC-011-054, SC-011-055, SC-011-056, EDGE-011-008, EDGE-011-016
 */
async function requireHouseholdCapacity(deps: ApplicationDeps, repositories: RepositorySet, userId: string): Promise<void> {
  // El máximo lo inyecta la composición desde `app-config.ts` (INV-ARCH-006, INV-ARCH-004); sin él (deps de pruebas de otras features) la guarda no se evalúa.
  const max = deps.maxHouseholdsPerUser;
  if (max === undefined) return;
  await repositories.users.findByIdForUpdate(userId);
  const active = (await repositories.households.listMembershipsOfUsers([userId])).filter((m) => m.status === 'ACTIVE').length;
  assertHouseholdCapacity(active, max);
}

/** @implements REQ-HOUSE-001, REQ-HOG11-004, INV-HOG11-001, EDGE-011-008 */
export class CreateHouseholdUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, body: unknown): Promise<HouseholdView> {
    // 017 (T2333, INV-MPT17-001): `petIds` se valida (422) ANTES de leer repositorios; el resto es el `CreateHouseholdInput` de 004.
    const { rest: input, petIds } = splitCreateHouseholdInput(body);
    return this.deps.uow.runInTransaction(async (repositories) => {
      await requireHouseholdCapacity(this.deps, repositories, userId);
      const { household, ownerMembership } = createHousehold({
        householdId: this.deps.ids.nextId(),
        membershipId: this.deps.ids.nextId(),
        ownerUserId: userId,
        input,
        nowIsoTimestamp: this.deps.clock.nowIsoTimestamp(),
      });
      // TODO O NADA: cada mascota se autoriza (ASSIGN_PET_TO_HOUSEHOLDS, 404/403 uniformes) ANTES de escribir; todo ocurre en esta misma UoW, asi que un fallo posterior revierte hogar, membresia, asignaciones y auditoria.
      const pets = petIds === undefined ? [] : await authorizePetsToAssign(repositories, userId, petIds);
      await repositories.households.insert(household);
      await repositories.households.saveMembership(ownerMembership);
      // 006 (T864, REQ-ESC6-032, D6-09): con el hogar ya insertado, la escena del propietario sin hogar migra a este hogar (sin llamar a la IA ni consumir cuota).
      await this.deps.sceneHooks?.onHouseholdCreated(repositories, { householdId: household.id, ownerUserId: userId, now: this.deps.clock.nowIsoTimestamp() });
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'CREATE', entityType: 'HOUSEHOLD', entityId: household.id, previous: null, next: household });
      for (const pet of pets) await assignOwnedPetToHousehold(this.deps, repositories, userId, pet, household.id);
      return viewOf(repositories, household, [ownerMembership], userId);
    });
  }
}

/**
 * Invitación uniforme (REQ-HOUSE2-001, INV-HOUSE-003, INV-AUTH-006): exista o no el username, y ya sea miembro o ya
 * invitado, la respuesta y el trabajo de almacenamiento son los mismos (202 {received:true}). Un username inexistente
 * deja una invitación inerte (sin usuario) que nadie puede aceptar. La invitación se guarda solo en household_invitations
 * con el `roleOnJoin` de la entrada; household_members no recibe filas INVITED.
 * El límite de frecuencia (INVITE_MAX_PER_WINDOW por INVITE_WINDOW_MINUTES y actor) se aplica después de la
 * autorización y de la validación, y su rechazo (ERR-RATE-LIMITED) es igual para usernames reales e inexistentes.
 * Autorización: OWNER o ADMIN activo pueden invitar (requireManager; MANAGE_HOUSEHOLD_MEMBERS de REQ-RBAC-001).
 * @implements REQ-HOUSE2-001, INV-HOUSE-003, INV-AUTH-006, ERR-RATE-LIMITED
 */
export class InviteMemberUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, householdId: string, input: unknown): Promise<InviteAccepted> {
    if (isEmailInvite(input)) return this.executeByEmail(userId, householdId, input);
    return this.deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      requireManager(memberships, householdId, userId);
      const { username, roleOnJoin } = parseInviteMemberInput(input);
      const now = this.deps.clock.nowIsoTimestamp();
      if (!(await this.deps.rateLimiter.tryConsume(repositories, 'INVITE', userId, now))) throw new DomainError('ERR-RATE-LIMITED');
      const invitee = await repositories.users.findByUsername(username);
      // La política decide si procede (null: usuario inexistente o ya miembro ACTIVE); su fila no se guarda.
      const eligible = inviteMember({ memberships, householdId, actorUserId: userId, invitee, membershipId: this.deps.ids.nextId(), nowIsoTimestamp: now, roleOnJoin }) !== null;
      const pending = await repositories.invitations.findOpen(householdId, username);
      if (pending === null && (invitee === null || eligible)) {
        // El username guardado es el de la cuenta (capitalización original) cuando existe; la búsqueda y el índice abierto son por LOWER (REQ-LOG-002).
        const invitation = this.invitationOf(householdId, invitee?.username ?? username, invitee?.id ?? null, roleOnJoin, userId, now);
        await repositories.invitations.save(invitation);
        await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'CREATE', entityType: 'HOUSEHOLD_INVITATION', entityId: invitation.invitationId, previous: null, next: invitation });
        await notifyHouseholdInvited(this.deps, repositories, invitation, now); // 016 REQ-EMI16-002: aviso genérico al invitado (clase dirigida)
      }
      return { received: true };
    });
  }

  /**
   * Invitación por correo (T2815, REQ-CLI20-004, INV-020-005): mismo orden y mismo `202` que por username. El correo se resuelve solo con `findVerifiedByEmail`;
   * sin titular verificado, ya miembro o con invitación abierta, la fila deja una invitación inerte con etiqueta genérica (mismas lecturas y escrituras). El correo no se guarda.
   */
  private async executeByEmail(userId: string, householdId: string, input: unknown): Promise<InviteAccepted> {
    let delivery: PendingDelivery | null = null;
    const accepted = await this.deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      requireManager(memberships, householdId, userId);
      const { email, role: roleOnJoin } = assertMatchesSchema<InviteMemberByEmail>('InviteMemberByEmail', validateInviteMemberByEmail, withNormalizedEmail(input));
      const now = this.deps.clock.nowIsoTimestamp();
      if (!(await this.deps.rateLimiter.tryConsume(repositories, 'INVITE', userId, now))) throw new DomainError('ERR-RATE-LIMITED');
      const invitee = await repositories.users.findVerifiedByEmail(email);
      const eligible = invitee !== null && (invitee.accountStatus ?? 'ACTIVE') === 'ACTIVE' && inviteMember({ memberships, householdId, actorUserId: userId, invitee, membershipId: this.deps.ids.nextId(), nowIsoTimestamp: now, roleOnJoin }) !== null;
      const open = (await repositories.invitations.listByHousehold(householdId)).filter((i) => i.status === 'INVITED');
      const real = eligible && !open.some((i) => i.inviteeUserId === invitee.id);
      const id = this.deps.ids.nextId();
      const invitation: InvitationRecord = { invitationId: id, householdId, inviteeUsername: emailInviteLabel(id), inviteeUserId: real ? invitee.id : null, roleOnJoin, invitedByUserId: userId, status: 'INVITED', createdAt: now, respondedAt: null, inviteChannel: 'EMAIL' };
      await repositories.invitations.save(invitation);
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'CREATE', entityType: 'HOUSEHOLD_INVITATION', entityId: invitation.invitationId, previous: null, next: invitation });
      if (real) await notifyHouseholdInvited(this.deps, repositories, invitation, now);
      // 023 F (T3629, REQ-INV23-002): la fila de la invitacion por correo (token solo como hash) se escribe siempre; el correo sale despues de la respuesta solo si el correo no tiene cuenta. El 202 no cambia.
      delivery = await issueForIntegration(this.deps, repositories, { inviterUserId: userId, email, context: { kind: roleOnJoin === 'CAREGIVER' ? 'CAREGIVER' : 'HOUSEHOLD', ref: householdId, role: roleOnJoin }, now });
      return { received: true as const };
    });
    deliverIntegrationInvitation(this.deps, delivery);
    return accepted;
  }

  private invitationOf(householdId: string, username: string, inviteeUserId: string | null, roleOnJoin: InviteMemberInput['roleOnJoin'], invitedByUserId: string, now: string): InvitationRecord {
    return { invitationId: this.deps.ids.nextId(), householdId, inviteeUsername: username, inviteeUserId, roleOnJoin, invitedByUserId, status: 'INVITED', createdAt: now, respondedAt: null, inviteChannel: 'USERNAME' };
  }
}

/**
 * Autocompletado de colaboradores (`searchInvitees`, feature 008 `[GH:#24]`, ADR-008-12). Orden: gestor del hogar (404 sin membresía, 403 sin permiso), prefijo
 * válido (422 sin consultar), límite de tasa, y una única secuencia de lecturas igual con y sin resultados. Solo devuelve `username`; no registra ni audita nada.
 * @implements REQ-EDG10-003, REQ-INV8-001, REQ-INV8-003, REQ-INV8-004, INV-INV8-001, EDGE-008-044, EDGE-008-046, REQ-HOUSE2-001, REQ-RBAC-001
 */
export class SearchInviteesUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly limiter: InviteeSearchLimiterPort) {}

  async execute(userId: string, householdId: string, query: unknown, clientIp: string): Promise<InviteeSearchResult> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      requireManager(memberships, householdId, userId);
      const prefix = assertMatchesSchema<string>('InviteeSearchPrefix', validateInviteeSearchPrefix, query);
      this.limiter.consume(userId, ipLimitKey(clientIp));
      const active = memberships.filter((m) => m.householdId === householdId && m.status === 'ACTIVE');
      const invited = (await repositories.invitations.listByHousehold(householdId)).filter((i) => i.status === 'INVITED');
      const members = await publicProfilesById(repositories, active.map((m) => m.userId));
      const candidates = await repositories.users.searchUsernamesByPrefix(prefix.toLowerCase(), INVITEE_SEARCH_MAX_RESULTS + 1 + active.length + invited.length);
      const excluded = [...[...members.values()].map((u) => u.username), ...invited.map((i) => i.inviteeUsername)];
      const items: InviteeSearchResult['items'] = selectInvitees(candidates, excluded).map((username) => ({ username })) as InviteeSearchResult['items']; // ≤ 5 por selectInvitees
      return { items };
    });
  }
}

/** @implements REQ-HOUSE-003, REQ-HOUSE2-001 */
export class ListMyInvitationsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<InvitationView[]> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const pending = await repositories.invitations.listOpenForUser(userId);
      const inviters = await publicProfilesById(repositories, pending.map((i) => i.invitedByUserId));
      const views: InvitationView[] = [];
      for (const invitation of pending) {
        views.push({
          household: (await repositories.households.findById(invitation.householdId))!,
          invitedBy: inviters.get(invitation.invitedByUserId)!,
          roleOnJoin: invitation.roleOnJoin,
          invitedAt: invitation.createdAt,
        });
      }
      return views;
    });
  }
}

/** @implements REQ-HOUSE-003, REQ-HOUSE2-001, REQ-HOG11-004, INV-HOG11-001, EDGE-011-016 */
export class RespondInvitationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** ACCEPT devuelve la membresía ACTIVE con el roleOnJoin de la invitación (200); DECLINE no devuelve cuerpo (204). Nunca 403 (EDGE-026, EDGE-027). */
  async execute(userId: string, householdId: string, response: 'ACCEPT' | 'DECLINE'): Promise<HouseholdMemberView | 204> {
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const invitation = (await repositories.invitations.listOpenForUser(userId)).find((i) => i.householdId === householdId);
      if (invitation === undefined) throw new DomainError('ERR-HOUSE-INVITATION-NOT-FOUND', undefined, 'householdId');
      if (response === 'DECLINE') {
        const declined: InvitationRecord = { ...invitation, status: 'DECLINED', respondedAt: now };
        await repositories.invitations.save(declined);
        await repositories.notifications.resolveBySource(invitation.invitationId, now); // 016 REQ-EMI16-007
        await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'HOUSEHOLD_INVITATION', entityId: invitation.invitationId, previous: invitation, next: declined });
        return 204 as const;
      }
      // El rechazo por tope lanza antes de tocar la invitación: la transacción revierte y queda OPEN (EDGE-011-016).
      await requireHouseholdCapacity(this.deps, repositories, userId);
      const memberships = await repositories.households.listMemberships(householdId);
      const row = membershipFromAcceptedInvitation({ memberships, invitation, userId, membershipId: this.deps.ids.nextId(), nowIsoTimestamp: now });
      const accepted: InvitationRecord = { ...invitation, status: 'ACCEPTED', respondedAt: now };
      await repositories.invitations.save(accepted);
      await repositories.notifications.resolveBySource(invitation.invitationId, now); // 016 REQ-EMI16-007
      await repositories.households.saveMembership(row);
      // La membresía nace como consecuencia de aceptar: 1 sola fila UPDATE sobre la invitación (REQ-AUD-001).
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'HOUSEHOLD_INVITATION', entityId: invitation.invitationId, previous: invitation, next: accepted });
      // 016 REQ-EMI16-004: a los miembros que ya estaban (quien invitó incluido), nunca a quien acepta.
      await notifyInviteAccepted(this.deps, repositories, { householdId, invitationId: invitation.invitationId, memberIds: memberships.filter((m) => m.status === 'ACTIVE').map((m) => m.userId), actorUserId: userId, now });
      return memberView(repositories, [...memberships, row], row);
    });
  }
}

/** Guarda solo las filas distintas de las originales, con la del propietario nuevo al final (índice único de propietario). */
async function saveChangedRows(repositories: RepositorySet, before: readonly LegacyHouseholdMember[], after: readonly LegacyHouseholdMember[]): Promise<LegacyHouseholdMember[]> {
  const previous = new Map(before.map((m) => [m.membershipId, JSON.stringify(m)]));
  const changed = after.filter((m) => previous.get(m.membershipId) !== JSON.stringify(m)).sort((a, b) => Number(isOwnerRow(a)) - Number(isOwnerRow(b)));
  for (const row of changed) await repositories.households.saveMembership(row);
  return changed;
}

async function endMembership(deps: ApplicationDeps, actorUserId: string, householdId: string, targetUserId: string): Promise<204> {
  return runOwnershipTransaction(deps, async (repositories) => {
    // ENM-005-E §6: si la baja también retira asignaciones, primero los bloqueos de mascota (`pet_id ASC`) y después el candado del hogar (lo toma el disparador de la fila 3).
    const targetPetIds = new Set((await repositories.pets.listByOwners([targetUserId])).map((p) => p.id));
    for (const assignment of [...(await repositories.assignments.listByHousehold(householdId))].sort((a, b) => (a.petId < b.petId ? -1 : 1))) {
      if (targetPetIds.has(assignment.petId)) await repositories.pets.findOwnershipForUpdate(assignment.petId);
    }
    const memberships = await repositories.households.listMemberships(householdId);
    if (actorUserId !== targetUserId && !memberships.some((m) => m.householdId === householdId && m.userId === targetUserId && m.status === 'ACTIVE')) {
      // Sin membresía ACTIVE del destino, la baja puede ser la cancelación de su invitación (vive en household_invitations).
      const invitation = (await repositories.invitations.listOpenForUser(targetUserId)).find((i) => i.householdId === householdId);
      if (invitation !== undefined) {
        requireManager(memberships, householdId, actorUserId);
        const cancelled: InvitationRecord = { ...invitation, status: 'CANCELLED', respondedAt: deps.clock.nowIsoTimestamp() };
        await repositories.invitations.save(cancelled);
        await repositories.notifications.resolveBySource(invitation.invitationId, cancelled.respondedAt as string); // 016 REQ-EMI16-007
        await recordAudit(deps, repositories, { executorUserId: actorUserId, mutationType: 'UPDATE', entityType: 'HOUSEHOLD_INVITATION', entityId: invitation.invitationId, previous: invitation, next: cancelled });
        return 204 as const;
      }
    }
    const assignments = await repositories.assignments.listByHousehold(householdId);
    // H-T245-2: las mascotas del miembro saliente salen del repositorio; la poda quita solo las asignaciones de esas mascotas.
    const pets = await repositories.pets.listByOwners([targetUserId]);
    const result = applyMembershipEvent({
      event: actorUserId === targetUserId ? 'LEAVE' : 'REMOVE',
      memberships,
      assignments,
      pets,
      householdId,
      actorUserId,
      targetUserId,
      nowIsoTimestamp: deps.clock.nowIsoTimestamp(),
    });
    // 006 (T863, REQ-ESC6-030, D6-17): la salida o expulsión retira y purga la imagen vigente y cancela el intento en vuelo; ANTES de la mutación, misma transacción.
    // Un solo evento por causa: subsume la desasignación de las mascotas del miembro (no se invoca onPetUnassigned).
    await deps.sceneHooks?.onMemberRemoved(repositories, { householdId, userId: targetUserId, cause: actorUserId === targetUserId ? 'LEFT' : 'REMOVED', now: deps.clock.nowIsoTimestamp() });
    const changedRows = await saveChangedRows(repositories, memberships, result.memberships);
    for (const row of changedRows) {
      const previous = memberships.find((m) => m.membershipId === row.membershipId)!;
      await recordAudit(deps, repositories, { executorUserId: actorUserId, mutationType: 'UPDATE', entityType: 'HOUSEHOLD_MEMBERSHIP', entityId: row.membershipId, previous, next: row });
    }
    const kept = new Set(result.assignments.map((a) => a.petId));
    for (const assignment of assignments) {
      if (kept.has(assignment.petId)) continue;
      await repositories.assignments.remove(assignment.petId, householdId);
      // ENM-005-E §5.1 fila 1: la mascota deja de estar asignada al hogar; se revocan los `PETS` que la contienen y se borra su fila.
      await PetsLinkRevocation.revokeForPetLeftHousehold(deps, repositories, { petId: assignment.petId, householdId, actorUserId, now: deps.clock.nowIsoTimestamp() });
      // Excepción de REQ-AUD-001: cada asignación podada genera su propia fila UNASSIGN.
      await recordAssignmentRemoved(deps, repositories, actorUserId, assignment);
    }
    // ENM-005-E §5.1 fila 3 (EDGE-012-075): quien deja de ser propietario o ADMIN ACTIVE del hogar pierde sus `PETS` (candado del hogar, sin bloqueos de mascota).
    await PetsLinkRevocation.revokeForCreatorsWithoutHouseholdRole(deps, repositories, { householdId, actorUserId, now: deps.clock.nowIsoTimestamp() });
    // 023 I (ALTA-2 de /rama T3699, REQ-FOT23-003): el miembro que sale pierde el acceso de cuidador a las mascotas del hogar y, en las mascotas retiradas, los CAREGIVER que quedan; sus fotos se acotan a ahora (misma transaccion).
    await capMemberOnHouseholdPets(repositories, targetUserId, assignments.map((a) => a.petId), deps.clock.nowIsoTimestamp());
    for (const assignment of assignments) if (!kept.has(assignment.petId)) await capCaregiversOfHouseholdOnPet(repositories, householdId, assignment.petId, deps.clock.nowIsoTimestamp());
    // 016 REQ-RET16-003 / Q16-16 = B: en esta misma transacción, el miembro que sale pierde los avisos del hogar y de las mascotas que veía por él, los que quedan pierden los de las mascotas que salieron del hogar con él,
    // y su nombre deja de persistirse en los avisos del hogar (ANTES de emitir `MEMBER_LEFT`, cuyo propósito es nombrar a quien sale).
    await dropNoticesWithoutAccess(repositories, { recipientUserIds: [targetUserId, ...result.memberships.filter((m) => m.status === 'ACTIVE').map((m) => m.userId)] });
    await anonymizeActorNotices(repositories, targetUserId, householdId);
    // 022 E1 (D22-20, REQ-IAD22-024): salida o expulsion; quien ya no tiene lectura clinica sobre una mascota pierde su historial del asistente (el que sale y los que quedan, por las mascotas del que sale), misma transaccion.
    await purgeAssistantHistoryOnAccessLoss(deps, repositories, { executorUserId: actorUserId, cause: actorUserId === targetUserId ? 'HOUSEHOLD_EXIT' : 'HOUSEHOLD_REMOVAL', userIds: [targetUserId, ...result.memberships.filter((m) => m.status === 'ACTIVE').map((m) => m.userId)] });
    // 016 REQ-EMI16-004: solo la salida VOLUNTARIA avisa (a los miembros ACTIVE que quedan); la expulsión no emite MEMBER_LEFT.
    const leaverRow = actorUserId === targetUserId ? changedRows.find((row) => row.userId === targetUserId && row.status !== 'ACTIVE') : undefined;
    if (leaverRow !== undefined) await notifyHouseholdMemberLeft(deps, repositories, { householdId, membershipId: leaverRow.membershipId, remainingIds: result.memberships.filter((m) => m.status === 'ACTIVE').map((m) => m.userId), actorUserId, now: deps.clock.nowIsoTimestamp() });
    return 204 as const;
  });
}

/**
 * Un ADMIN o el propietario cambia el rol de un miembro ACTIVE (REQ-HOUSE2-002); guarda solo la fila cambiada.
 * `input` lleva el userId de la ruta y el rol del cuerpo ya validado (parseChangeRoleInput).
 * @implements REQ-HOUSE2-002, INV-HOUSE2-001, STATE-HOUSE-MEMBERSHIP-001
 */
export class ChangeMemberRoleUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actorUserId: string, householdId: string, input: { userId: string; role: ChangeRoleInput['role'] }): Promise<HouseholdMemberView> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      const out = changeMemberRole(memberships, householdId, actorUserId, input.userId, input.role, this.deps.clock.nowIsoTimestamp());
      await saveChangedRows(repositories, memberships, out.memberships);
      // ENM-005-E §5.1 fila 3 (EDGE-012-021): la degradación revoca los `PETS` activos del hogar creados por quien deja de ser ADMIN.
      await PetsLinkRevocation.revokeForCreatorsWithoutHouseholdRole(this.deps, repositories, { householdId, actorUserId, now: this.deps.clock.nowIsoTimestamp() });
      // 023 I (ALTA-2 de /rama T3699, REQ-FOT23-003): quien deja de ser CAREGIVER ACTIVE pierde el acceso de cuidador a las mascotas del hogar; sus fotos se acotan a ahora.
      await capMemberOnHouseholdPets(repositories, input.userId, (await repositories.assignments.listByHousehold(householdId)).map((a) => a.petId), this.deps.clock.nowIsoTimestamp());
      // 022 E1 (orden de Neo, D22-20): el cambio a LECTOR (u otro rol sin lectura clinica) borra, misma transaccion, el historial de las mascotas que el miembro ya no puede leer; las demas no se tocan.
      await purgeAssistantHistoryOnAccessLoss(this.deps, repositories, { executorUserId: actorUserId, cause: 'ROLE_CHANGE', userIds: [input.userId] });
      const row = out.memberships.find((m) => m.userId === input.userId && m.status === 'ACTIVE')!;
      const previous = memberships.find((m) => m.membershipId === row.membershipId)!;
      await recordAudit(this.deps, repositories, { executorUserId: actorUserId, mutationType: 'ROLE_CHANGE', entityType: 'HOUSEHOLD_MEMBERSHIP', entityId: row.membershipId, previous, next: row });
      return memberView(repositories, out.memberships, row);
    });
  }
}

/**
 * El propietario transfiere el hogar a un miembro ACTIVE: el anterior queda ADMIN sin propiedad (INV-HOUSE2-001).
 * Guarda las dos filas cambiadas y el propietario del hogar; responde la vista del hogar para el actor.
 * @implements REQ-HOUSE2-002, INV-HOUSE2-001, STATE-HOUSE-MEMBERSHIP-001
 */
export class TransferHouseholdOwnershipUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actorUserId: string, householdId: string, input: unknown): Promise<HouseholdView> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      requireOwner(memberships, householdId, actorUserId);
      const { targetUserId } = parseTransferInput(input);
      const out = transferHouseholdOwnership(memberships, householdId, actorUserId, targetUserId, this.deps.clock.nowIsoTimestamp());
      await saveChangedRows(repositories, memberships, out.memberships);
      await repositories.households.updateOwner(householdId, out.household.ownerUserId);
      await PetsLinkRevocation.revokeForCreatorsWithoutHouseholdRole(this.deps, repositories, { householdId, actorUserId, now: this.deps.clock.nowIsoTimestamp() }); // el anterior propietario queda ADMIN: conserva sus enlaces (solo revoca quien perdió el rol)
      const previousHousehold = (await repositories.households.findById(householdId))!;
      const household = { ...previousHousehold, ownerUserId: out.household.ownerUserId };
      await recordAudit(this.deps, repositories, { executorUserId: actorUserId, mutationType: 'OWNERSHIP_TRANSFER', entityType: 'HOUSEHOLD', entityId: householdId, previous: previousHousehold, next: household });
      return viewOf(repositories, household, out.memberships, actorUserId);
    });
  }
}

/** El propietario o un ADMIN retira a un miembro (REMOVED) o cancela una invitación (CANCELLED); nadie retira al propietario. @implements REQ-HOUSE-004, REQ-HOUSE2-002 */
export class RemoveMemberUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, householdId: string, targetUserId: string): Promise<204> {
    return endMembership(this.deps, userId, householdId, targetUserId);
  }
}

/**
 * El propietario o un ADMIN cancela una invitación pendiente por su id (INVITED a CANCELLED, STATE-HOUSE-MEMBERSHIP-001).
 * Un actor sin acceso al hogar recibe ERR-HOUSE-NOT-FOUND y un rol sin MANAGE_HOUSEHOLD_MEMBERS recibe 403 (requireManager);
 * una invitación inexistente, de otro hogar o ya resuelta responde ERR-HOUSE-INVITATION-NOT-FOUND (404). Deja 1 fila de auditoría.
 * @implements T311, REQ-HOUSE2-002, STATE-HOUSE-MEMBERSHIP-001, REQ-RBAC-001, INV-ACC2-002, REQ-AUD-001
 */
export class CancelHouseholdInvitationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, householdId: string, invitationId: string): Promise<204> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      requireManager(memberships, householdId, userId);
      const invitation = (await repositories.invitations.listByHousehold(householdId)).find((i) => i.invitationId === invitationId && i.status === 'INVITED');
      if (invitation === undefined) throw new DomainError('ERR-HOUSE-INVITATION-NOT-FOUND', undefined, 'invitationId');
      const cancelled: InvitationRecord = { ...invitation, status: 'CANCELLED', respondedAt: this.deps.clock.nowIsoTimestamp() };
      await repositories.invitations.save(cancelled);
      await repositories.notifications.resolveBySource(invitation.invitationId, cancelled.respondedAt as string); // 016 REQ-EMI16-007
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'HOUSEHOLD_INVITATION', entityId: invitation.invitationId, previous: invitation, next: cancelled });
      return 204 as const;
    });
  }
}

/** Un MEMBER abandona el hogar (LEFT); el OWNER no puede (ERR-HOUSE-OWNER-CANNOT-LEAVE). @implements REQ-HOUSE-004 */
export class LeaveHouseholdUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, householdId: string): Promise<204> {
    return endMembership(this.deps, userId, householdId, userId);
  }
}

/** Solo el OWNER; borra el hogar y sus membresías, no las mascotas. @implements REQ-HOUSE-004 */
export class DeleteHouseholdUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, householdId: string): Promise<204> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const members = await repositories.households.listMemberships(householdId);
      requireOwner(members, householdId, userId);
      const household = (await repositories.households.findById(householdId))!;
      // 006 (T865, REQ-ESC6-029, EDGE-ESC6-022/033): ANTES del DELETE la escena encola sus objetos y la foto del hogar y arrastra la cuota; misma transacción.
      await this.deps.sceneHooks?.onHouseholdDeleting(repositories, { householdId, now: this.deps.clock.nowIsoTimestamp() });
      const caregiverPairs = await listCaregiverPetsOfHousehold(repositories, householdId); // 023 I (H-ORC-FOT-01): ANTES de borrar membresias y asignaciones
      await repositories.households.deleteWithMemberships(householdId);
      await capCaregiverPetPairs(repositories, caregiverPairs, this.deps.clock.nowIsoTimestamp()); // REQ-FOT23-003: las fotos de los cuidadores del hogar caen a ahora si ya no tienen acceso efectivo por otra via
      await dropNoticesWithoutAccess(repositories, { recipientUserIds: members.filter((m) => m.status === 'ACTIVE').map((m) => m.userId) }); // 016 REQ-RET16-003: los avisos con `household_id` caen por la FK; aquí, los de las mascotas que veían por el hogar
      await purgeAssistantHistoryOnAccessLoss(this.deps, repositories, { executorUserId: userId, cause: 'HOUSEHOLD_DELETED', userIds: members.filter((m) => m.status === 'ACTIVE').map((m) => m.userId) }); // 022 E1 (D22-20)
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'DELETE', entityType: 'HOUSEHOLD', entityId: householdId, previous: household, next: null });
      return 204 as const;
    });
  }
}

/** @implements REQ-HOUSE-005, REQ-HOUSE-004 */
export class ListMyHouseholdsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<HouseholdView[]> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const mine = (await repositories.households.listMembershipsOfUsers([userId])).filter((m) => m.status === 'ACTIVE');
      const households: Household[] = [];
      for (const membership of mine) households.push((await repositories.households.findById(membership.householdId))!);
      households.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
      const views: HouseholdView[] = [];
      for (const household of households) {
        views.push(await viewOf(repositories, household, await repositories.households.listMemberships(household.id), userId));
      }
      return views;
    });
  }
}

/** @implements REQ-HOUSE-004 */
export class GetHouseholdUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, householdId: string): Promise<HouseholdView> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      requireActiveMembership(memberships, householdId, userId);
      return viewOf(repositories, (await repositories.households.findById(householdId))!, memberships, userId);
    });
  }
}

/**
 * Mascotas del hogar con el filtro opcional de REQ-PET-005 (`q`, `species`; OpenAPI 2.4.0, DEUDA-UI-FILTRO-001).
 * Lista ESTRICTAMENTE las mascotas asignadas al hogar (pet_assignments, REQ-HOUSE2-004), no las del dueño.
 * La membresía ACTIVE se comprueba antes de filtrar y los colores de dueño salen de todos los miembros ACTIVE,
 * así que el filtro no cambia el color de ninguna tarjeta.
 * @implements REQ-HOUSE-005, REQ-PET-005, REQ-UI-001, INV-HOUSE-004
 */
export class GetHouseholdPetsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, householdId: string, query: PetListQuery = {}): Promise<HouseholdPetsView> {
    const today = this.deps.clock.todayIsoDate();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      const activeIds = activeMembersInOrder(memberships, householdId).map((m) => m.userId);
      const users = await publicProfilesById(repositories, activeIds);
      const assigned = await repositories.assignments.listByHousehold(householdId);
      const assignedPets: PetProfile[] = [];
      for (const assignment of assigned) {
        const pet = await repositories.pets.findById(assignment.petId);
        if (pet !== null) assignedPets.push(pet);
      }
      const actorMemberships = await repositories.households.listMembershipsOfUsers([userId]);
      const allAssignments = [];
      for (const pet of assignedPets) allAssignments.push(...(await repositories.assignments.listByPet(pet.id)));
      const entries = householdPets(householdId, memberships, assignedPets, users, userId, { memberships: actorMemberships, assignments: allAssignments }).filter((entry) =>
        matchesPetListFilter(entry.pet, petListFilterOf(query)),
      );
      const pets = [];
      const avatars = await repositories.pets.findAvatarVersions(entries.map((entry) => entry.pet.id));
      const focuses = await repositories.pets.findAvatarFocuses(entries.map((entry) => entry.pet.id)); // 021 Bloque N
      for (const entry of entries) {
        const card = buildPetCard(entry.pet, entry.owner, entry.myRole, await repositories.records.listForPet(entry.pet.id), today, avatars.get(entry.pet.id) ?? null, focuses.get(entry.pet.id) ?? null);
        if (keepsCard(query, card)) pets.push(card);
      }
      return { household: (await repositories.households.findById(householdId))!, pets };
    });
  }
}
