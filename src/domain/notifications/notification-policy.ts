/**
 * Reglas del Centro de Notificaciones (feature 016, Bloque B, T2221; `notification.schema.json` 0.1.1, `data-model.md`): el ÚNICO archivo de reglas del dominio de notificaciones. Funciones puras y deterministas, sin
 * I/O, sin `node:` ni reloj propio (el instante llega como argumento). Contiene el catálogo `type -> categoría`, la tabla CERRADA de `params` por `type` (INV-NOT16-001: una clave prohibida o ajena FALLA CERRADO,
 * es decir, la fila no se crea y la mutación de origen no se aborta), `TEXT_POLICY`, el rechazo de >= `NOTIFICATION_PARAM_MAX_DIGIT_RUN` dígitos y de patrones URL/esquema (EDGE-016-034), el formato fijo de
 * `target_ref` por `target_kind` (INV-NOT16-003), la coherencia `petName <=> pet_id` (INV-NOT16-007), las claves `dedupe_key` opacas (REQ-EMI16-011), el cursor sin firma de parseo estricto (EDGE-016-013), el
 * predicado de vigencia único (Q16-01 = A) y la réplica en código de los `CHECK` de la tabla para el repositorio en memoria (paridad, NFR-016-002).
 *
 * @implements REQ-NOT16-001, REQ-NOT16-009, REQ-NOT16-010, INV-NOT16-001, INV-NOT16-003, INV-NOT16-007, REQ-EMI16-011, NFR-016-002, NFR-016-004, STATE-NOTIF16-001, EDGE-016-013, EDGE-016-034, SC-016-003, SC-016-022, SC-016-023, SC-016-029
 */
import { satisfiesTextPolicy } from '../emergency/text-policy.ts';
import { isIsoCalendarDate, shiftIsoTimestamp } from '../shared/date-utils.ts';
import {
  NOTIFICATION_CURSOR_MAX_LENGTH,
  NOTIFICATION_DEDUPE_KEY_MAX,
  NOTIFICATION_PARAMS_MAX_BYTES,
  NOTIFICATION_PARAM_MAX_DIGIT_RUN,
  NOTIFICATION_RETENTION_READ_DAYS,
  NOTIFICATION_RETENTION_UNREAD_DAYS,
  NOTIFICATION_SOURCE_ID_MAX,
} from '../platform/feature-016-limits.ts';

export type NotificationCategory = 'ACTION_REQUIRED' | 'CAREGIVER' | 'ACTIVITY' | 'HEALTH_QR';
const NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = ['ACTION_REQUIRED', 'CAREGIVER', 'ACTIVITY', 'HEALTH_QR'];

/** Catálogo cerrado `type -> categoría` (Q16-02 = A). La pareja se valida aquí; la base solo acota la longitud de `type` (`/mifune` P5). */
export const NOTIFICATION_TYPE_CATEGORY = {
  CO_OWNER_INVITE_RECEIVED: 'ACTION_REQUIRED',
  HOUSEHOLD_INVITE_RECEIVED: 'ACTION_REQUIRED',
  OWNER_REQUEST_PENDING: 'ACTION_REQUIRED',
  CHIP_CLAIM_RECEIVED: 'ACTION_REQUIRED',
  DISPUTE_OPENED: 'ACTION_REQUIRED',
  DISPUTE_RESOLVED: 'ACTION_REQUIRED',
  ABSENCE_DISPUTE_AGAINST_ME: 'ACTION_REQUIRED',
  PROMOTED_TO_PRINCIPAL: 'ACTION_REQUIRED',
  CARE_DOSE_LOGGED: 'CAREGIVER',
  CARE_ROUTINE_DONE: 'CAREGIVER',
  CARE_DOSE_REVERTED: 'CAREGIVER',
  CARE_ROUTINE_OVERDUE: 'CAREGIVER',
  CARE_LINK_FIRST_USE: 'CAREGIVER',
  CARE_LINK_EXPIRING: 'CAREGIVER',
  RECORD_CREATED: 'ACTIVITY',
  ALBUM_PHOTO_ADDED: 'ACTIVITY',
  SCENE_CHANGED: 'ACTIVITY',
  INVITE_ACCEPTED: 'ACTIVITY',
  MEMBER_LEFT: 'ACTIVITY',
  OWNER_REQUEST_DECIDED: 'ACTIVITY',
  VACCINE_DUE_SOON: 'HEALTH_QR',
  DEWORMING_DUE_SOON: 'HEALTH_QR',
  QR_AUTO_DEACTIVATED: 'HEALTH_QR',
  QR_SCANNED: 'HEALTH_QR',
  // 023 (Bloque G, T3654, REQ-QRC23-002): el lector del QR dejó un contacto; aviso solo in-app a titulares, sin texto del lector (el detalle se abre en la ficha).
  QR_CONTACT_LEFT: 'HEALTH_QR',
} as const satisfies Record<string, NotificationCategory>;
export type NotificationType = keyof typeof NOTIFICATION_TYPE_CATEGORY;

