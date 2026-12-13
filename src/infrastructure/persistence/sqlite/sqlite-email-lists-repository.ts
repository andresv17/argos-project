/**
 * Repositorios SQLite de `email_subscriptions` (0076) y `email_suppressions` (0077) (023, Bloque F, R4, T3761/T3763). Mismo contrato que PostgreSQL y memoria.
 *
 * @implements REQ-INV23-021, REQ-INV23-023, REQ-INV23-024, INV-023-013
 */
import type { EmailSubscriptionRepositoryPort, EmailSuppressionRepositoryPort } from '../../../application/ports/notification-email.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function sqliteEmailSubscriptionRepository(db: SqliteDatabase): EmailSubscriptionRepositoryPort {
  const get = db.prepare<[string], { subscribed: number }>("SELECT subscribed FROM email_subscriptions WHERE user_id = ? AND list = 'NOVEDADES'");
  const subscribe = db.prepare(
    "INSERT INTO email_subscriptions (user_id, list, subscribed, source, consent_at, updated_at) VALUES (?, ?, 1, ?, ?, ?) ON CONFLICT (user_id, list) DO UPDATE SET subscribed = 1, source = excluded.source, consent_at = excluded.consent_at, updated_at = excluded.updated_at",
  );
  const unsubscribe = db.prepare('UPDATE email_subscriptions SET subscribed = 0, source = ?, updated_at = ? WHERE user_id = ? AND list = ?');
  const listFrom = db.prepare<[string, string, number], { user_id: string }>("SELECT user_id FROM email_subscriptions WHERE list = ? AND subscribed = 1 AND consent_at <> '' AND user_id > ? ORDER BY user_id ASC LIMIT ?");
  const purge = db.prepare('DELETE FROM email_subscriptions WHERE rowid IN (SELECT rowid FROM email_subscriptions WHERE subscribed = 0 AND updated_at <= ? ORDER BY updated_at ASC LIMIT ?)');
  return {
    async get(userId) {
      return { NOVEDADES: get.get(userId)?.subscribed === 1 };
    },
    async set(userId, list, subscribed, source, now) {
      if (subscribed) subscribe.run(userId, list, source, now, now);
      else unsubscribe.run(source, now, userId, list);
    },
    async listSubscribed(list, afterUserId, limit) {
      return listFrom.all(list, afterUserId ?? '', limit).map((row) => row.user_id);
    },
    async purgeUnsubscribedBefore(cutoff, limit) {
      return Number(purge.run(cutoff, limit).changes);
    },
  };
}

export function sqliteEmailSuppressionRepository(db: SqliteDatabase): EmailSuppressionRepositoryPort {
  const insert = db.prepare('INSERT INTO email_suppressions (provider_event_id, email_hash, hash_version, reason, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (provider_event_id) DO NOTHING');
  const any = db.prepare<[string, number], { n: number }>('SELECT 1 AS n FROM email_suppressions WHERE email_hash = ? AND hash_version = ? LIMIT 1');
  const hard = db.prepare<[string, number], { n: number }>("SELECT 1 AS n FROM email_suppressions WHERE email_hash = ? AND hash_version = ? AND reason = 'HARD_BOUNCE' LIMIT 1");
  const purge = db.prepare('DELETE FROM email_suppressions WHERE email_hash IN (SELECT email_hash FROM email_suppressions GROUP BY email_hash HAVING MAX(created_at) <= ? LIMIT ?)');
  return {
    async insert(record) {
      return Number(insert.run(record.providerEventId, record.emailHash, record.hashVersion, record.reason, record.createdAt).changes) === 1;
    },
    async isSuppressed(emailHash, hashVersion, hardOnly) {
      return (hardOnly ? hard : any).get(emailHash, hashVersion) !== undefined;
    },
    async purgeBefore(cutoff, limit) {
      return Number(purge.run(cutoff, limit).changes);
    },
  };
}
