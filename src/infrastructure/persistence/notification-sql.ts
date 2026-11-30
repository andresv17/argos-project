/**
 * SQL común de `notifications` para SQLite y PostgreSQL (feature 016, Bloque B, T2222): UNA sola redacción de los predicados de acceso y de vigencia y de cada sentencia (REQ-NOT16-010: lista, resumen, lectura y
 * «marcar todo» comparten la misma condición, expresada como `EXISTS` dentro de la MISMA sentencia: una consulta por página, sin N+1, NFR-016-004). Los marcadores de posición los entrega cada motor
 * (`?` en SQLite, `$n` en PostgreSQL) y se piden SIEMPRE en el orden en que aparecen en el texto. Solo SQL estándar compartido por ambos motores.
 *
 * @implements REQ-NOT16-002, REQ-NOT16-010, REQ-NOT16-011, INV-NOT16-002, NFR-016-004, EDGE-016-033, SC-016-003, SC-016-027
 */
import type { NotificationCategory, NotificationParams, NotificationTargetKind } from '../../domain/notifications/notification-policy.ts';
import { NOTIFICATION_SWEEP_TYPES, notificationCutoffs } from '../../domain/notifications/notification-policy.ts';
import type { NotificationListQuery, NotificationRecord } from '../../application/ports/notification.port.ts';

/** Registra un valor y devuelve su marcador de posición. */
export type Placeholder = (value: string | number) => string;

const NOTIFICATION_COLUMNS =
  'notifications.id, notifications.recipient_user_id, notifications.category, notifications.type, notifications.target_kind, notifications.target_ref, notifications.pet_id, notifications.household_id, notifications.source_id, notifications.params, notifications.dedupe_key, notifications.created_at, notifications.read_at, notifications.resolved_at, notifications.actor_user_id';
/** Columnas sin prefijo para `RETURNING` (la sentencia `UPDATE` no admite alias en todos los motores). */
const NOTIFICATION_RETURNING = NOTIFICATION_COLUMNS.split('notifications.').join('');

/** `ACTION_REQUIRED` cuya fuente sigue abierta (Q16-05 = C). */
const OPEN_ACTION = "(notifications.category = 'ACTION_REQUIRED' AND notifications.resolved_at IS NULL)";

/**
 * Predicado de ACCESO único (REQ-NOT16-010): sin mascota, o propietario principal o co-propietario ACTIVE de ella (para `ACTIVITY`, también miembro ACTIVE de un hogar al que está asignada); y sin hogar, o miembro
 * ACTIVE de ese hogar. La clase *solicitud dirigida* (ambos nulos) pasa. No lleva parámetros.
 */
const ACCESS_PREDICATE = `(
  (notifications.pet_id IS NULL OR EXISTS (
    SELECT 1 FROM pets np WHERE np.id = notifications.pet_id AND (
      np.owner_user_id = notifications.recipient_user_id
      OR EXISTS (SELECT 1 FROM pet_co_owners nc WHERE nc.pet_id = np.id AND nc.user_id = notifications.recipient_user_id AND nc.status = 'ACTIVE')
      OR (notifications.category = 'ACTIVITY' AND EXISTS (
        SELECT 1 FROM pet_assignments na WHERE na.pet_id = np.id AND EXISTS (
          SELECT 1 FROM household_members nm WHERE nm.household_id = na.household_id AND nm.user_id = notifications.recipient_user_id AND nm.status = 'ACTIVE')))))
  )
  AND (notifications.household_id IS NULL OR EXISTS (
    SELECT 1 FROM household_members nh WHERE nh.household_id = notifications.household_id AND nh.user_id = notifications.recipient_user_id AND nh.status = 'ACTIVE'))
)`;

/** Predicado de VIGENCIA único (Q16-01 = A): vigente = (creada hace menos de 60 días Y, si se leyó, leída hace menos de 30) O pendiente abierta. */
function alivePredicate(ph: Placeholder, nowIso: string): string {
  const { createdBefore, readBefore } = notificationCutoffs(nowIso);
  return `((notifications.created_at >= ${ph(createdBefore)} AND (notifications.read_at IS NULL OR notifications.read_at >= ${ph(readBefore)})) OR ${OPEN_ACTION})`;
}

/**
 * Predicado de VENCIMIENTO de la purga (Q16-01 = A, REQ-RET16-001): el complemento exacto de `alivePredicate` escrito en forma positiva para que cada rama use su índice (`created_at` y `read_at`):
 * `created_at < now−60d OR read_at < now−30d`, salvo una `ACTION_REQUIRED` con fuente abierta (`resolved_at IS NULL`), que nunca vence (EDGE-016-033). Mismos cortes que lista, resumen y lectura (`notificationCutoffs`).
 */
export function expiredPredicate(ph: Placeholder, nowIso: string): string {
  const { createdBefore, readBefore } = notificationCutoffs(nowIso);
  return `((notifications.created_at < ${ph(createdBefore)} OR (notifications.read_at IS NOT NULL AND notifications.read_at < ${ph(readBefore)})) AND NOT ${OPEN_ACTION})`;
}