/** Tipos que genera el barrido de mantenimiento (`REQ-EMI16-008`): el tope por destinatario no expulsa sus filas de menos de `NOTIFICATION_SWEEP_PROTECT_DAYS` (`REQ-EMI16-010`). */
export const NOTIFICATION_SWEEP_TYPES: readonly NotificationType[] = ['CARE_ROUTINE_OVERDUE', 'CARE_LINK_EXPIRING', 'VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON', 'CHIP_CLAIM_RECEIVED'];

export const NOTIFICATION_TARGET_KINDS = ['SOLICITUDES', 'PET', 'PET_CARE', 'PET_RECORDS', 'PET_ALBUM', 'PET_QR', 'HOUSEHOLD', 'ACCOUNT_NOTIFICATIONS'] as const;
export type NotificationTargetKind = (typeof NOTIFICATION_TARGET_KINDS)[number];
/** Destinos que llevan una mascota (`CHECK`: `pet_id` no nulo). */
const PET_TARGET_KINDS: readonly NotificationTargetKind[] = ['PET', 'PET_CARE', 'PET_RECORDS', 'PET_ALBUM', 'PET_QR'];
const NOTIFICATION_SOLICITUDES_ANCHORS = ['aprobaciones', 'co-propiedad', 'tipi', 'disputas'] as const;

export type NotificationParamKey = 'petName' | 'actorLabel' | 'routineName' | 'occurredAt';
export type NotificationParams = Readonly<Partial<Record<NotificationParamKey, string>>>;
interface ParamsRule {
  readonly required: readonly NotificationParamKey[];
  readonly optional: readonly NotificationParamKey[];
}
const NONE: ParamsRule = { required: [], optional: [] };
const P_ONLY: ParamsRule = { required: ['petName'], optional: [] };
const P_O: ParamsRule = { required: ['petName', 'occurredAt'], optional: [] };
const P_O_A: ParamsRule = { required: ['petName', 'occurredAt', 'actorLabel'], optional: [] };
const A_OPT_P: ParamsRule = { required: ['actorLabel'], optional: ['petName'] };

/**
 * Tabla CERRADA de `params` por `type` (INV-NOT16-001; `x-sdd-params-by-type` del contrato). `medicationName` y `doseText` no existen en ningún tipo (Q16-08 = B) y `routineName` solo en `CARE_ROUTINE_DONE`.
 * Una clave que no está en `required` ni en `optional` es PROHIBIDA. Una prueba compara esta tabla con el contrato para detectar deriva.
 */
