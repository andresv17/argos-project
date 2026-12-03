/** @implements EDGE-015-011, EDGE-015-012 */
/**
 * Invitaciones enviadas y autocompletado de invitados de co-propiedad (Feature 015, Bloque C, T2033, GH #88): `searchPetCoOwnerInvitees` (solo titulares, mínimo 3 caracteres, hasta 8 `ACTIVE`, tope por minuto,
 * por día y usuario y por día e IP), `listSentCoOwnerInvitations` y `cancelSentCoOwnerInvitation` (fila real `pet_co_owners` y fila uniforme `co_owner_invitation_unresolved`, indistinguibles, `INV-INV15-001`)
 * y `listSentHouseholdInvitations` (Tipi, lectura derivada). El enmascarado por titular (`N2` = A, `C1`) ocurre AQUÍ, antes de serializar: quien no invitó recibe `username: null` y
 * `ownerNotice: "SENT_BY_OTHER_OWNER"`; el texto tecleado ajeno y el `username` real de otro nunca salen del servidor. El `username` va siempre en minúsculas (`C4`).
 * Orden de comprobaciones de las lecturas y la cancelación: `403` CSRF (plugin) → `401` (sesión) → `404` (potestad) → `429` → `422`; no existe `403` por potestad (`C2`).
 *
 * @implements REQ-INV15-001, REQ-INV15-002, REQ-INV15-004, INV-INV15-001, INV-INV15-002, EDGE-015-055, EDGE-015-056, EDGE-015-058, EDGE-015-059, SC-015-008..012
 */

import { DomainError } from '../../generated/index.ts';
import { DomainError as DomainErrorV38 } from '../../generated/v38/index.ts';
import { validateInviteeSearchPrefix } from '../../generated/v31/index.ts';
import { requireActiveMembership, isOwnerRow } from '../../domain/households/household-policies.ts';
import { addMillis } from '../../domain/auth/utc-timestamp.ts';
import { CO_OWNER_INVITE_TTL_DAYS, DAY_MS } from '../../domain/platform/feature-012-limits.ts';
import {
  DELETED_INVITEE_PLACEHOLDER,
  HOUSEHOLD_INVITE_TTL_DAYS,
  INVITEE_SEARCH_DAILY_CAP,
  INVITEE_SEARCH_MAX_RESULTS_PET,
  SENT_INVITATIONS_MAX_ITEMS,
  SENT_INVITATIONS_WINDOW_DAYS,
} from '../../domain/platform/feature-015-limits.ts';
import { ipLimitKey } from '../../domain/sharing/ip-limit-key.ts';
import { inviteeSearchDayKey, inviteeSearchDayStart, secondsUntilNextInviteeSearchDay, selectPetInvitees } from '../../domain/sharing/invitee-search-policy.ts';
import type { CoOwnerUnresolvedRecord, PetCoOwnerRecord } from '../ports/co-ownership.port.ts';
import type { InviteeSearchLimiterPort } from '../ports/invitee-search-limiter.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { effectiveCoOwnerStatus, recordOwnershipAudit, requireOwner, runOwnershipTransaction } from './co-ownership-support.ts';
import { InviteeSearchRateLimitedError } from './invitee-search-errors.ts';
import { assertMatchesSchema, type ApplicationDeps } from './use-case-support.ts';
import { EMAIL_INVITE_LABEL } from './invite-by-email.ts';

const notFound = (): DomainErrorV38 => new DomainErrorV38('ERR-PET-NOT-FOUND', undefined, 'petId');

export type SentInvitationStatus = 'INVITED' | 'EXPIRED' | 'CANCELLED' | 'DECLINED';
/** Fila de `SentInvitationList` 0.3.0 (015 `invitations-sent.schema.json`). */
export interface SentInvitationView {
  readonly id: string;
  readonly username: string | null;
  readonly ownerNotice: 'SENT_BY_OTHER_OWNER' | null;
  readonly status: SentInvitationStatus;
  readonly sentAt: string;
  readonly expiresAt: string;
  readonly canCancel: boolean;
}

/** Orden de la lista: `INVITED` primero y después `sentAt` descendente (desempate por `id`), igual para filas reales y no resueltas (INV-INV15-001, T-C2). */
function sortSent(rows: SentInvitationView[]): SentInvitationView[] {
  return rows.sort((a, b) => Number(b.status === 'INVITED') - Number(a.status === 'INVITED') || b.sentAt.localeCompare(a.sentAt) || a.id.localeCompare(b.id)).slice(0, SENT_INVITATIONS_MAX_ITEMS);
}