export interface BuiltSql {
  readonly sql: string;
  readonly values: Array<string | number>;
}
export type PlaceholderStyle = (index: number) => string;
export const QUESTION: PlaceholderStyle = () => '?';
export const DOLLAR: PlaceholderStyle = (index) => `$${index}`;

const builder = (style: PlaceholderStyle): { ph: Placeholder; values: Array<string | number> } => {
  const values: Array<string | number> = [];
  return {
    values,
    ph: (value) => {
      values.push(value);
      return style(values.length);
    },
  };
};

export function listSql(style: PlaceholderStyle, query: NotificationListQuery): BuiltSql {
  const { ph, values } = builder(style);
  const recipient = ph(query.recipientUserId);
  const alive = alivePredicate(ph, query.nowIso);
  const section = query.section === 'all' ? '' : query.section === 'pending' ? `AND ${OPEN_ACTION}` : `AND NOT ${OPEN_ACTION}`;
  const after = query.after === null ? '' : `AND (notifications.created_at < ${ph(query.after.createdAt)} OR (notifications.created_at = ${ph(query.after.createdAt)} AND notifications.id < ${ph(query.after.id)}))`;
  const sql = `SELECT ${NOTIFICATION_COLUMNS} FROM notifications WHERE notifications.recipient_user_id = ${recipient} AND ${alive} AND ${ACCESS_PREDICATE} ${section} ${after} ORDER BY notifications.created_at DESC, notifications.id DESC LIMIT ${ph(query.limit)}`;
  return { sql, values };
}

export function summarySql(style: PlaceholderStyle, recipientUserId: string, nowIso: string): BuiltSql {
  const { ph, values } = builder(style);
  const recipient = ph(recipientUserId);
  const alive = alivePredicate(ph, nowIso);
  const sql = `SELECT
  COALESCE(SUM(CASE WHEN notifications.read_at IS NULL THEN 1 ELSE 0 END), 0) AS unread,
  COALESCE(SUM(CASE WHEN ${OPEN_ACTION} THEN 1 ELSE 0 END), 0) AS pending_action,
  COALESCE(SUM(CASE WHEN notifications.read_at IS NULL OR ${OPEN_ACTION} THEN 1 ELSE 0 END), 0) AS attention
  FROM notifications WHERE notifications.recipient_user_id = ${recipient} AND ${alive} AND ${ACCESS_PREDICATE}`;
  return { sql, values };
}

/** `UPDATE … RETURNING` atómico de `markNotificationRead` (REQ-NOT16-011): id, destinatario, acceso y vigencia en UNA sentencia. */
export function markReadSql(style: PlaceholderStyle, id: string, recipientUserId: string, nowIso: string): BuiltSql {
  const { ph, values } = builder(style);
  const now = ph(nowIso);
  const where = `notifications.id = ${ph(id)} AND notifications.recipient_user_id = ${ph(recipientUserId)} AND ${alivePredicate(ph, nowIso)} AND ${ACCESS_PREDICATE}`;
  return { sql: `UPDATE notifications SET read_at = COALESCE(read_at, ${now}) WHERE ${where} RETURNING ${NOTIFICATION_RETURNING}`, values };
}

export function markAllReadSql(style: PlaceholderStyle, recipientUserId: string, nowIso: string): BuiltSql {
  const { ph, values } = builder(style);
  const now = ph(nowIso);
  const where = `notifications.recipient_user_id = ${ph(recipientUserId)} AND notifications.read_at IS NULL AND NOT ${OPEN_ACTION} AND ${alivePredicate(ph, nowIso)} AND ${ACCESS_PREDICATE}`;
  return { sql: `UPDATE notifications SET read_at = ${now} WHERE ${where}`, values };
}

export function resolveBySourceSql(style: PlaceholderStyle, sourceId: string, nowIso: string): BuiltSql {
  const { ph, values } = builder(style);
  const resolved = ph(nowIso);
  const read = ph(nowIso);
  return { sql: `UPDATE notifications SET resolved_at = ${resolved}, read_at = COALESCE(read_at, ${read}) WHERE source_id = ${ph(sourceId)} AND ${OPEN_ACTION}`, values };
}

/**
 * Candidata a descartarse por el tope (REQ-EMI16-010): primero las leídas, luego las no leídas informativas, de más antigua a más nueva; nunca una `ACTION_REQUIRED` abierta ni una fila de tipo de barrido
 * con `created_at >= protectedSince` (`NOTIFICATION_SWEEP_PROTECT_DAYS`: su ocurrencia puede seguir en la ventana del barrido y se reemitiría).
 */
