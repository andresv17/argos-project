/**
 * Preferencias del canal de correo de las notificaciones (feature 023, Bloque F, R3, T3752; contrato `notification-email-preferences` 0.1.0 APPROVED, D23-26, REQ-INV23-018, EDGE-023-026).
 * - Lectura: defectos del dominio sobrepuestos con las filas guardadas (`true` solo `QR_CONTACT_LEFT`); NUNCA escribe al leer ni al migrar (sin relleno masivo para cuentas existentes).
 * - `PUT` parcial e idempotente: solo se escriben los temas enviados; `ACTIVITY`, un tema fuera del enum o un valor no booleano = 422. Se acepta aunque el correo no este verificado (el despachador no envia hasta verificarlo).
 * - `emailStatus` (H-R3-02): `VERIFIED` = correo principal verificado o de una identidad de Google; `UNVERIFIED` = principal local sin verificar; `NO_PRIMARY_EMAIL` = sin correo. La respuesta nunca incluye correos.
 *
 * @implements REQ-INV23-018, EDGE-023-026, INV-023-013
 */
import { DomainError } from '../../generated/v40/index.ts';
import type { components } from '../../generated/v46/index.ts';
import { effectiveEmailTopics, isEmailTopic, type EmailNotificationTopic } from '../../domain/notifications/email-topics.ts';
import type { AuthIdentityRecord } from '../ports/auth-identity.port.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import { primaryEmailOf } from './transactional-email.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export type NotificationEmailPreferencesView = components['schemas']['NotificationEmailPreferences'];
export type EmailStatus = NotificationEmailPreferencesView['emailStatus'];

/** Destinatario del correo principal con su estado de verificacion. `address` es `null` sin correo; el correo no sale de la capa de aplicacion. */
export function primaryEmailTarget(account: UserAccount, identities: readonly AuthIdentityRecord[]): { readonly address: string | null; readonly status: EmailStatus } {
  const address = primaryEmailOf(account, identities);
  if (address === null) return { address: null, status: 'NO_PRIMARY_EMAIL' };
  const fromGoogle = identities.some((identity) => identity.provider === 'GOOGLE' && identity.email?.trim().toLowerCase() === address);
  const local = account.email?.trim().toLowerCase() === address;
  const verified = fromGoogle || (local && account.emailVerifiedAt !== undefined);
  return { address, status: verified ? 'VERIFIED' : 'UNVERIFIED' };
}

const invalid = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', undefined, field);

async function viewOf(repositories: RepositorySet, userId: string): Promise<NotificationEmailPreferencesView> {
  const account = await repositories.users.findById(userId);
  if (account === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
  const identities = await repositories.authIdentities.listByUser(userId);
  return { emailStatus: primaryEmailTarget(account, identities).status, topics: effectiveEmailTopics(await repositories.notificationEmail.listStored(userId)) };
}

/** @implements REQ-INV23-018 */
export class GetNotificationEmailPreferencesUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<NotificationEmailPreferencesView> {
    const read = (r: RepositorySet) => viewOf(r, userId);
    return this.deps.uow.runReadOnly === undefined ? this.deps.uow.runInTransaction(read) : this.deps.uow.runReadOnly(read);
  }
}

/** @implements REQ-INV23-018, EDGE-023-026 */
export class PutNotificationEmailPreferencesUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, body: unknown): Promise<NotificationEmailPreferencesView> {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw invalid('body');
    const input = body as Record<string, unknown>;
    for (const key of Object.keys(input)) if (key !== 'topics') throw invalid(key);
    const raw = input['topics'];
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw invalid('topics');
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length === 0) throw invalid('topics');
    const wanted: Partial<Record<EmailNotificationTopic, boolean>> = {};
    for (const [topic, value] of entries) {
      if (!isEmailTopic(topic)) throw invalid(`topics.${topic.slice(0, 40)}`);
      if (typeof value !== 'boolean') throw invalid(`topics.${topic}`);
      wanted[topic] = value;
    }
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      await r.notificationEmail.upsert(userId, wanted, now);
      return viewOf(r, userId);
    });
  }
}
