/**
 * Eventos de Acción requerida de la feature 016 (Bloque C, T2232; `REQ-EMI16-002`): construyen los destinatarios (reglas de acceso vigentes, leídas en la UoW en curso), los `params` y las claves de
 * `REQ-EMI16-011` y delegan en `emitNotifications`. Los ocho tipos A: `CO_OWNER_INVITE_RECEIVED`, `HOUSEHOLD_INVITE_RECEIVED`, `OWNER_REQUEST_PENDING`, `CHIP_CLAIM_RECEIVED` (best-effort, después de la
 * respuesta), `DISPUTE_OPENED`, `DISPUTE_RESOLVED`, `ABSENCE_DISPUTE_AGAINST_ME` y `PROMOTED_TO_PRINCIPAL`.
 *
 * Contenido (`INV-NOT16-001`, `INV-NOT16-007`): ningún aviso lleva microchip, token, hash ni la identidad de la contraparte en una disputa; quien no tiene acceso a la mascota (invitado, reclamante)
 * recibe la clase DIRECTED (genérica, sin `pet_id` ni `petName`).
 *
 * @implements REQ-EMI16-001, REQ-EMI16-002, REQ-EMI16-009, REQ-EMI16-011, INV-NOT16-001, INV-NOT16-004, INV-NOT16-007, EDGE-016-015, EDGE-016-016, EDGE-016-027, SC-016-009, SC-016-022
 */
import type { OwnerRequestRecord, PetCoOwnerRecord } from '../ports/co-ownership.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { asDirected, asMembers, emitAfterResponse, emitNotifications, petNameOf, titularsOf, usernameOf, type NotificationRecipient } from './notification-emitter.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Invitación de co-propiedad: aviso genérico al invitado, que aún no tiene acceso (`source_id` = id de la fila `INVITED`). */
export async function notifyCoOwnerInvited(deps: ApplicationDeps, repositories: RepositorySet, row: Pick<PetCoOwnerRecord, 'id' | 'userId' | 'invitedByUserId'>, now: string): Promise<void> {
  if (row.userId === null) return;
  await emitNotifications(deps, repositories, {
    type: 'CO_OWNER_INVITE_RECEIVED',
    now,
    actorUserId: row.invitedByUserId,
    recipients: asDirected([row.userId]),
    directedAnchor: 'co-propiedad',
    sourceId: row.id,
    dedupeKey: `CO_OWNER_INVITE_RECEIVED:${row.id}`,
  });
}

/** Invitación a un Tipi: aviso genérico al invitado (`source_id` = id de la invitación). */
export async function notifyHouseholdInvited(deps: ApplicationDeps, repositories: RepositorySet, invitation: { readonly invitationId: string; readonly inviteeUserId: string | null; readonly invitedByUserId: string }, now: string): Promise<void> {
  if (invitation.inviteeUserId === null) return;
  await emitNotifications(deps, repositories, {
    type: 'HOUSEHOLD_INVITE_RECEIVED',
    now,
    actorUserId: invitation.invitedByUserId,
    recipients: asDirected([invitation.inviteeUserId]),
    directedAnchor: 'tipi',
    sourceId: invitation.invitationId,
    dedupeKey: `HOUSEHOLD_INVITE_RECEIVED:${invitation.invitationId}`,
  });
}

/** Solicitud con quórum (eliminar/transferir mascota, cambio de principal, invitar con aprobación conjunta): a los demás titulares `ACTIVE` del conjunto sellado. */
export async function notifyOwnerRequestPending(deps: ApplicationDeps, repositories: RepositorySet, request: OwnerRequestRecord, now: string): Promise<void> {
  if (request.petId === null || request.status !== 'PENDING' || request.action === 'CLAIM_CO_OWNERSHIP' || request.action === 'CHIP_DISPUTE') return;
  const petName = await petNameOf(repositories, request.petId);
  if (petName === null) return;
  const titulars = new Set(await titularsOf(repositories, request.petId)); // acceso vigente: quien ya no es titular no recibe
  const actorLabel = request.requesterUserId === null ? null : await usernameOf(repositories, request.requesterUserId);
  await emitNotifications(deps, repositories, {
    type: 'OWNER_REQUEST_PENDING',
    now,
    actorUserId: request.requesterUserId,
    recipients: asMembers(request.approverSet.filter((id) => titulars.has(id))),
    target: { kind: 'SOLICITUDES', ref: 'aprobaciones' },
    petId: request.petId,
    sourceId: request.id,
    dedupeKey: `OWNER_REQUEST_PENDING:${request.id}`,
    params: { petName, ...(actorLabel === null ? {} : { actorLabel }) },
  });
}