/** `true` si la clave de retención `min(expires_at, cancelled_at)` cae dentro de la ventana visible de 30 días (Q15-04, C3): una fila se lista mientras existe. */
const inWindow = (key: string, now: string): boolean => key >= addMillis(now, -SENT_INVITATIONS_WINDOW_DAYS * DAY_MS);

/** Estado derivado de una fila real: cuenta destinataria ya inexistente (`user_id` nulo tras la supresión, EDGE-015-058) = `CANCELLED`; si no, el estado efectivo (`EXPIRED` perezoso). */
function realStatus(row: PetCoOwnerRecord, now: string): SentInvitationStatus | null {
  if (row.userId === null && row.status === 'INVITED') return 'CANCELLED';
  const effective = effectiveCoOwnerStatus(row, now);
  return effective === 'INVITED' || effective === 'EXPIRED' || effective === 'CANCELLED' || effective === 'DECLINED' ? effective : null;
}

function unresolvedStatus(row: CoOwnerUnresolvedRecord, now: string): SentInvitationStatus {
  if (row.cancelledAt !== null) return 'CANCELLED';
  return now >= row.expiresAt ? 'EXPIRED' : 'INVITED';
}

/** Cobra un intento del tope diario por usuario y por IP en una transacción propia que CONFIRMA aunque la consulta falle después; rechazado con 429 no registra nada (EDGE-015-055, C6). */
async function chargeInviteeSearchDaily(deps: ApplicationDeps, userId: string, clientIp: string): Promise<void> {
  await deps.uow.runInTransaction(async (repositories) => {
    const now = deps.clock.nowIsoTimestamp();
    const since = addMillis(inviteeSearchDayStart(now), -1);
    // La IP nunca se guarda en claro: HMAC con la clave de seudonimización de auditoría, prefijo de dominio y día civil de Bogotá dentro del mensaje (no correlaciona entre días); IPv6 por /64 (ipLimitKey).
    const ipHmac = deps.auditPseudonym.hmacUserId(`invitee-search-daily-ip:${inviteeSearchDayKey(now)}:${ipLimitKey(clientIp)}`, deps.auditHmacSecret);
    const byUser = await repositories.rateLimits.countSince('INVITEE_SEARCH_DAILY_USER', userId, since);
    const byIp = await repositories.rateLimits.countIpEventsSince(ipHmac, since);
    if (byUser >= INVITEE_SEARCH_DAILY_CAP || byIp >= INVITEE_SEARCH_DAILY_CAP) throw new InviteeSearchRateLimitedError(secondsUntilNextInviteeSearchDay(now));
    await repositories.rateLimits.record({ id: deps.ids.nextId(), scope: 'INVITEE_SEARCH_DAILY_USER', userId, occurredAt: now });
    await repositories.rateLimits.recordIpEvent({ id: deps.ids.nextId(), ipHmac, occurredAt: now });
  });
}

/**
 * `GET /pets/{petId}/co-owner-invitees?q=`: sugerencias para invitar a un co-propietario (REQ-INV15-004, Q15-03 = A, C8 = A). Solo titulares; no registra ni audita la consulta; la forma de la respuesta no
 * depende de si la cuenta existe, está pendiente o ya es propietaria (INV-INV15-001). No consume el cupo de 5 invitaciones por día (ámbito `CO_OWNER_INVITE`).
 * @implements REQ-INV15-004, INV-INV15-001, INV-INV15-002, EDGE-015-055, SC-015-009, SC-015-010
 */
export class SearchPetCoOwnerInviteesUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly minuteLimiter: InviteeSearchLimiterPort) {}

  async execute(actorUserId: string, petId: string, query: unknown, clientIp: string): Promise<Array<{ username: string }>> {
    const { deps } = this;
    await deps.uow.runInTransaction((repositories) => requireOwner(repositories, actorUserId, petId)); // 404 uniforme a no titulares ANTES de gastar cupo (C2)
    this.minuteLimiter.consume(actorUserId, ipLimitKey(clientIp));
    await chargeInviteeSearchDaily(deps, actorUserId, clientIp);
    const raw = typeof query === 'string' ? query.normalize('NFC').trim() : query;
    const prefix = (assertMatchesSchema<string>('InviteeSearchPrefix', validateInviteeSearchPrefix, raw)).toLowerCase(); // 422 después del 429: la consulta malformada también gastó cupo
    return deps.uow.runInTransaction(async (repositories) => {
      const { pet, rows } = await requireOwner(repositories, actorUserId, petId);
      const live = rows.filter((row) => row.userId !== null && row.status === 'ACTIVE'); // H-C1 (Neo = A): solo el principal y los co-propietarios ACTIVE se excluyen; una invitación INVITED de otro titular no oculta la cuenta
      const profiles = await repositories.users.listByIds([pet.ownerUserId, ...live.map((row) => row.userId!)]);
      const excluded = profiles.map((u) => u.username);
      const candidates = await repositories.users.searchActiveUsernamesByPrefix(prefix, INVITEE_SEARCH_MAX_RESULTS_PET + excluded.length);
      return selectPetInvitees(candidates.map((username) => ({ username })), excluded, { prefix }).map((username) => ({ username }));
    });
  }
}

