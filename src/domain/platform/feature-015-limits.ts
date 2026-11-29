/**
 * Constantes de la Feature 015 (Invitaciones, enlace de cuidador, QR y administración), Bloque C (#88): un solo lugar para los números (INV-ARCH-006). Sin I/O.
 * Solo se declaran las que el código usa en runtime: este archivo crece por bloque.
 *
 * @implements INV-ARCH-006, REQ-INV15-001, REQ-INV15-004, EDGE-015-055, NFR-015-002
 */

/** Tope de sugerencias del autocompletado de co-propiedad (`PetInviteeSuggestionList.maxItems`, C8 = A); el del Tipi se queda en 5 (`INVITEE_SEARCH_MAX_RESULTS` de 008). */
export const INVITEE_SEARCH_MAX_RESULTS_PET = 8;
/** Tope diario de consultas del autocompletado por usuario y, de forma independiente, por IP (`EDGE-015-055`, D2 = A). */
export const INVITEE_SEARCH_DAILY_CAP = 300;
/** Retención de las filas diarias por IP (`subject_ip_hmac`), en días civiles (C6, M-3). */
export const INVITEE_SEARCH_IP_RETENTION_DAYS = 2;
/** Retención uniforme de invitaciones de co-propiedad no materializadas (`DECLINED`/`CANCELLED`/`EXPIRED`, filas no resueltas): clave `min(expires_at, cancelled_at)` (C3 = A). */
export const CO_OWNER_UNRESOLVED_RETENTION_DAYS = 30;
/** Ventana visible de la lista «Invitaciones enviadas» (Q15-04 = A): pendientes más los últimos 30 días de vencidas, canceladas y rechazadas. */
export const SENT_INVITATIONS_WINDOW_DAYS = 30;
/** Máximo de filas de la lista saliente (`SentInvitationList.maxItems`). */
export const SENT_INVITATIONS_MAX_ITEMS = 100;
/**
 * Vigencia derivada de una invitación de Tipi para la lista saliente y para aceptar (EDGE-015-059): la tabla `household_invitations` no guarda `expires_at`, así que el vencimiento es
 * `created_at + HOUSEHOLD_INVITE_TTL_DAYS` (mismo plazo que la co-propiedad, `CO_OWNER_INVITE_TTL_DAYS`). El vencimiento del Tipi es solo de presentación; aceptar sigue vigente (DEUDA-015-TIPI-EXPIRA, ver spec.md, EDGE-015-059).
 */
export const HOUSEHOLD_INVITE_TTL_DAYS = 7;
/** `username` que se muestra en una fila real cuya cuenta destinataria ya no existe (EDGE-015-058): la fila se lista `CANCELLED` y no conserva ningún dato del destinatario. */
export const DELETED_INVITEE_PLACEHOLDER = 'cuenta.eliminada';

/** Vigencias permitidas del enlace temporal de cuidador, en horas (`CareLinkTtlHours`, Q15-06; el máximo es 7 días). */
export const CARE_LINK_TTL_HOURS_OPTIONS = [24, 48, 72, 168] as const;
/** Tope de enlaces activos por mascota (Q15-05, INV-ENL15-003). */
export const CARE_LINK_MAX_ACTIVE_PER_PET = 3;
/** Largo máximo (code points) de la etiqueta del enlace (REQ-ENL15-001). */
export const CARE_LINK_LABEL_MAX_CHARS = 60;
/** Días tras vencer o revocarse que se conserva una fila de `care_links` antes de purgarla (REQ-ENL15-009; PROPUESTA del spec, valor de trabajo pendiente de ratificar por Neo). */
export const CARE_LINK_PURGE_DAYS = 30;
/** Retención de la traza interna del enlace (`care_link_audit`, REQ-ENL15-008; valor de trabajo `M-2` de `/rama`, pendiente de ratificar por Neo). */
export const CARE_LINK_AUDIT_RETENTION_DAYS = 365;
/** Filas de `care_links` purgadas por transacción en el mantenimiento (por lotes, idempotente). */
export const CARE_LINK_PURGE_BATCH = 100;
/** Una versión nueva de una rutina de medicación no es elegible para el enlace durante estos días (MAG-E-01). */
export const CARE_LINK_MED_RECENT_VERSION_DAYS = 14;
/** Enlaces creados por titular y hora (REQ-ENL15-007; valor del spec). */
export const CARE_LINK_CREATES_PER_USER_PER_HOUR = 10;
/** Peticiones por IP y minuto al espacio público del enlace, contadas ANTES de resolver el token (REQ-ENL15-007, EDGE-015-047; respaldo de umbral alto). */
export const CARE_LINK_READS_PER_IP_PER_MINUTE = 30;
/** Escrituras (marcar y deshacer) por token y hora, contadas SOLO tras resolver un token válido (REQ-ENL15-007). */
export const CARE_LINK_WRITES_PER_TOKEN_PER_HOUR = 60;
/** Días que la lista del titular conserva visible un enlace vencido o revocado (REQ-ENL15-008). */
export const CARE_LINK_AUDIT_VISIBLE_DAYS = 30;
/** Tope de cuerpo (bytes) de las tres rutas públicas del enlace (B-1 de `/trinity`). */
export const CARE_LINK_PUBLIC_BODY_LIMIT_BYTES = 4096;
/** `instance` constante del espacio público del enlace (INV-ENL15-006): no contiene el token ni la ruta. */
export const CARE_LINK_PUBLIC_PROBLEM_INSTANCE = '/care-links';
