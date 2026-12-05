/**
 * Repositorio SQLite del estado «leido» de la campana de /admin (feature 021, Bloque P; migracion 0055). Sentencias preparadas con parametros enlazados; el sujeto es siempre el `admin_id`
 * recibido (INV-021-014). Paridad con Postgres: `postgres-admin-notification-read-repository.ts`.
 *
 * @implements REQ-ADM21-015, INV-021-014, EDGE-021-034, EDGE-021-035
 */

import type { AdminNotificationReadRepositoryPort } from '../../../application/ports/admin-notification-read.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function adminNotificationReadRepository(db: SqliteDatabase): AdminNotificationReadRepositoryPort {
  const list = db.prepare<[string, string, number], { event_key: string }>(
    'SELECT event_key FROM admin_notification_reads WHERE admin_id = ? AND event_created_at >= ? ORDER BY event_created_at DESC, event_key ASC LIMIT ?',
  );
  const insert = db.prepare('INSERT INTO admin_notification_reads (admin_id, event_key, event_created_at, read_at) VALUES (?, ?, ?, ?) ON CONFLICT (admin_id, event_key) DO NOTHING');
  const purge = db.prepare<[string, number]>(
    'DELETE FROM admin_notification_reads WHERE (admin_id, event_key) IN (SELECT admin_id, event_key FROM admin_notification_reads WHERE event_created_at < ? LIMIT ?)',
  );
  const eraseAdmin = db.prepare<[string]>('DELETE FROM admin_notification_reads WHERE admin_id = ?');
  return {
    async purgeEventsCreatedBefore(cutoff, limit) {
      return purge.run(cutoff, limit).changes;
    },
    async deleteByAdminId(adminId) {
      return eraseAdmin.run(adminId).changes;
    },
    async listReadKeys(adminId, sinceEventCreatedAt, limit) {
      return list.all(adminId, sinceEventCreatedAt, limit).map((row) => row.event_key);
    },
    async markRead(adminId, events, readAt) {
      let marked = 0;
      for (const event of events) marked += insert.run(adminId, event.key, event.createdAt, readAt).changes;
      return marked;
    },
  };
}
