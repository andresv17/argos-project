/**
 * Claves de objeto derivadas solo de UUID v4 en minúsculas y de una carpeta fija (INV-ARC-003): `pets/{petId}/files/{mediaId}`,
 * `pets/{petId}/photos/{mediaId}` y `pets/{petId}/avatar/{avatarObjectId}`. Enmienda MINOR de la 006 (N2-06 (b)): `scenes/{sceneId}/images/{objectId}`
 * y `households/{householdId}/photo/{objectId}`. Enmienda `ENM-004-MINOR` (011, T1556, #78): `users/{userId}/avatar/{objectId}` (foto de perfil de la cuenta). Excepción de la 010 (H-ARCH-ACE-KEY, T1430): `about/photo/{objectId}` para la foto singleton de «Acerca de» (sin id de
 * administrador; el UUID es el `objectId` de cada versión de la foto). Sin extensión ni texto del usuario. Se derivan, no se almacenan.
 *
 * @implements INV-ARC-003, REQ-ARC-004, NFR-ALM-004, REQ-ESC6-018, REQ-ESC6-029, INV-ESC6-009, REQ-ACE10-002, INV-ACE10-001, REQ-PRF11-001, INV-PRF11-001
 */

import type { MediaKind } from './media-signatures.ts';

const UUID_V4 = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const UUID_V4_ONLY = new RegExp(`^${UUID_V4}$`);
const OBJECT_KEY = new RegExp(`^(?:pets/${UUID_V4}/(?:files|photos|avatar)|scenes/${UUID_V4}/images|households/${UUID_V4}/photo|users/${UUID_V4}/avatar|admins/${UUID_V4}/avatar|about/photo|suggestions/operators/${UUID_V4}|suggestions/header|claims/${UUID_V4}|care/${UUID_V4}/photo)/${UUID_V4}$`);

function requireUuid(value: string): string {
  if (!UUID_V4_ONLY.test(value)) throw new RangeError('Identificador de medio no válido.');
  return value;
}

/** Clave de un archivo o foto. Lanza si algún identificador no es UUID v4 en minúsculas. @implements INV-ARC-003 */
export function mediaObjectKey(petId: string, kind: MediaKind, mediaId: string): string {
  return `pets/${requireUuid(petId)}/${kind === 'PHOTO' ? 'photos' : 'files'}/${requireUuid(mediaId)}`;
}

/** Clave de un avatar. @implements INV-ARC-003 */
export function avatarObjectKey(petId: string, avatarObjectId: string): string {
  return `pets/${requireUuid(petId)}/avatar/${requireUuid(avatarObjectId)}`;
}

/** Imagen vigente de una escena del hogar (006). Lanza si algún identificador no es UUID v4 en minúsculas. @implements INV-ARC-003, INV-ESC6-009 */
export function sceneImageObjectKey(sceneId: string, objectId: string): string {
  return `scenes/${requireUuid(sceneId)}/images/${requireUuid(objectId)}`;
}

/** Foto del hogar (006). Lanza si algún identificador no es UUID v4 en minúsculas. @implements INV-ARC-003, INV-ESC6-009 */
export function householdPhotoObjectKey(householdId: string, objectId: string): string {
  return `households/${requireUuid(householdId)}/photo/${requireUuid(objectId)}`;
}

/** Foto de «Acerca de» (010, H-ARCH-ACE-KEY). Lanza si el identificador no es UUID v4 en minúsculas. @implements INV-ARC-003, REQ-ACE10-002, INV-ACE10-001 */
export function aboutPhotoObjectKey(objectId: string): string {
  return `about/photo/${requireUuid(objectId)}`;
}

/**
 * Foto de un personaje de presentacion de Sugerencias (022, T3314, REQ-SUG22-011, REQ-SUG22-014): `suggestions/operators/{operatorId}/{objectId}`, prefijo PROPIO. Lanza si algun identificador no es UUID v4 en minusculas.
 * @implements INV-ARC-003, REQ-SUG22-011
 */
export function suggestionOperatorPhotoObjectKey(operatorId: string, objectId: string): string {
  return `suggestions/operators/${requireUuid(operatorId)}/${requireUuid(objectId)}`;
}