export const NOTIFICATION_PARAMS_BY_TYPE: Readonly<Record<NotificationType, ParamsRule>> = {
  CO_OWNER_INVITE_RECEIVED: NONE,
  HOUSEHOLD_INVITE_RECEIVED: NONE,
  OWNER_REQUEST_PENDING: { required: ['petName'], optional: ['actorLabel'] },
  OWNER_REQUEST_DECIDED: { required: ['petName'], optional: ['actorLabel'] },
  CHIP_CLAIM_RECEIVED: P_ONLY,
  DISPUTE_OPENED: P_ONLY,
  DISPUTE_RESOLVED: P_ONLY,
  ABSENCE_DISPUTE_AGAINST_ME: P_ONLY,
  PROMOTED_TO_PRINCIPAL: P_ONLY,
  CARE_DOSE_LOGGED: P_O_A,
  CARE_DOSE_REVERTED: P_O_A,
  CARE_ROUTINE_DONE: { required: ['petName', 'occurredAt', 'actorLabel'], optional: ['routineName'] },
  CARE_ROUTINE_OVERDUE: P_O,
  CARE_LINK_FIRST_USE: P_O_A,
  CARE_LINK_EXPIRING: P_O,
  RECORD_CREATED: { required: ['petName', 'actorLabel'], optional: ['occurredAt'] },
  ALBUM_PHOTO_ADDED: { required: ['petName', 'actorLabel'], optional: [] },
  SCENE_CHANGED: A_OPT_P,
  INVITE_ACCEPTED: A_OPT_P,
  MEMBER_LEFT: A_OPT_P,
  VACCINE_DUE_SOON: P_O,
  DEWORMING_DUE_SOON: P_O,
  QR_AUTO_DEACTIVATED: P_O,
  QR_SCANNED: P_O,
  QR_CONTACT_LEFT: P_O,
};

const MAX_LENGTH: Readonly<Record<Exclude<NotificationParamKey, 'occurredAt'>, number>> = { petName: 60, actorLabel: 60, routineName: 80 };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const UUID_ANY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO_UTC_MS = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{3}Z$/;
const OCCURRED_AT = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z$/;

/** Instante UTC real con el patrón dado: formato estricto y fecha de calendario válida (sin `Date`: INV-ARCH-001; `2026-02-31` no existe). */
const isRealInstant = (text: string, pattern: RegExp): boolean => {
  const match = pattern.exec(text);
  return match !== null && isIsoCalendarDate(match[1] as string);
};
const DEDUPE_ALPHABET = /^[A-Za-z0-9:_.\-]+$/;
const URL_PATTERNS = ['://', 'www.', 'javascript:', 'mailto:'] as const;
/** Quita espacios, guiones, puntos, paréntesis y `+` antes de buscar secuencias de dígitos (EDGE-016-034). */
const DIGIT_SEPARATORS = /[\s\-.()+]/gu;

/** `true` si el UUID es de la versión 4 en minúsculas (formato de `target_ref`, INV-NOT16-003). */
const isUuidV4 = (value: unknown): boolean => typeof value === 'string' && UUID_V4.test(value);
/** `true` si `value` tiene la forma de un UUID (formato del id de una notificación en la ruta y en el cursor). */
export const isNotificationId = (value: unknown): value is string => typeof value === 'string' && UUID_ANY.test(value);

/** Formato fijo de `target_ref` por `target_kind` (tabla de `REQ-NOT16-009`). Un `kind` desconocido nunca es válido. */
export function isValidTargetRef(kind: NotificationTargetKind, ref: string | null): boolean {
  if (kind === 'SOLICITUDES') return ref === null || (NOTIFICATION_SOLICITUDES_ANCHORS as readonly string[]).includes(ref);
  if (kind === 'ACCOUNT_NOTIFICATIONS') return ref === null;
  if (PET_TARGET_KINDS.includes(kind) || kind === 'HOUSEHOLD') return isUuidV4(ref);
  return false;
}

export type NotificationRejection =
  | 'UNKNOWN_TYPE'
  | 'TARGET_INVALID'
  | 'TARGET_REF_INVALID'
  | 'DEDUPE_KEY_INVALID'
  | 'SOURCE_ID_INVALID'
  | 'DIRECTED_REFERENCE'
  | 'PARAMS_KEY_NOT_ALLOWED'
  | 'PARAMS_REQUIRED_MISSING'
  | 'PARAM_INVALID_VALUE'
  | 'PARAM_TEXT_POLICY'
  | 'PARAM_DIGIT_RUN'
  | 'PARAM_URL'
  | 'PARAM_TOO_LARGE'
  | 'PET_COHERENCE';

