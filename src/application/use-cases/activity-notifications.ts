/**
 * Eventos de Actividad de la feature 016 (Bloque D, T2242; `REQ-EMI16-004`): `RECORD_CREATED`, `ALBUM_PHOTO_ADDED`, `SCENE_CHANGED`, `INVITE_ACCEPTED`, `MEMBER_LEFT` y `OWNER_REQUEST_DECIDED`. Cada función
 * se invoca DENTRO de la misma UoW que la mutación de origen (si revierte, no queda aviso; `REQ-EMI16-006`), calcula los destinatarios con el acceso VIGENTE leído en esa UoW y delega en `emitNotifications`
 * (exclusión del autor, cuentas no `ACTIVE`, validación cerrada de `params`, `dedupe_key` idempotente y tope). Contenido mínimo (`INV-NOT16-001`): solo `petName`, `actorLabel` (`username`, visible entre miembros
 * que ya se ven) y, en `RECORD_CREATED`, ninguna fecha opcional; nunca el contenido clínico del registro.
 *
 * Interpretaciones de Neo (Nivel 2) a revisar: `SCENE_CHANGED` = publicación de la escena DEL HOGAR por el worker (el solicitante es el autor; destino `HOUSEHOLD`); `INVITE_ACCEPTED` = invitación a un
 * hogar (la aceptación de co-propietario no emite Actividad); `MEMBER_LEFT` = salida VOLUNTARIA (hogar o co-propiedad); la expulsión y la baja de cuenta no la emiten.
 *
 * @implements REQ-EMI16-004, REQ-EMI16-006, REQ-EMI16-011, INV-NOT16-001, INV-NOT16-004, SC-016-011
 */
import type { OwnerRequestRecord } from '../ports/co-ownership.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { asMembers, emitNotifications, petNameOf, titularsOf, usernameOf } from './notification-emitter.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Miembros `ACTIVE` de un hogar (acceso vigente, leído en la UoW en curso). */
async function activeMembersOf(repositories: RepositorySet, householdId: string): Promise<string[]> {
  return (await repositories.households.listMemberships(householdId)).filter((m) => m.status === 'ACTIVE').map((m) => m.userId);
}

/** Titulares de la mascota y miembros `ACTIVE` de los hogares a los que está asignada («miembros del Tipi»). */
async function titularsAndTipiOf(repositories: RepositorySet, petId: string): Promise<string[]> {
  const ids = new Set(await titularsOf(repositories, petId));
  for (const assignment of await repositories.assignments.listByPet(petId)) for (const userId of await activeMembersOf(repositories, assignment.householdId)) ids.add(userId);
  return [...ids];
}

/** Registro clínico (vacuna, desparasitación, consulta, peso, parámetro) o archivo clínico creado por otro: a los titulares y co-propietarios. */
export async function notifyRecordCreated(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly petId: string; readonly recordId: string; readonly actorUserId: string; readonly now: string }): Promise<void> {
  const petName = await petNameOf(repositories, input.petId);
  const actorLabel = await usernameOf(repositories, input.actorUserId);
  if (petName === null || actorLabel === null) return;
  await emitNotifications(deps, repositories, {
    type: 'RECORD_CREATED',
    now: input.now,
    actorUserId: input.actorUserId,
    recipients: asMembers(await titularsOf(repositories, input.petId)),
    target: { kind: 'PET_RECORDS', ref: input.petId },
    petId: input.petId,
    sourceId: input.recordId,
    dedupeKey: `RECORD_CREATED:${input.recordId}`,
    params: { petName, actorLabel },
  });
}

/** Foto del álbum añadida: a los titulares y a los miembros del Tipi con la mascota asignada (nunca a quien la sube). */
export async function notifyAlbumPhotoAdded(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly petId: string; readonly mediaId: string; readonly actorUserId: string; readonly now: string }): Promise<void> {
  const petName = await petNameOf(repositories, input.petId);
  const actorLabel = await usernameOf(repositories, input.actorUserId);
  if (petName === null || actorLabel === null) return;
  await emitNotifications(deps, repositories, {
    type: 'ALBUM_PHOTO_ADDED',
    now: input.now,
    actorUserId: input.actorUserId,
    recipients: asMembers(await titularsAndTipiOf(repositories, input.petId)),
    target: { kind: 'PET_ALBUM', ref: input.petId },
    petId: input.petId,
    sourceId: input.mediaId,
    dedupeKey: `ALBUM_PHOTO_ADDED:${input.mediaId}`,
    params: { petName, actorLabel },
  });
}

