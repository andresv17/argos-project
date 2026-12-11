/**
 * Repositorio PostgreSQL de `notification_email_preferences` (0070) y `notification_email_dispatch` (0071) (023, Bloque F, R3, T3752/T3753). Mismo contrato que SQLite y memoria.
 *
 * @implements REQ-INV23-018, REQ-INV23-019, INV-023-013
 */
import type { NotificationEmailRepositoryPort } from '../../../application/ports/notification-email.port.ts';
import { isEmailTopic, type EmailNotificationTopic } from '../../../domain/notifications/email-topics.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresNotificationEmailRepository(client: PoolClientLike): NotificationEmailRepositoryPort {
  return {
    async listStored(userId) {
      const { rows } = await client.query('SELECT topic, enabled FROM notification_email_preferences WHERE user_id = $1', [userId]);
      const out: Partial<Record<EmailNotificationTopic, boolean>> = {};
      for (const row of rows as Record<string, unknown>[]) if (isEmailTopic(row['topic'])) out[row['topic']] = Number(row['enabled']) === 1;
      return out;
    },
    async upsert(userId, topics, now) {
      for (const [topic, enabled] of Object.entries(topics)) {
        if (!isEmailTopic(topic) || typeof enabled !== 'boolean') continue;
        await client.query('INSERT INTO notification_email_preferences (user_id, topic, enabled, updated_at) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, topic) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = EXCLUDED.updated_at', [userId, topic, enabled ? 1 : 0, now]);
      }
    },
    async reserveDispatch(userId, dedupeKey, now) {
      const result = await client.query('INSERT INTO notification_email_dispatch (user_id, dedupe_key, sent_at) VALUES ($1, $2, $3) ON CONFLICT (user_id, dedupe_key) DO NOTHING', [userId, dedupeKey, now]);
      return (result.rowCount ?? 0) === 1;
    },
    async purgeDispatchBefore(cutoff, limit) {
      const result = await client.query('DELETE FROM notification_email_dispatch WHERE (user_id, dedupe_key) IN (SELECT user_id, dedupe_key FROM notification_email_dispatch WHERE sent_at <= $1 ORDER BY sent_at ASC LIMIT $2)', [cutoff, limit]);
      return result.rowCount ?? 0;
    },
  };
}