/** Clase de destinatario (`Matriz de destinatarios`): `MEMBER` (titular, co-propietario o miembro ACTIVE) o `DIRECTED` (solicitud dirigida: invitado o parte sin acceso). */
export type NotificationRecipientClass = 'MEMBER' | 'DIRECTED';

export interface NotificationDraft {
  readonly type: NotificationType;
  readonly recipientClass: NotificationRecipientClass;
  readonly target: { readonly kind: NotificationTargetKind; readonly ref: string | null };
  readonly petId: string | null;
  readonly householdId: string | null;
  readonly sourceId: string | null;
  readonly params: Readonly<Record<string, unknown>>;
  readonly dedupeKey: string;
}

export interface ValidNotification {
  readonly category: NotificationCategory;
  readonly type: NotificationType;
  readonly targetKind: NotificationTargetKind;
  readonly targetRef: string | null;
  readonly petId: string | null;
  readonly householdId: string | null;
  readonly sourceId: string | null;
  readonly params: NotificationParams;
  readonly dedupeKey: string;
}

export type NotificationValidation = { readonly ok: true; readonly value: ValidNotification } | { readonly ok: false; readonly reason: NotificationRejection };
const reject = (reason: NotificationRejection): NotificationValidation => ({ ok: false, reason });
const codePoints = (text: string): number => [...text].length;

/** Valida el valor de un parámetro de texto o de fecha; `null` = válido. */
function paramProblem(key: NotificationParamKey, value: unknown): NotificationRejection | null {
  if (typeof value !== 'string') return 'PARAM_INVALID_VALUE';
  if (key === 'occurredAt') return isRealInstant(value, OCCURRED_AT) ? null : 'PARAM_INVALID_VALUE';
  if (!satisfiesTextPolicy(value)) return 'PARAM_TEXT_POLICY';
  if (codePoints(value) > MAX_LENGTH[key]) return 'PARAM_INVALID_VALUE';
  if (new RegExp(`\\p{Nd}{${NOTIFICATION_PARAM_MAX_DIGIT_RUN},}`, 'u').test(value.replace(DIGIT_SEPARATORS, ''))) return 'PARAM_DIGIT_RUN';
  const lower = value.toLowerCase();
  return URL_PATTERNS.some((pattern) => lower.includes(pattern)) ? 'PARAM_URL' : null;
}

/**
 * Valida un borrador de notificación y devuelve los campos que persiste el repositorio (o el motivo de rechazo). FALLA CERRADO: el emisor, ante `ok: false`, NO crea la fila y NO aborta la mutación de origen
 * (INV-NOT16-001; solo cuenta el rechazo, sin identificadores). No decide destinatarios ni preferencias: eso es del emisor (Bloque C).
 */
