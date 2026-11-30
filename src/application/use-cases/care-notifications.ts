/**
 * Eventos de Modo Cuidador de la feature 016 (Bloque C, T2233; `REQ-EMI16-003`): `CARE_DOSE_LOGGED`, `CARE_ROUTINE_DONE`, `CARE_DOSE_REVERTED` y `CARE_LINK_FIRST_USE`, más el cuerpo reutilizable de los
 * dos avisos programados `CARE_ROUTINE_OVERDUE` y `CARE_LINK_EXPIRING` (los dispara el barrido, T2234). Contenido clínico GENÉRICO (`Q16-08` = B): ningún aviso lleva nombre de medicamento ni dosis;
 * `routineName` solo aparece en `CARE_ROUTINE_DONE` y solo para rutinas de comida o paseo (el emisor clasifica por `kind`; `MEDICATION` y `OTHER`, de clasificación no fiable, nunca lo emiten).
 * La etiqueta del enlace temporal es la constante «Cuidador temporal» (`Q16-10` = B): ni id, ni token, ni hash del enlace en `params` ni en `dedupe_key` (la clave usa una referencia opaca de 32 hex).
 *
 * @implements REQ-EMI16-001, REQ-EMI16-003, REQ-EMI16-011, INV-NOT16-001, INV-NOT16-004, EDGE-016-017
 */
import { sha256Hex } from '../../domain/audit/sha256.ts';
import { NOTIFICATION_CARE_LINK_ACTOR_LABEL } from '../../domain/platform/feature-016-limits.ts';
import type { CareLogRecord, CareRoutineRecord } from '../ports/care.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { asMembers, emitNotifications, petNameOf, titularsOf, usernameOf } from './notification-emitter.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Referencia opaca del enlace para la `dedupe_key` (`REQ-EMI16-011`): 32 hex de SHA-256(`care-link-notif:` ‖ id del enlace); no permite recuperar el id ni el token. */
export const careLinkNotificationRef = (linkId: string): string => sha256Hex(`care-link-notif:${linkId}`).slice(0, 32);

/** Quién hizo la acción: una cuenta (`username`, y su id para excluirla) o el enlace temporal (constante, sin id). */
export interface CareActor {
  readonly userId: string | null;
}

async function actorLabelOf(repositories: RepositorySet, actor: CareActor): Promise<string | null> {
  return actor.userId === null ? NOTIFICATION_CARE_LINK_ACTOR_LABEL : usernameOf(repositories, actor.userId);
}

/** Toma o rutina marcada: medicación = `CARE_DOSE_LOGGED` (genérico); el resto = `CARE_ROUTINE_DONE` (con `routineName` solo si es comida o paseo). */
export async function notifyCareDone(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly petId: string; readonly routine: Pick<CareRoutineRecord, 'kind' | 'title'>; readonly entry: Pick<CareLogRecord, 'id'>; readonly actor: CareActor; readonly now: string }): Promise<void> {
  const petName = await petNameOf(repositories, input.petId);
  const actorLabel = await actorLabelOf(repositories, input.actor);
  if (petName === null || actorLabel === null) return;
  const medication = input.routine.kind === 'MEDICATION';
  const classifiedNonMedication = input.routine.kind === 'MEAL' || input.routine.kind === 'WALK';
  const type = medication ? 'CARE_DOSE_LOGGED' : 'CARE_ROUTINE_DONE';
  await emitNotifications(deps, repositories, {
    type,
    now: input.now,
    actorUserId: input.actor.userId,
    recipients: asMembers(await titularsOf(repositories, input.petId)),
    target: { kind: 'PET_CARE', ref: input.petId },
    petId: input.petId,
    sourceId: null,
    dedupeKey: `${type}:${input.entry.id}`,
    params: { petName, occurredAt: input.now, actorLabel },
    ...(type === 'CARE_ROUTINE_DONE' && classifiedNonMedication ? { optionalParams: { routineName: input.routine.title } } : {}),
  });
}

/** Toma deshecha: aviso genérico a los titulares (sin medicamento, dosis ni nombre de rutina). */
export async function notifyCareReverted(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly petId: string; readonly entry: Pick<CareLogRecord, 'id'>; readonly actor: CareActor; readonly now: string }): Promise<void> {
  const petName = await petNameOf(repositories, input.petId);
  const actorLabel = await actorLabelOf(repositories, input.actor);
  if (petName === null || actorLabel === null) return;
  await emitNotifications(deps, repositories, {
    type: 'CARE_DOSE_REVERTED',
    now: input.now,
    actorUserId: input.actor.userId,
    recipients: asMembers(await titularsOf(repositories, input.petId)),
    target: { kind: 'PET_CARE', ref: input.petId },
    petId: input.petId,
    sourceId: null,
    dedupeKey: `CARE_DOSE_REVERTED:${input.entry.id}`,
    params: { petName, occurredAt: input.now, actorLabel },
  });
}

/** Primer uso del enlace temporal: a quien lo creó y a los titulares. Idempotente por enlace (la clave usa una referencia opaca). */
export async function notifyCareLinkFirstUse(deps: ApplicationDeps, repositories: RepositorySet, input: { readonly petId: string; readonly linkId: string; readonly createdByUserId: string | null; readonly now: string }): Promise<void> {
  const petName = await petNameOf(repositories, input.petId);
  if (petName === null) return;
  const titulars = await titularsOf(repositories, input.petId);
  await emitNotifications(deps, repositories, {
    type: 'CARE_LINK_FIRST_USE',
    now: input.now,
    actorUserId: null,
    recipients: asMembers(input.createdByUserId === null ? titulars : [input.createdByUserId, ...titulars]),
    target: { kind: 'PET_CARE', ref: input.petId },
    petId: input.petId,
    sourceId: null,
    dedupeKey: `CARE_LINK_FIRST_USE:${careLinkNotificationRef(input.linkId)}`,
    params: { petName, occurredAt: input.now, actorLabel: NOTIFICATION_CARE_LINK_ACTOR_LABEL },
  });
}
