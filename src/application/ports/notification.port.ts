/**
 * Puerto del repositorio de notificaciones (feature 016, Bloque B, T2221; REQ-NOT16-001, REQ-NOT16-010, REQ-NOT16-011): UN ÚNICO puerto para los tres motores (memoria, SQLite, PostgreSQL) con el mismo comportamiento
 * observable (`NFR-016-002`). Los métodos de PREFERENCIAS se añaden a este mismo puerto en T2252 (la tabla `notification_preferences` ya nace en la migración 0047/0043, Q16-15 = A).
 *
 * Predicados COMPARTIDOS por `list`, `summary`, `markRead` y `markAllRead` (una sola condición, dentro de la misma sentencia, sin revalidar fila por fila):
 *  - ACCESO (REQ-NOT16-010): `pet_id IS NULL` o el destinatario es propietario principal o co-propietario `ACTIVE` de esa mascota (para la categoría `ACTIVITY`, también miembro `ACTIVE` de un hogar al que la mascota
 *    está asignada); y `household_id IS NULL` o el destinatario es miembro `ACTIVE` de ese hogar. La clase *solicitud dirigida* (ambos nulos) solo depende de su vigencia y de `source_id`.
 *  - VIGENCIA (Q16-01 = A): `created_at < now − 60 d OR read_at < now − 30 d` marca la fila como vencida, salvo una `ACTION_REQUIRED` abierta (`resolved_at IS NULL`), que nunca vence.
 *
 * @implements REQ-NOT16-001, REQ-NOT16-002, REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, REQ-NOT16-010, REQ-NOT16-011, REQ-EMI16-007, REQ-EMI16-010, INV-NOT16-002, NFR-016-002, NFR-016-004
 */
import type { NotificationCategory, NotificationParams, NotificationTargetKind } from '../../domain/notifications/notification-policy.ts';

export interface NotificationRecord {
  readonly id: string;
  readonly recipientUserId: string;
  readonly category: NotificationCategory;
  readonly type: string;
  readonly targetKind: NotificationTargetKind;
  readonly targetRef: string | null;
  readonly petId: string | null;
  readonly householdId: string | null;
  /** Id opaco del registro de origen con el que `resolveBySource` resuelve pendientes; nunca un token (REQ-EMI16-011). */
  readonly sourceId: string | null;
  readonly params: NotificationParams;
  /** Clave opaca de idempotencia, única por destinatario (REQ-EMI16-011). */
  readonly dedupeKey: string;
  readonly createdAt: string;
  readonly readAt: string | null;
  /** `NULL` = la fuente sigue abierta (Q16-05 = C). */
  readonly resolvedAt: string | null;
  /** Autor de la acción cuando es una cuenta; `NULL` tras su baja (`ON DELETE SET NULL`, Q16-16 = B). No se expone en la API. */
  readonly actorUserId: string | null;
}

/** `CREATED`; `DUPLICATE` = ya existía la (destinatario, `dedupe_key`); `CAP_REACHED` = el tope por destinatario no dejó sitio a una fila informativa (nada descartable). */
export type NotificationInsertOutcome = 'CREATED' | 'DUPLICATE' | 'CAP_REACHED';

export type NotificationSection = 'pending' | 'recent' | 'all';

export interface NotificationListQuery {
  readonly recipientUserId: string;
  /** El instante único de la operación (ClockPort): fija el predicado de vigencia. */
  readonly nowIso: string;
  readonly section: NotificationSection;
  /** Filas a leer (el caso de uso pide `limite + 1` para saber si hay más). */
  readonly limit: number;
  /** Posición keyset (`created_at`, `id`) estrictamente anterior; `null` = primera página. */
  readonly after: { readonly createdAt: string; readonly id: string } | null;
}

export interface NotificationCounts {
  readonly unread: number;
  readonly pendingAction: number;
  readonly attention: number;
}

/** Enlace temporal próximo a vencer, solo con lo que el barrido necesita (sin token, hash ni etiqueta). */
export interface SweepExpiringLink {
  readonly id: string;
  readonly petId: string;
  readonly createdByUserId: string | null;
  readonly expiresAt: string;
}

/** Preferencias por categoría configurable (T2252; `INV-NOT16-005`: `ACTION_REQUIRED` no tiene columna ni campo, nunca se omite). */
export interface NotificationPreferenceSet {
  readonly caregiver: boolean;
  readonly activity: boolean;
  readonly healthQr: boolean;
}

