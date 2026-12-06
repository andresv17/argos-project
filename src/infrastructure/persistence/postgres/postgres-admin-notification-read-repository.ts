/**
 * Repositorio PostgreSQL del estado «leido» de la campana de /admin (feature 021, Bloque P; migracion 0051). Consultas con parametros enlazados; el sujeto es siempre el `admin_id` recibido
 * (INV-021-014). Paridad con SQLite: `sqlite-admin-notification-read-repository.ts`.
 *
 * @implements REQ-ADM21-015, INV-021-014, EDGE-021-034, EDGE-021-035
 */

import type { AdminNotificationReadRepositoryPort } from '../../../application/ports/admin-notification-read.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function adminNotificationReadRepository(client: PoolClientLike): AdminNotificationReadRepositoryPort {
  return {
    async purgeEventsCreatedBefore(cutoff, limit) {
      const result = await client.query(
        'DELETE FROM admin_notification_reads WHERE (admin_id, event_key) IN (SELECT admin_id, event_key FROM admin_notification_reads WHERE event_created_at < $1 LIMIT $2)',
        [cutoff, limit],
      );
      return result.rowCount ?? 0;
    },
    async deleteByAdminId(adminId) {
      const result = await client.query('DELETE FROM admin_notification_reads WHERE admin_id = $1', [adminId]);
      return result.rowCount ?? 0;
    },
    async listReadKeys(adminId, sinceEventCreatedAt, limit) {
      const { rows } = await client.query('SELECT event_key FROM admin_notification_reads WHERE admin_id = $1 AND event_created_at >= $2 ORDER BY event_created_at DESC, event_key ASC LIMIT $3', [
        adminId,
        sinceEventCreatedAt,
        limit,
      ]);
      return rows.map((row) => String(row['event_key']));
    },
    async markRead(adminId, events, readAt) {
      let marked = 0;
      for (const event of events) {
        const result = await client.query('INSERT INTO admin_notification_reads (admin_id, event_key, event_created_at, read_at) VALUES ($1, $2, $3, $4) ON CONFLICT (admin_id, event_key) DO NOTHING', [
          adminId,
          event.key,
          event.createdAt,
          readAt,
        ]);
        marked += result.rowCount ?? 0;
      }
      return marked;
    },
  };
}