/** Escena del hogar publicada por el worker: a los demás miembros `ACTIVE` del hogar; el solicitante del intento es el autor. */
export async function notifySceneChanged(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly householdId: string; readonly attemptId: string; readonly actorUserId: string; readonly now: string }): Promise<void> {
  const actorLabel = await usernameOf(repositories, input.actorUserId);
  if (actorLabel === null) return;
  await emitNotifications(deps, repositories, {
    type: 'SCENE_CHANGED',
    now: input.now,
    actorUserId: input.actorUserId,
    recipients: asMembers(await activeMembersOf(repositories, input.householdId)),
    target: { kind: 'HOUSEHOLD', ref: input.householdId },
    householdId: input.householdId,
    sourceId: input.attemptId,
    dedupeKey: `SCENE_CHANGED:${input.attemptId}`,
    params: { actorLabel },
  });
}

/** Invitación a un Tipi aceptada: a los miembros que ya estaban (quien invitó incluido), nunca a quien acepta. `memberIds` = miembros `ACTIVE` ANTES de la aceptación. */
export async function notifyInviteAccepted(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly householdId: string; readonly invitationId: string; readonly memberIds: readonly string[]; readonly actorUserId: string; readonly now: string }): Promise<void> {
  const actorLabel = await usernameOf(repositories, input.actorUserId);
  if (actorLabel === null) return;
  await emitNotifications(deps, repositories, {
    type: 'INVITE_ACCEPTED',
    now: input.now,
    actorUserId: input.actorUserId,
    recipients: asMembers(input.memberIds),
    target: { kind: 'HOUSEHOLD', ref: input.householdId },
    householdId: input.householdId,
    sourceId: input.invitationId,
    dedupeKey: `INVITE_ACCEPTED:${input.invitationId}`,
    params: { actorLabel },
  });
}

/** Salida voluntaria de un miembro del Tipi: a los miembros `ACTIVE` que quedan (`remainingIds`, tras la mutación). */
export async function notifyHouseholdMemberLeft(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly householdId: string; readonly membershipId: string; readonly remainingIds: readonly string[]; readonly actorUserId: string; readonly now: string }): Promise<void> {
  const actorLabel = await usernameOf(repositories, input.actorUserId);
  if (actorLabel === null) return;
  await emitNotifications(deps, repositories, {
    type: 'MEMBER_LEFT',
    now: input.now,
    actorUserId: input.actorUserId,
    recipients: asMembers(input.remainingIds),
    target: { kind: 'HOUSEHOLD', ref: input.householdId },
    householdId: input.householdId,
    sourceId: input.membershipId,
    dedupeKey: `MEMBER_LEFT:${input.membershipId}`,
    params: { actorLabel },
  });
}

/** Salida voluntaria de un titular de la mascota: a los titulares que quedan (acceso vigente, tras la mutación). */
export async function notifyPetOwnerLeft(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly petId: string; readonly actorUserId: string; readonly now: string }): Promise<void> {
  const petName = await petNameOf(repositories, input.petId);
  const actorLabel = await usernameOf(repositories, input.actorUserId);
  if (petName === null || actorLabel === null) return;
  await emitNotifications(deps, repositories, {
    type: 'MEMBER_LEFT',
    now: input.now,
    actorUserId: input.actorUserId,
    recipients: asMembers(await titularsOf(repositories, input.petId)),
    target: { kind: 'PET', ref: input.petId },
    petId: input.petId,
    sourceId: null,
    dedupeKey: `MEMBER_LEFT:${input.petId}:${input.now}`,
    params: { petName, actorLabel },
  });
}

/** Solicitud de titulares decidida (aprobada o rechazada): al solicitante y a los demás titulares del conjunto sellado, con acceso vigente; nunca a quien decide. */
export async function notifyOwnerRequestDecided(deps: ApplicationDeps, repositories: RepositorySet, request: Pick<OwnerRequestRecord, 'id' | 'petId' | 'requesterUserId' | 'approverSet'>, actorUserId: string, now: string): Promise<void> {
  if (request.petId === null) return;
  const petName = await petNameOf(repositories, request.petId);
  const actorLabel = await usernameOf(repositories, actorUserId);
  if (petName === null) return; // la mascota ya no existe (p. ej. eliminación aprobada): nadie conserva acceso
  const titulars = new Set(await titularsOf(repositories, request.petId));
  const involved = [...(request.requesterUserId === null ? [] : [request.requesterUserId]), ...request.approverSet].filter((id) => titulars.has(id));
  await emitNotifications(deps, repositories, {
    type: 'OWNER_REQUEST_DECIDED',
    now,
    actorUserId,
    recipients: asMembers(involved),
    target: { kind: 'SOLICITUDES', ref: 'aprobaciones' },
    petId: request.petId,
    sourceId: request.id,
    dedupeKey: `OWNER_REQUEST_DECIDED:${request.id}`,
    params: { petName, ...(actorLabel === null ? {} : { actorLabel }) },
  });
}
