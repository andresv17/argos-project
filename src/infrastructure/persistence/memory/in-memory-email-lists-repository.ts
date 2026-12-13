/**
 * Repositorios en memoria de `email_subscriptions` y `email_suppressions` (023, Bloque F, R4, T3761/T3763): mismas reglas observables que SQLite y PostgreSQL.
 *
 * @implements REQ-INV23-021, REQ-INV23-023, REQ-INV23-024, INV-023-013
 */
import type { EmailSubscriptionRepositoryPort, EmailSubscriptionSource, EmailSuppressionRecord, EmailSuppressionRepositoryPort } from '../../../application/ports/notification-email.port.ts';

export interface EmailListsMemoryState {
  emailSubscriptions?: { userId: string; list: 'NOVEDADES'; subscribed: boolean; source: EmailSubscriptionSource; consentAt: string; updatedAt: string }[] | undefined;
  emailSuppressions?: EmailSuppressionRecord[] | undefined;
}

export function memoryEmailSubscriptionRepository(state: EmailListsMemoryState): EmailSubscriptionRepositoryPort {
  const rows = () => (state.emailSubscriptions ??= []);
  return {
    async get(userId) {
      return { NOVEDADES: rows().some((row) => row.userId === userId && row.list === 'NOVEDADES' && row.subscribed) };
    },
    async set(userId, list, subscribed, source, now) {
      const existing = rows().find((row) => row.userId === userId && row.list === list);
      if (existing === undefined) {
        if (subscribed) rows().push({ userId, list, subscribed: true, source, consentAt: now, updatedAt: now });
        return;
      }
      existing.subscribed = subscribed;
      existing.source = source;
      existing.updatedAt = now;
      if (subscribed) existing.consentAt = now;
    },
    async listSubscribed(list, afterUserId, limit) {
      return rows()
        .filter((row) => row.list === list && row.subscribed && row.consentAt !== '' && (afterUserId === null || row.userId > afterUserId))
        .map((row) => row.userId)
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
        .slice(0, limit);
    },
    async purgeUnsubscribedBefore(cutoff, limit) {
      const doomed = rows()
        .filter((row) => !row.subscribed && row.updatedAt <= cutoff)
        .sort((a, b) => (a.updatedAt < b.updatedAt ? -1 : 1))
        .slice(0, limit);
      state.emailSubscriptions = rows().filter((row) => !doomed.includes(row));
      return doomed.length;
    },
  };
}

export function memoryEmailSuppressionRepository(state: EmailListsMemoryState): EmailSuppressionRepositoryPort {
  const rows = () => (state.emailSuppressions ??= []);
  return {
    async insert(record) {
      if (rows().some((row) => row.providerEventId === record.providerEventId)) return false;
      rows().push({ ...record });
      return true;
    },
    async isSuppressed(emailHash, hashVersion, hardOnly) {
      return rows().some((row) => row.emailHash === emailHash && row.hashVersion === hashVersion && (!hardOnly || row.reason === 'HARD_BOUNCE'));
    },
    async purgeBefore(cutoff, limit) {
      const lastByHash = new Map<string, string>();
      for (const row of rows()) if ((lastByHash.get(row.emailHash) ?? '') < row.createdAt) lastByHash.set(row.emailHash, row.createdAt);
      const hashes = [...lastByHash.entries()].filter(([, last]) => last <= cutoff).slice(0, limit).map(([hash]) => hash);
      const before = rows().length;
      state.emailSuppressions = rows().filter((row) => !hashes.includes(row.emailHash));
      return before - state.emailSuppressions.length;
    },
  };
}