export interface NotificationRepositoryPort {
  /**
   * Inserta una fila ya validada por `validateNotificationDraft`. Idempotente por (`recipient_user_id`, `dedupe_key`). Aplica el tope `maxPerRecipient` (REQ-EMI16-010): al exceder, antes de insertar descarta la
   * leída más antigua y, si no hay, la informativa no leída más antigua; nunca una `ACTION_REQUIRED` abierta. Una `ACTION_REQUIRED` nueva siempre se inserta (la acota el límite del caso de uso de origen).
   * Los `CHECK` y las claves foráneas de la tabla se rechazan igual en los tres motores (lanza un error con «constraint»).
   */
  insert(record: NotificationRecord, maxPerRecipient: number): Promise<NotificationInsertOutcome>;
  /** Una página (una sola consulta) del destinatario con acceso y vigencia, de más nueva a más antigua (`created_at DESC, id DESC`). */
  list(query: NotificationListQuery): Promise<NotificationRecord[]>;
  /** `unread`, `pendingAction` (fuente abierta, leída o no) y `attention` (filas DISTINTAS sin leer o pendientes abiertas) con los mismos predicados que `list`. */
  summary(recipientUserId: string, nowIso: string): Promise<NotificationCounts>;
  /**
   * UNA sola sentencia `UPDATE … SET read_at = COALESCE(read_at, :now) WHERE id AND recipient AND acceso AND vigencia RETURNING …` (REQ-NOT16-011): idempotente (`read_at` estable). `null` = ajena, inexistente, purgada,
   * vencida o sin acceso (el llamador responde el mismo 404). No toca `resolved_at`.
   */
  markRead(id: string, recipientUserId: string, nowIso: string): Promise<NotificationRecord | null>;
  /** Marca como leídas las no leídas del destinatario con acceso y vigencia, EXCEPTO las `ACTION_REQUIRED` abiertas (Q16-05 = C). Devuelve cuántas marcó. */
  markAllRead(recipientUserId: string, nowIso: string): Promise<number>;
  /** Resuelve por `source_id` concreto (nunca por ancla): fija `resolved_at` y `read_at` (COALESCE) en las `ACTION_REQUIRED` abiertas de ese origen. Devuelve cuántas resolvió. */
  resolveBySource(sourceId: string, nowIso: string): Promise<number>;
  /** Preferencias del usuario (T2252): fila ausente = las tres activas; la lectura NO crea fila. Se invoca dentro de la misma UoW que la emisión (lectura coherente). */
  getPreferences(userId: string): Promise<NotificationPreferenceSet>;
  /** Upsert que REEMPLAZA las tres claves (`updated_at` = `nowIso`). La cuenta debe existir (clave foránea). */
  putPreferences(userId: string, preferences: NotificationPreferenceSet, nowIso: string): Promise<void>;
  /**
   * Retención (016, Bloque G; `REQ-RET16-001`): borra hasta `limit` filas VENCIDAS con el predicado único de `Q16-01` = A (`created_at < now − 60 d OR read_at < now − 30 d`), salvo `ACTION_REQUIRED` con fuente abierta.
   * Una llamada = un lote; el llamador abre una UoW por lote. Devuelve cuántas borró (`< limit` = no quedan).
   */
  purgeExpired(nowIso: string, limit: number): Promise<number>;
  /**
   * Borrado por PÉRDIDA DE ACCESO (`REQ-RET16-003`), en la misma transacción del cambio de acceso: borra, dentro del alcance, las filas a las que el destinatario ya no tiene acceso (el espejo físico del predicado de
   * acceso). Exige al menos un criterio. Devuelve cuántas borró.
   */
  deleteWithoutAccess(scope: { readonly recipientUserId?: string; readonly petId?: string; readonly householdId?: string }): Promise<number>;
  /** Borra los avisos con esa `dedupe_key` exacta (todos los destinatarios): p. ej. `CARE_LINK_EXPIRING` de un enlace revocado. Devuelve cuántas borró. */
  deleteByDedupeKey(dedupeKey: string): Promise<number>;
  /**
   * Actor eliminado o que sale del hogar (`Q16-16` = B): sustituye `params.actorLabel` por `label` y deja `actor_user_id` en `NULL` en los avisos del actor. Con `householdId`: solo los del hogar y los de actividad
   * de sus mascotas asignadas; con `null`: todos (baja de la cuenta, antes de borrarla). Devuelve cuántos modificó.
   */
  anonymizeActor(actorUserId: string, label: string, householdId: string | null): Promise<number>;
  /** Todas las filas sin predicados (pruebas, mantenimiento y evidencia). */
  listAll(): Promise<NotificationRecord[]>;
  /**
   * FUENTES del barrido de mantenimiento (016, T2234; `REQ-EMI16-008`): lecturas acotadas por lote, sin escribir. Ids de mascotas con alguna rutina de cuidado activa y vigente, en orden de id y después de `afterPetId`
   * (keyset), hasta `limit`.
   */
  sweepPetIdsWithActiveRoutines(afterPetId: string | null, limit: number): Promise<string[]>;
  /** Enlaces temporales no revocados que vencen en `(fromExclusive, toInclusive]`, hasta `limit` (el trabajo es O(ventana), no O(total)). */
  sweepLinksExpiring(fromExclusive: string, toInclusive: string, limit: number): Promise<SweepExpiringLink[]>;
  /** Ids de mascotas con una vacuna (`nextBoosterAt`) o desparasitación (`nextSuggestedDoseAt`) con vencimiento en `[fromDate, toDate]` (fechas `YYYY-MM-DD`), en orden de id y después de `afterPetId`, hasta `limit` (016, T2243). */
  sweepPetIdsWithDueRecords(fromDate: string, toDate: string, afterPetId: string | null, limit: number): Promise<string[]>;
  /** Ids de reclamaciones de co-propiedad `PENDING` creadas desde `createdSince` (inclusive), hasta `limit`: reconciliación de `CHIP_CLAIM_RECEIVED`. */
  sweepPendingChipClaimIds(createdSince: string, limit: number): Promise<string[]>;
}