export function evictionCandidateSql(style: PlaceholderStyle, recipientUserId: string, protectedSince: string): BuiltSql {
  const { ph, values } = builder(style);
  const sweepTypes = NOTIFICATION_SWEEP_TYPES.map((type) => `'${type}'`).join(', ');
  const recipient = ph(recipientUserId);
  const since = ph(protectedSince);
  return {
    sql: `SELECT notifications.id FROM notifications WHERE notifications.recipient_user_id = ${recipient} AND NOT ${OPEN_ACTION} AND NOT (notifications.type IN (${sweepTypes}) AND notifications.created_at >= ${since}) ORDER BY (notifications.read_at IS NULL) ASC, notifications.created_at ASC, notifications.id ASC LIMIT 1`,
    values,
  };
}

/** Un lote de la purga (SQLite): `DELETE` de hasta `limit` filas vencidas. PostgreSQL usa `ctid` en `postgres-maintenance.ts` con el MISMO `expiredPredicate`. */
export function purgeBatchSql(style: PlaceholderStyle, nowIso: string, limit: number): BuiltSql {
  const { ph, values } = builder(style);
  const expired = expiredPredicate(ph, nowIso);
  return { sql: `DELETE FROM notifications WHERE id IN (SELECT notifications.id FROM notifications WHERE ${expired} LIMIT ${ph(limit)})`, values };
}

/** Acota un borrado por pérdida de acceso (REQ-RET16-003): al menos un criterio; todos se combinan con AND. */
export interface AccessLossScope {
  readonly recipientUserId?: string;
  readonly petId?: string;
  readonly householdId?: string;
}

/**
 * Borra, dentro del alcance dado, las filas a las que el destinatario YA NO tiene acceso: es el espejo físico de `ACCESS_PREDICATE` (la misma condición que hace responder 404 en lectura), de modo que la
 * pérdida de acceso y el borrado no pueden divergir. Se ejecuta en la MISMA transacción del cambio de acceso.
 */
export function deleteWithoutAccessSql(style: PlaceholderStyle, scope: AccessLossScope): BuiltSql {
  const { ph, values } = builder(style);
  const parts: string[] = [];
  if (scope.recipientUserId !== undefined) parts.push(`notifications.recipient_user_id = ${ph(scope.recipientUserId)}`);
  if (scope.petId !== undefined) parts.push(`notifications.pet_id = ${ph(scope.petId)}`);
  if (scope.householdId !== undefined) parts.push(`notifications.household_id = ${ph(scope.householdId)}`);
  if (parts.length === 0) throw new RangeError('El borrado por pérdida de acceso exige un alcance.');
  return { sql: `DELETE FROM notifications WHERE id IN (SELECT notifications.id FROM notifications WHERE ${parts.join(' AND ')} AND NOT ${ACCESS_PREDICATE})`, values };
}

/** Avisos con el actor dado, acotados al hogar (los del hogar y los de actividad de sus mascotas asignadas) o sin acotar (baja de la cuenta). Solo `id` y `params`. */
export function actorRowsSql(style: PlaceholderStyle, actorUserId: string, householdId: string | null): BuiltSql {
  const { ph, values } = builder(style);
  const actor = ph(actorUserId);
  const scope = householdId === null ? '' : ` AND (notifications.household_id = ${ph(householdId)} OR (notifications.category = 'ACTIVITY' AND notifications.pet_id IN (SELECT pa.pet_id FROM pet_assignments pa WHERE pa.household_id = ${ph(householdId)})))`;
  return { sql: `SELECT notifications.id, notifications.params FROM notifications WHERE notifications.actor_user_id = ${actor}${scope}`, values };
}

export const INSERT_COLUMNS = 'id, recipient_user_id, category, type, target_kind, target_ref, pet_id, household_id, source_id, params, dedupe_key, created_at, read_at, resolved_at, actor_user_id';
/** Valores de una fila para `INSERT` (orden de `INSERT_COLUMNS`). */
export const insertValues = (r: NotificationRecord): Array<string | null> => [
  r.id,
  r.recipientUserId,
  r.category,
  r.type,
  r.targetKind,
  r.targetRef,
  r.petId,
  r.householdId,
  r.sourceId,
  JSON.stringify(r.params),
  r.dedupeKey,
  r.createdAt,
  r.readAt,
  r.resolvedAt,
  r.actorUserId,
];

const text = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));
/** Fila de la base (snake_case) a registro del puerto. */
export function toNotificationRecord(row: Record<string, unknown>): NotificationRecord {
  return {
    id: String(row['id']),
    recipientUserId: String(row['recipient_user_id']),
    category: String(row['category']) as NotificationCategory,
    type: String(row['type']),
    targetKind: String(row['target_kind']) as NotificationTargetKind,
    targetRef: text(row['target_ref']),
    petId: text(row['pet_id']),
    householdId: text(row['household_id']),
    sourceId: text(row['source_id']),
    params: JSON.parse(String(row['params'])) as NotificationParams,
    dedupeKey: String(row['dedupe_key']),
    createdAt: String(row['created_at']),
    readAt: text(row['read_at']),
    resolvedAt: text(row['resolved_at']),
    actorUserId: text(row['actor_user_id']),
  };
}