export function validateNotificationDraft(draft: NotificationDraft): NotificationValidation {
  if (!Object.hasOwn(NOTIFICATION_TYPE_CATEGORY, draft.type)) return reject('UNKNOWN_TYPE');
  const category: NotificationCategory = NOTIFICATION_TYPE_CATEGORY[draft.type];
  const { kind, ref } = draft.target;
  if (!(NOTIFICATION_TARGET_KINDS as readonly string[]).includes(kind)) return reject('TARGET_INVALID');
  if (!isValidTargetRef(kind, ref)) return reject('TARGET_REF_INVALID');
  if (draft.dedupeKey.length < 1 || draft.dedupeKey.length > NOTIFICATION_DEDUPE_KEY_MAX || !DEDUPE_ALPHABET.test(draft.dedupeKey)) return reject('DEDUPE_KEY_INVALID');
  if (draft.sourceId !== null && (draft.sourceId.length < 1 || draft.sourceId.length > NOTIFICATION_SOURCE_ID_MAX)) return reject('SOURCE_ID_INVALID');

  const keys = Object.keys(draft.params);
  if (draft.recipientClass === 'DIRECTED') {
    // Clase solicitud dirigida: aviso genérico, sin mascota, hogar ni nombre (INV-NOT16-007); el detalle vive en Solicitudes.
    if (category !== 'ACTION_REQUIRED' || draft.petId !== null || draft.householdId !== null || keys.length > 0 || kind !== 'SOLICITUDES') return reject('DIRECTED_REFERENCE');
  } else {
    const rule = NOTIFICATION_PARAMS_BY_TYPE[draft.type];
    const allowed = new Set<string>([...rule.required, ...rule.optional]);
    if (keys.some((key) => !allowed.has(key))) return reject('PARAMS_KEY_NOT_ALLOWED');
    if (rule.required.some((key) => !Object.hasOwn(draft.params, key))) return reject('PARAMS_REQUIRED_MISSING');
    for (const key of keys as NotificationParamKey[]) {
      const problem = paramProblem(key, draft.params[key]);
      if (problem !== null) return reject(problem);
    }
    if (new TextEncoder().encode(JSON.stringify(draft.params)).length > NOTIFICATION_PARAMS_MAX_BYTES) return reject('PARAM_TOO_LARGE');
    // petName presente <=> pet_id no nulo; PET* exige pet_id; HOUSEHOLD exige household_id (INV-NOT16-007, mismos CHECK que la base).
    if (Object.hasOwn(draft.params, 'petName') !== (draft.petId !== null)) return reject('PET_COHERENCE');
    if (PET_TARGET_KINDS.includes(kind) && draft.petId === null) return reject('PET_COHERENCE');
    if (kind === 'HOUSEHOLD' && draft.householdId === null) return reject('PET_COHERENCE');
  }
  return {
    ok: true,
    value: { category, type: draft.type, targetKind: kind, targetRef: ref, petId: draft.petId, householdId: draft.householdId, sourceId: draft.sourceId, params: { ...(draft.params as NotificationParams) }, dedupeKey: draft.dedupeKey },
  };
}

/** Campos de la fila que comprueban los `CHECK` de la tabla (paridad con SQLite y PostgreSQL, NFR-016-002). */
export interface NotificationRowShape {
  readonly id: string;
  readonly category: string;
  readonly type: string;
  readonly targetKind: string;
  readonly targetRef: string | null;
  readonly petId: string | null;
  readonly householdId: string | null;
  readonly sourceId: string | null;
  readonly params: Readonly<Record<string, unknown>>;
  readonly dedupeKey: string;
}

/**
 * Réplica en código de los `CHECK` de `notifications` (`0047`/`0043`) para el repositorio en memoria: devuelve el nombre del primer `CHECK` incumplido o `null`. Longitudes en caracteres (puntos de código),
 * como `length()` de SQLite y de PostgreSQL.
 */
export function notificationRowViolation(row: NotificationRowShape): string | null {
  const length = (text: string): number => codePoints(text);
  if (length(row.id) !== 36) return 'id';
  if (!(NOTIFICATION_CATEGORIES as readonly string[]).includes(row.category)) return 'category';
  if (length(row.type) < 1 || length(row.type) > 40) return 'type';
  if (!(NOTIFICATION_TARGET_KINDS as readonly string[]).includes(row.targetKind)) return 'target_kind';
  if (row.targetRef !== null && (length(row.targetRef) < 1 || length(row.targetRef) > 36)) return 'target_ref';
  if (row.sourceId !== null && (length(row.sourceId) < 1 || length(row.sourceId) > NOTIFICATION_SOURCE_ID_MAX)) return 'source_id';
  if (length(JSON.stringify(row.params)) > NOTIFICATION_PARAMS_MAX_BYTES) return 'params';
  if (length(row.dedupeKey) < 1 || length(row.dedupeKey) > NOTIFICATION_DEDUPE_KEY_MAX) return 'dedupe_key';
  if (PET_TARGET_KINDS.includes(row.targetKind as NotificationTargetKind) && row.petId === null) return 'target_kind_pet';
  if (row.targetKind === 'HOUSEHOLD' && row.householdId === null) return 'target_kind_household';
  return null;
}

export interface NotificationCursor {
  readonly createdAt: string;
  readonly id: string;
}

