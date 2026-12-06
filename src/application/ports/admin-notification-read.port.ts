/**
 * Puerto del estado «leido» de la campana de /admin (feature 021, Bloque P, `[GH:#139]`; DD-21-26..DD-21-28; migraciones SQLite 0055 / PostgreSQL 0051): tabla `admin_notification_reads`
 * sin clave foranea (INV-ADM9-002), PK `(admin_id, event_key)`. Solo se persiste QUE eventos leyo cada administrador; los eventos siguen saliendo de sus fuentes. El sujeto es siempre el
 * `admin_id` de la sesion (INV-021-014): cada metodo recibe SOLO ese id y nunca lista ni escribe filas de otro.
 *
 * @implements REQ-ADM21-015, INV-021-014, EDGE-021-034, EDGE-021-035
 */

export interface AdminNotificationReadEventInput {
  /** `REGISTRATION:<id>` o `DISPUTE:<id>` (el dominio valida prefijo y forma). */
  readonly key: string;
  /** Instante ISO-8601 UTC en que nacio el evento; base de la retencion de 90 dias. */
  readonly createdAt: string;
}

export interface AdminNotificationReadRepositoryPort {
  /**
   * Claves leidas por `adminId` cuyo evento nacio en `sinceEventCreatedAt` o despues (ventana de retencion), del evento mas reciente al mas antiguo (desempate por clave), como mucho `limit`.
   * Sin filas: lista vacia.
   */
  listReadKeys(adminId: string, sinceEventCreatedAt: string, limit: number): Promise<string[]>;
  /**
   * Marca como leidos los eventos de `adminId` con `INSERT ... ON CONFLICT (admin_id, event_key) DO NOTHING`: la primera lectura gana y `read_at` no se reescribe. Devuelve cuantas claves
   * pasaron a leidas en esta llamada (0 si todas ya lo estaban o la lista esta vacia).
   */
  markRead(adminId: string, events: readonly AdminNotificationReadEventInput[], readAt: string): Promise<number>;
  /**
   * Retencion (T3162, EDGE-021-034): borra como mucho `limit` filas, de CUALQUIER administrador, con `event_created_at` ESTRICTAMENTE anterior a `cutoff` (90 dias; el borde exacto se conserva).
   * Devuelve cuantas borro; un valor menor que `limit` indica que ya no quedan vencidas. Idempotente.
   */
  purgeEventsCreatedBefore(cutoff: string, limit: number): Promise<number>;
  /** Baja definitiva (H-RAMA-03): borra TODAS las filas de `adminId` y de nadie mas. Devuelve cuantas. Idempotente. */
  deleteByAdminId(adminId: string): Promise<number>;
}