/** Cuerpo de `CHIP_CLAIM_RECEIVED` (también lo reutiliza la reconciliación del barrido): titulares de la mascota, solo `petName`, sin `actorLabel` ni microchip. Idempotente por reclamación. */
export async function emitChipClaimReceived(deps: ApplicationDeps, repositories: RepositorySet, claimId: string, now: string): Promise<number> {
  const claim = await repositories.ownerRequests.findById(claimId);
  if (claim === null || claim.action !== 'CLAIM_CO_OWNERSHIP' || claim.status !== 'PENDING' || claim.petId === null) return 0;
  const petName = await petNameOf(repositories, claim.petId);
  if (petName === null) return 0;
  return emitNotifications(deps, repositories, {
    type: 'CHIP_CLAIM_RECEIVED',
    storeActor: false, // la identidad de la contraparte no se persiste (data-model.md)
    now,
    actorUserId: claim.requesterUserId,
    recipients: asMembers(await titularsOf(repositories, claim.petId)),
    target: { kind: 'SOLICITUDES', ref: 'disputas' },
    petId: claim.petId,
    sourceId: claim.id,
    dedupeKey: `CHIP_CLAIM_RECEIVED:${claim.id}`,
    params: { petName },
  });
}

/**
 * `CHIP_CLAIM_RECEIVED` best-effort (`REQ-EMI16-009`, `H-16-03`): DESPUÉS de la respuesta y en UoW propia. La ruta síncrona de `createChipClaim` no llama a `notifications` ni en el caso «chip
 * existente» ni en el «inexistente» y planifica SIEMPRE una tarea (coste síncrono constante); un aviso perdido lo reconcilia el barrido de mantenimiento.
 */
export function scheduleChipClaimReceived(deps: ApplicationDeps, claimId: string | null): void {
  emitAfterResponse(deps, async () => {
    if (claimId === null) return; // chip libre o propio: misma planificación, sin trabajo (no distingue el caso por el coste síncrono)
    await deps.uow.runInTransaction(async (repositories) => void (await emitChipClaimReceived(deps, repositories, claimId, deps.clock.nowIsoTimestamp())));
  });
}

/** Disputa por chip abierta: a los titulares `ACTIVE` de la mascota que lo tiene, solo `petName` (nunca la identidad del reclamante ni el chip). */
export async function notifyDisputeOpened(deps: ApplicationDeps, repositories: RepositorySet, dispute: Pick<OwnerRequestRecord, 'id' | 'petId' | 'requesterUserId'>, now: string): Promise<void> {
  if (dispute.petId === null) return;
  const petName = await petNameOf(repositories, dispute.petId);
  if (petName === null) return;
  await emitNotifications(deps, repositories, {
    type: 'DISPUTE_OPENED',
    storeActor: false, // la identidad de la contraparte no se persiste (data-model.md)
    now,
    actorUserId: dispute.requesterUserId,
    recipients: asMembers(await titularsOf(repositories, dispute.petId)),
    target: { kind: 'PET', ref: dispute.petId },
    petId: dispute.petId,
    sourceId: dispute.id,
    dedupeKey: `DISPUTE_OPENED:${dispute.id}`,
    params: { petName },
  });
}