/** Identificador fijo (UUID v4) de la UNICA foto de cabecera de Sugerencias: se reemplaza en su sitio (sin fila en la BD). */
export const SUGGESTIONS_HEADER_PHOTO_OBJECT_ID = '5b6c2f0a-7e4d-4a61-9c1e-3d8f2a9b0c11';
/** Foto de cabecera de Sugerencias (022, T3314): clave fija `suggestions/header/{SUGGESTIONS_HEADER_PHOTO_OBJECT_ID}`. @implements INV-ARC-003, REQ-SUG22-011 */
export const SUGGESTIONS_HEADER_PHOTO_KEY = `suggestions/header/${SUGGESTIONS_HEADER_PHOTO_OBJECT_ID}`;

/** Foto de perfil de la cuenta (011, #78, ENM-004-MINOR). Lanza si algún identificador no es UUID v4 en minúsculas. @implements INV-ARC-003, REQ-PRF11-001, INV-PRF11-001 */
export function userAvatarObjectKey(userId: string, objectId: string): string {
  return `users/${requireUuid(userId)}/avatar/${requireUuid(objectId)}`;
}

/**
 * Foto de perfil del administrador (021, I-bis, INV-021-013): `admins/{adminId}/avatar/{objectId}`, prefijo PROPIO distinto del de usuarios y mascotas. Lanza si algún identificador no es UUID v4 en minúsculas.
 * @implements INV-021-013, REQ-ADM21-006
 */
export function adminAvatarObjectKey(adminId: string, objectId: string): string {
  return `admins/${requireUuid(adminId)}/avatar/${requireUuid(objectId)}`;
}

/**
 * Foto opcional del cuidador como evidencia de una accion de cuidado (023, Bloque I, T3693, [GH:#112], B3): `care/<petId>/photo/<objectId>`, prefijo PROPIO (no es `pet_media`: no cuenta en el album ni en la cuota del
 * dueno). Lanza si algun identificador no es UUID v4 en minusculas. @implements INV-ARC-003, REQ-FOT23-002
 */
export function careActionPhotoObjectKey(petId: string, objectId: string): string {
  return `care/${requireUuid(petId)}/photo/${requireUuid(objectId)}`;
}

/**
 * true si `key` es exactamente `pets/<uuid>/(files|photos|avatar)/<uuid>`, `scenes/<uuid>/images/<uuid>`, `households/<uuid>/photo/<uuid>`, `users/<uuid>/avatar/<uuid>` o `about/photo/<uuid>`.
 * @implements INV-ARC-003
 */
export function isMediaObjectKey(key: string): boolean {
  return OBJECT_KEY.test(key);
}

/**
 * Evidencia de disputa de chip (012, #23, T1641): `claims/<requestId>/<objectId>`, no derivable. Mientras no tiene fila en `dispute_evidence` el objeto está en el «área de espera» (se sube antes de los
 * candados): el barrido de huérfanos borra a las `DISPUTE_EVIDENCE_STAGING_TTL_HOURS` lo que siga sin fila. Lanza si algún identificador no es UUID v4 en minúsculas. @implements INV-ARC-003, REQ-CHP12-008
 */
export function disputeEvidenceObjectKey(requestId: string, objectId: string): string {
  return `claims/${requireUuid(requestId)}/${requireUuid(objectId)}`;
}

/** Prefijos que recorre la conciliación diaria de `REQ-GCS-006` (una sola rutina; los de la 006 los añade `N2-06` (b)). */
export const RECONCILED_PREFIXES: readonly string[] = ['pets/', 'scenes/', 'households/', 'about/', 'users/', 'admins/', 'care/'];
/** Prefijos de la evidencia de disputa: NO entran en la conciliación diaria (la purga y el barrido del área de espera tienen su propia rutina, T1641). */
export const DISPUTE_EVIDENCE_PREFIXES: readonly string[] = ['claims/'];

const PETS_ORPHAN_AGE_MINUTES = 24 * 60;
/** Un worker zombi puede subir un objeto tras vencer el arrendamiento (H-LCK-006-11): la escena concilia a los 15 min. */
const SCENE_ORPHAN_AGE_MINUTES = 15;

/** Antigüedad (minutos) a partir de la cual un objeto sin referencia se encola con `DELETE`: 24 h en `pets/`, 15 min en `scenes/`, `households/`, `about/` y `users/` (ENM-004-MINOR). @implements INV-ARC-003, EDGE-ESC6-021 */
export function reconciliationAgeMinutes(key: string): number {
  if (!isMediaObjectKey(key)) throw new RangeError('Clave de medio no válida.');
  return key.startsWith('pets/') ? PETS_ORPHAN_AGE_MINUTES : SCENE_ORPHAN_AGE_MINUTES;
}