/**
 * `GET /pets/{petId}/co-owner-invitations/sent`: lista unificada de invitaciones de co-propiedad (filas reales y filas uniformes no resueltas) para los titulares (REQ-INV15-001, INV-INV15-001).
 * @implements REQ-INV15-001, REQ-INV15-002, INV-INV15-001, INV-INV15-002, EDGE-015-056, EDGE-015-058, EDGE-015-059, SC-015-008, SC-015-011
 */
export class ListSentCoOwnerInvitationsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actorUserId: string, petId: string): Promise<SentInvitationView[]> {
    const { deps } = this;
    return deps.uow.runInTransaction(async (repositories) => {
      const { rows } = await requireOwner(repositories, actorUserId, petId);
      const now = deps.clock.nowIsoTimestamp();
      const unresolved = await repositories.coOwnerUnresolved.listByPet(petId);
      const real = rows;
      const accounts = new Map((await repositories.users.listByIds([...new Set(real.map((row) => row.userId).filter((id): id is string => id !== null))])).map((u) => [u.id, u.username]));
      const out: SentInvitationView[] = [];
      for (const row of real) {
        const status = realStatus(row, now);
        if (status === null) continue;
        const key = status === 'INVITED' ? null : (status === 'EXPIRED' ? row.expiresAt : (row.leftAt ?? row.expiresAt));
        if (key !== null && !inWindow(key, now)) continue;
        const mine = row.invitedByUserId === actorUserId;
        const typed = status === 'INVITED' && row.userPseudonym !== null && row.userPseudonym.startsWith(EMAIL_INVITE_LABEL) ? row.userPseudonym : row.userId === null ? DELETED_INVITEE_PLACEHOLDER : (accounts.get(row.userId) ?? DELETED_INVITEE_PLACEHOLDER);
        out.push({ id: row.id, username: mine ? typed.toLowerCase() : null, ownerNotice: mine ? null : 'SENT_BY_OTHER_OWNER', status, sentAt: row.invitedAt, expiresAt: row.expiresAt, canCancel: status === 'INVITED' });
      }
      for (const row of unresolved) {
        const status = unresolvedStatus(row, now);
        const key = status === 'INVITED' ? null : (row.cancelledAt !== null && row.cancelledAt < row.expiresAt ? row.cancelledAt : row.expiresAt);
        if (key !== null && !inWindow(key, now)) continue;
        const mine = row.inviterUserId === actorUserId;
        out.push({ id: row.id, username: mine ? row.usernameTyped.toLowerCase() : null, ownerNotice: mine ? null : 'SENT_BY_OTHER_OWNER', status, sentAt: row.createdAt, expiresAt: row.expiresAt, canCancel: status === 'INVITED' });
      }
      return sortSent(out);
    });
  }
}

/**
 * `DELETE /pets/{petId}/co-owner-invitations/sent/{invitationId}`: cancelación uniforme (EDGE-015-056). Fila real `INVITED` → `CANCEL` de `STATE-COOWN12-001`; fila no resuelta → marca `cancelled_at`; en ambos casos el
 * mismo `204` sin cuerpo, y repetirla o cancelar una ya no pendiente también es `204`. Una fila `ACTIVE`/`PROMOTED`/`LEFT`/`ENDED` NO es una invitación enviada (INV-OWN12-002): responde el 404 uniforme, igual que un id ajeno.
 * @implements REQ-INV15-001, INV-INV15-001, INV-INV15-002, EDGE-015-056, INV-OWN12-002, SC-015-011
 */
export class CancelSentCoOwnerInvitationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actorUserId: string, petId: string, invitationId: string): Promise<204> {
    const { deps } = this;
    return runOwnershipTransaction(deps, async (repositories) => {
      const { rows } = await requireOwner(repositories, actorUserId, petId);
      const now = deps.clock.nowIsoTimestamp();
      const real = rows.find((row) => row.id === invitationId);
      if (real !== undefined) {
        if (real.status === 'CANCELLED' || real.status === 'DECLINED' || real.status === 'EXPIRED') return 204 as const;
        if (real.status !== 'INVITED') throw notFound();
        if (real.userId === null || effectiveCoOwnerStatus(real, now) !== 'INVITED') return 204 as const; // ya no pendiente (vencida o cuenta inexistente): sin cambios
        if (!(await repositories.coOwners.transition(real.id, 'INVITED', { status: 'CANCELLED', leftAt: now }))) return 204 as const; // otra transacción ya la movió
        await recordOwnershipAudit(deps, repositories, actorUserId, 'CO_OWNER_CANCELLED', petId, { status: 'INVITED' }, { status: 'CANCELLED' });
        await repositories.notifications.resolveBySource(real.id, now); // 016 REQ-EMI16-007
        return 204 as const;
      }
      const row = (await repositories.coOwnerUnresolved.listByPet(petId)).find((r) => r.id === invitationId);
      if (row === undefined) throw notFound();
      if (row.cancelledAt === null && now < row.expiresAt) await repositories.coOwnerUnresolved.cancel(petId, row.id, now);
      return 204 as const;
    });
  }
}

/**
 * `GET /households/{householdId}/invitations/sent`: invitaciones del Tipi para el propietario y los ADMIN (REQ-INV15-001). Lectura derivada: `EXPIRED` se deriva de `created_at + HOUSEHOLD_INVITE_TTL_DAYS` sin tocar la
 * base (EDGE-015-059); `username` nunca nulo y `ownerNotice` siempre nulo (el Tipi no enmascara). Sin membresía o sin potestad: el mismo 404 `ERR-HOUSE-NOT-FOUND` (sin 403 por potestad, C2).
 * @implements REQ-INV15-001, INV-INV15-002, EDGE-015-059, SC-015-008
 */
export class ListSentHouseholdInvitationsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actorUserId: string, householdId: string): Promise<SentInvitationView[]> {
    const { deps } = this;
    return deps.uow.runInTransaction(async (repositories) => {
      const memberships = await repositories.households.listMemberships(householdId);
      const me = requireActiveMembership(memberships, householdId, actorUserId); // ERR-HOUSE-NOT-FOUND sin membresía ACTIVE
      if (!isOwnerRow(me) && me.role !== 'ADMIN') throw new DomainError('ERR-HOUSE-NOT-FOUND', undefined, 'householdId');
      const now = deps.clock.nowIsoTimestamp();
      const out: SentInvitationView[] = [];
      for (const invitation of await repositories.invitations.listByHousehold(householdId)) {
        if (invitation.status === 'ACCEPTED') continue;
        const expiresAt = addMillis(invitation.createdAt, HOUSEHOLD_INVITE_TTL_DAYS * DAY_MS);
        const status: SentInvitationStatus = invitation.status === 'INVITED' ? (now >= expiresAt ? 'EXPIRED' : 'INVITED') : invitation.status;
        const key = status === 'INVITED' ? null : (status === 'EXPIRED' ? expiresAt : (invitation.respondedAt ?? expiresAt));
        if (key !== null && !inWindow(key, now)) continue;
        out.push({ id: invitation.invitationId, username: invitation.inviteeUsername.toLowerCase(), ownerNotice: null, status, sentAt: invitation.createdAt, expiresAt, canCancel: status === 'INVITED' });
      }
      return sortSent(out);
    });
  }
}

/** TTL de la fila uniforme: el mismo que una invitación real (`CO_OWNER_INVITE_TTL_DAYS`) y desde el mismo reloj (INV-INV15-001, T-C2). */
export const unresolvedExpiresAt = (createdAt: string): string => addMillis(createdAt, CO_OWNER_INVITE_TTL_DAYS * DAY_MS);

/** Inserta la fila uniforme de un `202` cuyo destino no se resuelve (inexistente o no elegible); `username_typed` en minúsculas. @implements INV-INV15-001, EDGE-015-056 */
export async function insertUnresolvedInvitation(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly petId: string; readonly inviterUserId: string; readonly usernameTyped: string; readonly now: string }): Promise<void> {
  await repositories.coOwnerUnresolved.insert({
    id: deps.ids.nextId(),
    petId: input.petId,
    inviterUserId: input.inviterUserId,
    usernameTyped: input.usernameTyped.normalize('NFC').toLowerCase(),
    createdAt: input.now,
    expiresAt: unresolvedExpiresAt(input.now),
    cancelledAt: null,
  });
}
