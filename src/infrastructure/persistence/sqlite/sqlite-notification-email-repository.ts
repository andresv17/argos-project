/**
 * Repositorio SQLite de `notification_email_preferences` (0074) y `notification_email_dispatch` (0075) (023, Bloque F, R3, T3752/T3753). Mismo contrato que PostgreSQL y memoria.
 *
 * @implements REQ-INV23-018, REQ-INV23-019, INV-023-013
 */
import type { NotificationEmailRepositoryPort } from '../../../application/ports/notification-email.port.ts';
import { isEmailTopic, type EmailNotificationTopic } from '../../../domain/notifications/email-topics.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function sqliteNotificationEmailRepository(db: SqliteDatabase): NotificationEmailRepositoryPort {
  const list = db.prepare<[string], { topic: string; enabled: number }>('SELECT topic, enabled FROM notification_email_preferences WHERE user_id = ?');
  const upsert = db.prepare('INSERT INTO notification_email_preferences (user_id, topic, enabled, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, topic) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at');
  const reserve = db.prepare('INSERT INTO notification_email_dispatch (user_id, dedupe_key, sent_at) VALUES (?, ?, ?) ON CONFLICT (user_id, dedupe_key) DO NOTHING');
  const purge = db.prepare('DELETE FROM notification_email_dispatch WHERE rowid IN (SELECT rowid FROM notification_email_dispatch WHERE sent_at <= ? ORDER BY sent_at ASC LIMIT ?)');
  return {
    async listStored(userId) {
      const out: Partial<Record<EmailNotificationTopic, boolean>> = {};
      for (const row of list.all(userId)) if (isEmailTopic(row.topic)) out[row.topic] = row.enabled === 1;
      return out;
    },
    async upsert(userId, topics, now) {
      for (const [topic, enabled] of Object.entries(topics)) if (isEmailTopic(topic) && typeof enabled === 'boolean') upsert.run(userId, topic, enabled ? 1 : 0, now);
    },
    async reserveDispatch(userId, dedupeKey, now) {
      return Number(reserve.run(userId, dedupeKey, now).changes) === 1;
    },
    async purgeDispatchBefore(cutoff, limit) {
      return Number(purge.run(cutoff, limit).changes);
    },
  };
}
