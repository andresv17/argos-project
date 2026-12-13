/**
 * Repositorio en memoria de `notification_email_preferences` y `notification_email_dispatch` (023, Bloque F, R3, T3752/T3753): mismas reglas observables que SQLite y PostgreSQL.
 *
 * @implements REQ-INV23-018, REQ-INV23-019, INV-023-013
 */
import type { NotificationEmailRepositoryPort } from '../../../application/ports/notification-email.port.ts';
import type { EmailNotificationTopic } from '../../../domain/notifications/email-topics.ts';

export interface NotificationEmailMemoryState {
  notificationEmailPreferences?: { userId: string; topic: EmailNotificationTopic; enabled: boolean; updatedAt: string }[] | undefined;
  notificationEmailDispatch?: { userId: string; dedupeKey: string; sentAt: string }[] | undefined;
}

export function memoryNotificationEmailRepository(state: NotificationEmailMemoryState): NotificationEmailRepositoryPort {
  const prefs = () => (state.notificationEmailPreferences ??= []);
  const sent = () => (state.notificationEmailDispatch ??= []);
  return {
    async listStored(userId) {
      const out: Partial<Record<EmailNotificationTopic, boolean>> = {};
      for (const row of prefs()) if (row.userId === userId) out[row.topic] = row.enabled;
      return out;
    },
    async upsert(userId, topics, now) {
      const next = prefs().filter((row) => !(row.userId === userId && topics[row.topic] !== undefined));
      for (const [topic, enabled] of Object.entries(topics) as [EmailNotificationTopic, boolean | undefined][]) if (enabled !== undefined) next.push({ userId, topic, enabled, updatedAt: now });
      state.notificationEmailPreferences = next;
    },
    async reserveDispatch(userId, dedupeKey, now) {
      if (sent().some((row) => row.userId === userId && row.dedupeKey === dedupeKey)) return false;
      state.notificationEmailDispatch = [...sent(), { userId, dedupeKey, sentAt: now }];
      return true;
    },
    async purgeDispatchBefore(cutoff, limit) {
      const doomed = sent()
        .filter((row) => row.sentAt <= cutoff)
        .sort((a, b) => (a.sentAt < b.sentAt ? -1 : 1))
        .slice(0, limit);
      state.notificationEmailDispatch = sent().filter((row) => !doomed.includes(row));
      return doomed.length;
    },
  };
}
