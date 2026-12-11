/**
 * Repositorios PostgreSQL de `email_subscriptions` (0072) y `email_suppressions` (0073) (023, Bloque F, R4, T3761/T3763). Mismo contrato que SQLite y memoria.
 *
 * @implements REQ-INV23-021, REQ-INV23-023, REQ-INV23-024, INV-023-013
 */
import type { EmailSubscriptionRepositoryPort, EmailSuppressionRepositoryPort } from '../../../application/ports/notification-email.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresEmailSubscriptionRepository(client: PoolClientLike): EmailSubscriptionRepositoryPort {
  return {
    async get(userId) {
      const { rows } = await client.query("SELECT subscribed FROM email_subscriptions WHERE user_id = $1 AND list = 'NOVEDADES'", [userId]);
      return { NOVEDADES: rows.length > 0 && Number((rows[0] as Record<string, unknown>)['subscribed']) === 1 };
    },
    async set(userId, list, subscribed, source, now) {
      if (subscribed) {
        await client.query(
          'INSERT INTO email_subscriptions (user_id, list, subscribed, source, consent_at, updated_at) VALUES ($1, $2, 1, $3, $4, $4) ON CONFLICT (user_id, list) DO UPDATE SET subscribed = 1, source = EXCLUDED.source, consent_at = EXCLUDED.consent_at, updated_at = EXCLUDED.updated_at',
          [userId, list, source, now],
        );
      } else {
        await client.query('UPDATE email_subscriptions SET subscribed = 0, source = $1, updated_at = $2 WHERE user_id = $3 AND list = $4', [source, now, userId, list]);
      }
    },
    async listSubscribed(list, afterUserId, limit) {
      const { rows } = await client.query("SELECT user_id FROM email_subscriptions WHERE list = $1 AND subscribed = 1 AND consent_at <> '' AND user_id > $2 ORDER BY user_id ASC LIMIT $3", [list, afterUserId ?? '', limit]);
      return rows.map((row) => String((row as Record<string, unknown>)['user_id']));
    },
    async purgeUnsubscribedBefore(cutoff, limit) {
      const result = await client.query('DELETE FROM email_subscriptions WHERE (user_id, list) IN (SELECT user_id, list FROM email_subscriptions WHERE subscribed = 0 AND updated_at <= $1 ORDER BY updated_at ASC LIMIT $2)', [cutoff, limit]);
      return result.rowCount ?? 0;
    },
  };
}

export function postgresEmailSuppressionRepository(client: PoolClientLike): EmailSuppressionRepositoryPort {
  return {
    async insert(record) {
      const result = await client.query('INSERT INTO email_suppressions (provider_event_id, email_hash, hash_version, reason, created_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (provider_event_id) DO NOTHING', [record.providerEventId, record.emailHash, record.hashVersion, record.reason, record.createdAt]);
      return (result.rowCount ?? 0) === 1;
    },
    async isSuppressed(emailHash, hashVersion, hardOnly) {
      const { rows } = await client.query(`SELECT 1 FROM email_suppressions WHERE email_hash = $1 AND hash_version = $2${hardOnly ? " AND reason = 'HARD_BOUNCE'" : ''} LIMIT 1`, [emailHash, hashVersion]);
      return rows.length > 0;
    },
    async purgeBefore(cutoff, limit) {
      const result = await client.query('DELETE FROM email_suppressions WHERE email_hash IN (SELECT email_hash FROM email_suppressions GROUP BY email_hash HAVING MAX(created_at) <= $1 LIMIT $2)', [cutoff, limit]);
      return result.rowCount ?? 0;
    },
  };
}
