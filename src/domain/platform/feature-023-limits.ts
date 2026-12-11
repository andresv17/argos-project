/**
 * Límites de la feature 023 (constantes puras; sin lectura de entorno).
 *
 * @implements REQ-USR23-008
 */

/** Baja administrativa de una cuenta (T3578, `deactivateUser`): intentos por administrador autenticado e IP en la ventana; cuenta TAMBIÉN los fallidos y se evalúa antes de reverificar el step-up (patrón 015). */
export const ADMIN_USER_DEACTIVATE_LIMIT = { maxAttempts: 10, windowMinutes: 15 } as const;

/** Vigencia de la clave temporal emitida por un administrador (T3579, auth-registration 0.5.0): 24 h desde la emision; vencida, el login responde el 401 uniforme y la sesion restringida cae. Constante del servidor (el contrato no la declara como parametro). */
export const TEMPORARY_PASSWORD_TTL_HOURS = 24;

/**
 * Foto opcional del cuidador (023, Bloque I, T3693/T3694, [GH:#112]; contrato `care-action-photo` 0.1.0 APPROVED; D23-12, B1..B4 de Neo). Constantes del servidor, nunca literales en rutas ni casos de uso (INV-ARCH-006).
 * El peso (2 MiB) y los limites de resolucion (64..4096 px, 8 MP) son los de `avatar-full-limits.ts`; el servidor NO recomprime: el cliente reduce y el servidor valida y sanea.
 */
/** Fotos aceptadas por cuenta (`user:<id>`) o por enlace (`link:<id>`) y dia civil de America/Bogota (B2). 409, 413 y 415 no consumen cupo. */
export const CARE_PHOTO_DAILY_LIMIT = 10;
/** Tope de retencion de la foto: lo menor entre creacion + 90 dias y el fin del acceso que autorizo la subida (D23-12, B2). */
export const CARE_PHOTO_RETENTION_DAYS = 90;
/** Sobre del multipart de `POST /care-links/photo` por encima de los 2 MiB de la foto (B3): 16 KiB. */
export const CARE_PHOTO_MULTIPART_ENVELOPE_BYTES = 16 * 1024;
/** Maximo de fotos devueltas por el listado del dueno y de ids aceptados en `entryIds`. */
export const CARE_PHOTO_LIST_MAX = 100;
/** Filas de foto purgadas por lote del barrido diario. */
export const CARE_PHOTO_PURGE_BATCH = 200;
