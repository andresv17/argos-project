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

/**
 * Bloque F (#91, T2074): parámetro `care.absence_min_inactive_days` (Q15-09 = A, decisión de Neo 2026-11-29). El PISO 14 es inamovible (con TTL de 7 días el mínimo físico ya es 14); el máximo es 180.
 * CAMBIO DE COMPORTAMIENTO DECLARADO (H-F2, decisión 3 = A de Neo): el defecto pasa de 14 (`ABSENCE_MIN_INACTIVE_DAYS` de 012, que queda solo como defecto de código del evaluador puro) a 30 para
 * toda disputa NUEVA. La «siembra» es la fila AUSENTE de `platform_parameters` (sin migración, `data-model.md` Bloque F): un valor ausente, ilegible o fuera de rango rige como 30, nunca por debajo de 14.
 * Una disputa ya abierta conserva su disparador sellado.
 */
export const ABSENCE_MIN_INACTIVE_DAYS_MAX = 180;
export const ABSENCE_MIN_INACTIVE_DAYS_FLOOR = 14;
export const ABSENCE_MIN_INACTIVE_DAYS_DEFAULT = 30;
/** Aviso previo del arbitraje por administrador único, en horas (Q15-10 = B, D8 = A: 5 días); lo usa T2077. */
export const ADMIN_SOLO_NOTICE_HOURS = 120;
/** Habilitaciones del arbitraje solitario por disputa (RD-09; lo usa T2077). */
export const ADMIN_SOLO_ENABLES_PER_DISPUTE = 2;
/**
 * Límites de tasa de la gobernanza de `/admin` (T2075, TRI-F-28..30, M-2): por administrador autenticado e IP efectiva, ventana móvil en memoria de la instancia. Se aplican ANTES de la reverificación y del
 * consumo del grant y cuentan también los intentos fallidos; un rechazo por CSRF o por rol no los consume. `createGovernanceStepUp` y `setAdministratorPersonId` tienen cubos propios.
 */
export const ADMIN_GOVERNANCE_STEPUP_LIMIT = { maxAttempts: 60, windowMinutes: 15 } as const;
export const ADMIN_PERSON_ID_WRITE_LIMIT = { maxAttempts: 30, windowMinutes: 15 } as const;
/**
 * Límites de tasa del arbitraje solitario (T2077; contrato 0.3.0: 429 al final del orden en habilitar/ejecutar, y límite propio MÁS HOLGADO al cancelar, B-4): por administrador autenticado e IP efectiva.
 */
export const ADMIN_SOLO_ACTION_LIMIT = { maxAttempts: 30, windowMinutes: 15 } as const;
export const ADMIN_SOLO_CANCEL_LIMIT = { maxAttempts: 120, windowMinutes: 15 } as const;

/**
 * Bloque G (#111, T2093; REQ-PUB15-002, REQ-PUB15-003, REQ-PUB15-004): cifras de las métricas públicas y de las visitas por fuente. Umbral y lista blanca son claves editables del catálogo de `/admin` (D-G1 = SÍ de Neo,
 * `public.stats_threshold` y `public.promo_sources`); aquí viven sus defectos y límites, y los límites que NO son del catálogo (limitador, caché, retención).
 */
export const PUBLIC_STATS_THRESHOLD_DEFAULT = 50;
export const PUBLIC_STATS_THRESHOLD_MIN = 10;
export const PUBLIC_STATS_THRESHOLD_MAX = 10000;
/** Paso del redondeo a la baja de las cifras públicas (VR-1). */
export const PUBLIC_STATS_ROUNDING_STEP = 10;
/** Caché de servidor de la respuesta ya filtrada (REQ-PUB15-002). */
export const PUBLIC_STATS_CACHE_SECONDS = 3600;
export const PROMO_SOURCES_DEFAULT = 'instagram,facebook,whatsapp,folleto,veterinaria';
/** Tope de fuentes editables distintas (`OTRAS` es reservada y no cuenta, H-RAMA-T2090-08). */
export const PROMO_SRC_MAX_DISTINCT = 20;
export const PROMO_SRC_MAX_LENGTH = 24;
/** Cubeta reservada de las fuentes inválidas o retiradas; no es editable ni se ofrece para QR. */
export const PROMO_OTHERS_BUCKET = 'OTRAS';
/** Retención de `promo_visits` (VR-3): se purgan las filas con `day < hoy_Bogotá − 400`. */
export const PROMO_VISITS_RETENTION_DAYS = 400;
/** Limitador de `POST /api/public/visits`: ventana de 24 h por IP (HMAC efímero), tope de POST por ventana. */
export const PROMO_VISITS_PER_IP_PER_DAY = 600;
export const PROMO_VISITS_WINDOW_HOURS = 24;
/** Tope de claves HMAC distintas del limitador de visitas en memoria (mapa acotado; descarta la menos reciente). */
export const PROMO_VISITS_MAX_TRACKED_IPS = 50_000;