/** Disputa por ausencia abierta: aviso al `target` (titular `ACTIVE`), solo `petName`; sin la identidad de quien la abrió. Se resuelve cuando responde o se cierra. */
export async function notifyAbsenceAgainstMe(deps: ApplicationDeps, repositories: RepositorySet, dispute: Pick<OwnerRequestRecord, 'id' | 'petId' | 'targetUserId' | 'requesterUserId'>, now: string): Promise<void> {
  if (dispute.petId === null || dispute.targetUserId === null) return;
  const petName = await petNameOf(repositories, dispute.petId);
  if (petName === null) return;
  await emitNotifications(deps, repositories, {
    type: 'ABSENCE_DISPUTE_AGAINST_ME',
    storeActor: false, // la identidad de la contraparte no se persiste (data-model.md)
    now,
    actorUserId: dispute.requesterUserId,
    recipients: asMembers([dispute.targetUserId]),
    target: { kind: 'PET', ref: dispute.petId },
    petId: dispute.petId,
    sourceId: dispute.id,
    dedupeKey: `ABSENCE_DISPUTE_AGAINST_ME:${dispute.id}`,
    params: { petName },
  });
}

/**
 * Disputa cerrada: resuelve los pendientes de su origen y avisa a las partes según la matriz tipo × rol. Quien sigue siendo titular `ACTIVE` recibe la clase MEMBER (con `petName`); el reclamante o la
 * parte sin acceso, la clase DIRECTED genérica (sin mascota ni nombre, `EDGE-016-016`). El origen ya está cerrado: la fila nace resuelta (no queda como pendiente eterno).
 */
export async function notifyDisputeResolved(deps: ApplicationDeps, repositories: RepositorySet, dispute: OwnerRequestRecord, now: string): Promise<void> {
  await repositories.notifications.resolveBySource(dispute.id, now);
  const titulars = dispute.petId === null || (await repositories.pets.findOwnership(dispute.petId)) === null ? [] : await titularsOf(repositories, dispute.petId);
  const petName = dispute.petId === null || titulars.length === 0 ? null : await petNameOf(repositories, dispute.petId);
  const parties = dispute.disputeReason === 'CHIP_APPROPRIATION' ? [dispute.requesterUserId, ...titulars] : [dispute.requesterUserId, dispute.targetUserId];
  const recipients: NotificationRecipient[] = [];
  for (const id of new Set(parties.filter((p): p is string => p !== null))) recipients.push({ userId: id, recipientClass: petName !== null && titulars.includes(id) ? 'MEMBER' : 'DIRECTED' });
  await emitNotifications(deps, repositories, {
    type: 'DISPUTE_RESOLVED',
    now,
    actorUserId: null,
    recipients,
    target: dispute.petId === null ? { kind: 'SOLICITUDES', ref: 'disputas' } : { kind: 'PET', ref: dispute.petId },
    directedAnchor: 'disputas',
    petId: petName === null ? null : dispute.petId,
    sourceId: dispute.id,
    dedupeKey: `DISPUTE_RESOLVED:${dispute.id}`,
    params: petName === null ? {} : { petName },
    resolvedAtCreation: true,
  });
}

/**
 * Ascenso a propietario principal: aviso al nuevo principal (titular `ACTIVE`), solo `petName`. `sourceId` = fila `PROMOTED` cuando existe (el acuse la resuelve) o la solicitud/disputa de origen; sin
 * acuse posible la fila nace resuelta.
 */
export async function notifyPromoted(
  deps: ApplicationDeps,
  repositories: RepositorySet,
  input: { readonly petId: string; readonly userId: string; readonly sourceId: string; readonly actorUserId: string | null; readonly acknowledgeable: boolean },
  now: string,
): Promise<void> {
  const petName = await petNameOf(repositories, input.petId);
  if (petName === null) return;
  await emitNotifications(deps, repositories, {
    type: 'PROMOTED_TO_PRINCIPAL',
    now,
    actorUserId: input.actorUserId,
    recipients: asMembers([input.userId]),
    target: { kind: 'PET', ref: input.petId },
    petId: input.petId,
    sourceId: input.sourceId,
    dedupeKey: `PROMOTED_TO_PRINCIPAL:${input.sourceId}`,
    params: { petName },
    resolvedAtCreation: !input.acknowledgeable,
  });
}
