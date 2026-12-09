/**
 * Constantes de la Feature 016 (Centro de Notificaciones Tipi), Bloque B (#95): un solo lugar para los números (INV-ARCH-006). Sin I/O. Los valores marcados «firmado» los fijó Neo (Nivel 2) el 2026-11-30
 * (`Q16-01`, `Q16-04`, `Q16-07` y las cifras de `spec.md`, «Decisiones firmadas por Neo»). Este archivo crece por bloque: solo se declaran las que el código usa en runtime.
 *
 * @implements INV-ARCH-006, REQ-NOT16-003, REQ-EMI16-010, REQ-RET16-001, NFR-016-004, NFR-016-005, INV-NOT16-001
 */
import { HOUSEHOLD_PHRASE } from '../shared/terms.ts';

/** Retención de una notificación leída, en días desde `read_at` (`Q16-01` = A, firmado). */
export const NOTIFICATION_RETENTION_READ_DAYS = 30;
/** Vida máxima de una notificación, en días desde `created_at` (`Q16-01` = A, firmado). */
export const NOTIFICATION_RETENTION_UNREAD_DAYS = 60;
/** Tamaño de página por defecto de la bandeja (`Q16-04` = A, firmado). */
export const NOTIFICATION_PAGE_DEFAULT = 10;
/** Tamaño máximo de página de la bandeja (`Q16-04` = A, firmado). */
export const NOTIFICATION_PAGE_MAX = 30;
/** Tope de la insignia numérica: sobre este número la SPA muestra `99+` (REQ-NOT16-008). */
export const NOTIFICATION_BADGE_CAP = 99;
/** Tamaño máximo de `params` serializado, en bytes UTF-8 (`CHECK (length(params) <= 512)` en la base). */
export const NOTIFICATION_PARAMS_MAX_BYTES = 512;
/** Un texto de `params` con esta cantidad (o más) de dígitos consecutivos, tras quitar separadores, se rechaza (microchip y teléfono; firmado). */
export const NOTIFICATION_PARAM_MAX_DIGIT_RUN = 7;
/** Tope de notificaciones por destinatario (firmado). */
export const NOTIFICATION_MAX_PER_RECIPIENT = 500;
/** Longitud máxima del cursor opaco (`NotificationPage.nextCursor`). */
export const NOTIFICATION_CURSOR_MAX_LENGTH = 200;
/** Longitud máxima de `dedupe_key` y de `source_id` (`CHECK` de la base). */
export const NOTIFICATION_DEDUPE_KEY_MAX = 128;
export const NOTIFICATION_SOURCE_ID_MAX = 64;
/** Cifras del limitador por usuario, por minuto y por instancia (firmadas): lecturas, mutaciones y respuestas `404`. */
export const NOTIFICATION_RATE_READ_PER_MIN = 120;
export const NOTIFICATION_RATE_MUTATE_PER_MIN = 60;
export const NOTIFICATION_RATE_NOTFOUND_PER_MIN = 30;
/** Ventana del limitador, en milisegundos. */
export const NOTIFICATION_RATE_WINDOW_MS = 60_000;
/** Ventana de emisión de los barridos (firmado; siempre menor que la retención mínima de 30 días). */
export const NOTIFICATION_SWEEP_LOOKBACK_DAYS = 14;
/** Plazo de la emisión best-effort fuera de la ruta crítica (firmado). */
export const NOTIFICATION_BESTEFFORT_TIMEOUT_MS = 2000;

/** `lock_timeout` corto de cada lote del barrido de notificaciones, en milisegundos (`REQ-EMI16-008`; propuesta de `/rama`: 2 s). Ante `55P03` el paso termina y reintenta en la siguiente pasada. */
export const NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS = 2000;
/** Tamaño máximo de un lote del barrido y de la purga (una UoW por lote, nunca una global; `REQ-EMI16-008`, `REQ-RET16-001`). */
export const NOTIFICATION_PURGE_BATCH = 500;
/** Presupuesto de tiempo de cada paso del barrido, en milisegundos (no supera `statement_timeout` = 10 s, T2286; decisión de Neo b = A); agotado, el paso termina y continúa en la siguiente pasada (`EDGE-016-032`). */
export const NOTIFICATION_SWEEP_STEP_BUDGET_MS = 10_000;
/** Antelación del aviso `CARE_LINK_EXPIRING` respecto del vencimiento del enlace temporal, en horas (`Q16-09` = A: 24 h antes). */
export const NOTIFICATION_LINK_EXPIRING_HOURS = 24;
/** Etiqueta constante del enlace temporal en `actorLabel` (`Q16-10` = B): sin `care_link_id`, sin token ni hash. */
export const NOTIFICATION_CARE_LINK_ACTOR_LABEL = 'Cuidador temporal';
/** Texto que sustituye a `actorLabel` tras la baja del actor (`Q16-16` = B). */
export const NOTIFICATION_DELETED_ACTOR_LABEL = `Un miembro de tu ${HOUSEHOLD_PHRASE.s}`;

/** Antelación del aviso `VACCINE_DUE_SOON`/`DEWORMING_DUE_SOON`: la del umbral `DUE_SOON` del evaluador sanitario vigente (STATE-ALERT-001, `daysRemaining <= 15`); NO es una regla clínica nueva (`REQ-EMI16-005`). */
export const NOTIFICATION_DUE_SOON_THRESHOLD_DAYS = 15;
/** Constante derivada (Bloque D, `REQ-EMI16-010`): el tope por destinatario nunca expulsa una fila de barrido con `created_at >= now − 29 d` (14 de ventana + 15 de antelación; siempre menor que la retención mínima de 30). */
export const NOTIFICATION_SWEEP_PROTECT_DAYS = NOTIFICATION_SWEEP_LOOKBACK_DAYS + NOTIFICATION_DUE_SOON_THRESHOLD_DAYS;
/** Ventana FIJA (bucket) de coalescencia en memoria de `QR_SCANNED`, en minutos (`REQ-EMI16-009`, `REQ-EMI16-011`): `bucket = floor(epoch_ms / (60 × 60 000))`. */
export const QR_SCANNED_COALESCE_MINUTES = 60;