const toBase64Url = (text: string): string => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Cursor opaco keyset `base64url({createdAt, id})` SIN firma y sin `recipient` ni `section` (la consulta siempre filtra por la sesión y toma `section` de la petición). */
export function encodeNotificationCursor(cursor: NotificationCursor): string {
  return toBase64Url(JSON.stringify({ createdAt: cursor.createdAt, id: cursor.id }));
}

/** Decodifica con parseo ESTRICTO (longitud, alfabeto, forma exacta, ISO-8601 UTC real y UUID); cualquier otra cosa devuelve `null` (422 `ERR-NOT16-INVALID-CURSOR`). */
export function decodeNotificationCursor(raw: string): NotificationCursor | null {
  if (raw.length < 1 || raw.length > NOTIFICATION_CURSOR_MAX_LENGTH || !/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  let parsed: unknown;
  try {
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    parsed = JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)));
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const keys = Object.keys(parsed).sort();
  if (keys.length !== 2 || keys[0] !== 'createdAt' || keys[1] !== 'id') return null;
  const { createdAt, id } = parsed as { createdAt: unknown; id: unknown };
  if (typeof createdAt !== 'string' || !isRealInstant(createdAt, ISO_UTC_MS)) return null;
  if (!isNotificationId(id)) return null;
  return { createdAt, id };
}

const DAY_MS = 86_400_000;
const minus = (nowIso: string, days: number): string => shiftIsoTimestamp(nowIso, -days * DAY_MS);

/** Cortes del predicado de vigencia único (Q16-01 = A): vencida si `created_at < createdBefore` o `read_at < readBefore` (y no es una `ACTION_REQUIRED` abierta). */
export function notificationCutoffs(nowIso: string): { readonly createdBefore: string; readonly readBefore: string } {
  return { createdBefore: minus(nowIso, NOTIFICATION_RETENTION_UNREAD_DAYS), readBefore: minus(nowIso, NOTIFICATION_RETENTION_READ_DAYS) };
}

interface LifecycleShape {
  readonly category: string;
  readonly createdAt: string;
  readonly readAt: string | null;
  readonly resolvedAt: string | null;
}

/** Pendiente de acción (Q16-05 = C): `ACTION_REQUIRED` cuya fuente sigue abierta, aunque esté leída. */
export const isOpenAction = (row: Pick<LifecycleShape, 'category' | 'resolvedAt'>): boolean => row.category === 'ACTION_REQUIRED' && row.resolvedAt === null;

/** Predicado de vigencia único: una fila vigente se lista, cuenta y lee; una vencida no, aunque la purga no haya corrido. Una `ACTION_REQUIRED` abierta nunca vence. */
export function isNotificationAlive(row: LifecycleShape, nowIso: string): boolean {
  if (isOpenAction(row)) return true;
  const { createdBefore, readBefore } = notificationCutoffs(nowIso);
  return row.createdAt >= createdBefore && (row.readAt === null || row.readAt >= readBefore);
}

/**
 * `params` de un aviso tras la baja o la salida del hogar del actor (`Q16-16` = B, REQ-RET16-003): `actorLabel` pasa a `label` («Un miembro de tu Tipi»). `null` = el aviso no lleva `actorLabel` (nada que cambiar).
 * Si la sustitución superara el tope de `params` (la etiqueta nueva es más larga que un nombre muy corto) se retira la clave: nunca se persiste un nombre y la baja de la cuenta nunca falla por un `CHECK`.
 */
export function paramsWithoutActorName(params: NotificationParams, label: string): NotificationParams | null {
  if (params.actorLabel === undefined) return null;
  const replaced: NotificationParams = { ...params, actorLabel: label };
  if (new TextEncoder().encode(JSON.stringify(replaced)).length <= NOTIFICATION_PARAMS_MAX_BYTES) return replaced;
  return Object.fromEntries(Object.entries(params).filter(([key]) => key !== 'actorLabel')) as NotificationParams;
}

/** Estado derivado de `STATE-NOTIF16-001` mientras la fila existe (`PURGED` es la fila ausente). */
export function deriveNotificationState(row: { readonly readAt: string | null }): 'UNREAD' | 'READ' {
  return row.readAt === null ? 'UNREAD' : 'READ';
}
