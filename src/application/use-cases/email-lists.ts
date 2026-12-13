/**
 * Listas de correo, baja en un clic RFC 8058, supresion y webhook del proveedor (feature 023, Bloque F, R4, T3761..T3763; contratos `email-subscriptions` 0.1.0, `email-provider-webhooks` 0.1.0 y `auth-registration` 0.6.0 APPROVED;
 * REQ-INV23-021, REQ-INV23-023, REQ-INV23-024, INV-023-012, INV-023-013, EDGE-023-027, EDGE-023-028).
 * - Baja: token HMAC de clave PROPIA (`unsubscribeKey`); idempotente (204 con la baja ya hecha); TODO fallo = el mismo 404 `ERR-EML23-UNSUBSCRIBE-INVALID` (nadie fabrica un token valido, no es oraculo de existencia). Escribe en la fuente de verdad
 *   de Tipi: `email_subscriptions` (NOVEDADES) o `notification_email_preferences` (temas). Nunca devuelve correo, usuario ni estado.
 * - Supresion: solo el HMAC de la direccion (clave propia). `scope 'ALL'` (transaccionales) bloquea solo el rebote duro; `'MARKETING'` (notificaciones y listas) bloquea rebote duro y queja (H-R4-02).
 * - Webhook: firma verificada sobre el cuerpo crudo ANTES de interpretar nada; idempotente por `provider_event_id`; sin PII en logs.
 *
 * @implements REQ-INV23-021, REQ-INV23-023, REQ-INV23-024, INV-023-012, INV-023-013, EDGE-023-027, EDGE-023-028
 */
import { DomainError } from '../../generated/v40/index.ts';
import { DomainError as DomainErrorV46, type components } from '../../generated/v46/index.ts';
import {
  DEVELOPMENT_SUPPRESSION_HMAC_SECRET,
  DEVELOPMENT_UNSUBSCRIBE_HMAC_SECRET,
  hashSuppressedAddress,
  isNotificationTopic,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
  type HmacKey,
  type UnsubscribeTopic,
} from '../../domain/email/unsubscribe-token.ts';
import type { EmailNotificationTopic } from '../../domain/notifications/email-topics.ts';
import type { EmailWebhookVerifierPort } from '../ports/email-webhook.port.ts';
import type { EmailSuppressionPort, NotificationUnsubscribePort, UnsubscribeLinks } from '../ports/notification-email.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { UnitOfWorkPort } from '../ports/unit-of-work.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Claves y verificador del webhook que la composicion inyecta (`ApplicationDeps.emailLists`); ausentes (pruebas): claves fijas de desarrollo y webhook cerrado. */
export interface EmailListsServices {
  readonly unsubscribeKey: HmacKey;
  readonly suppressionKey: HmacKey;
  /** Version anterior de las claves (`_PREV`, rotacion H-R4-A/B); ausente = solo la vigente. */
  readonly previousUnsubscribeKey?: HmacKey | null;
  readonly previousSuppressionKey?: HmacKey | null;
  readonly webhook?: EmailWebhookVerifierPort;
}

export const UNSUBSCRIBE_IP_PER_HOUR_DEFAULT = 60;
export const EMAIL_WEBHOOK_IP_PER_HOUR = 1000;

export const unsubscribeKeyOf = (deps: Pick<ApplicationDeps, 'emailLists'>): HmacKey => deps.emailLists?.unsubscribeKey ?? { secret: DEVELOPMENT_UNSUBSCRIBE_HMAC_SECRET, version: 1 };
export const suppressionKeyOf = (deps: Pick<ApplicationDeps, 'emailLists'>): HmacKey => deps.emailLists?.suppressionKey ?? { secret: DEVELOPMENT_SUPPRESSION_HMAC_SECRET, version: 1 };

export const previousUnsubscribeKeyOf = (deps: Pick<ApplicationDeps, 'emailLists'>): HmacKey | null => deps.emailLists?.previousUnsubscribeKey ?? null;

/** Limitador por clave con ventana de 1 hora (lo implementan `EmailInvitationIpLimiter` y `KeyedHourLimiter`). */
export interface HourLimiter {
  consume(key: string, maxPerHour: number): void;
}

const unsubscribeInvalid = (): DomainErrorV46 => new DomainErrorV46('ERR-EML23-UNSUBSCRIBE-INVALID');
const schemaError = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', undefined, field);

/** Adaptador real del puerto de supresion: consulta `email_suppressions` por el HMAC de la direccion (clave y version vigentes). */
export class RepositoryEmailSuppression implements EmailSuppressionPort {
  constructor(private readonly uow: UnitOfWorkPort, private readonly key: () => HmacKey, private readonly previousKey: () => HmacKey | null = () => null) {}

  /** Consulta la huella con la version vigente y, si existe `_PREV`, tambien con la anterior (H-R4-A): rotar no olvida supresiones. */
  async isSuppressed(address: string, scope: 'MARKETING' | 'ALL' = 'MARKETING'): Promise<boolean> {
    const key = this.key();
    const previous = this.previousKey();
    const hardOnly = scope === 'ALL';
    const read = async (r: RepositorySet): Promise<boolean> => {
      if (await r.emailSuppressions.isSuppressed(hashSuppressedAddress(key, address), key.version, hardOnly)) return true;
      return previous !== null && (await r.emailSuppressions.isSuppressed(hashSuppressedAddress(previous, address), previous.version, hardOnly));
    };
    return this.uow.runReadOnly === undefined ? this.uow.runInTransaction(read) : this.uow.runReadOnly(read);
  }
}

/** Adaptador real del enlace de baja: firma el token del tema y arma la pagina (`/baja-correo#token=`) y el URL del POST de la cabecera (`/api/email/unsubscribe?token=`). */
export class HmacUnsubscribeLinks implements NotificationUnsubscribePort {
  constructor(private readonly publicBaseUrl: string, private readonly key: () => HmacKey) {}

  linkFor(userId: string, topic: EmailNotificationTopic): UnsubscribeLinks {
    return this.linksFor(userId, topic);
  }

  linkForList(userId: string, list: 'NOVEDADES'): UnsubscribeLinks {
    return this.linksFor(userId, list);
  }

  linksFor(userId: string, topic: UnsubscribeTopic): UnsubscribeLinks {
    const base = this.publicBaseUrl.replace(/\/+$/, '');
    const token = signUnsubscribeToken(this.key(), userId, topic);
    return { pageUrl: `${base}/baja-correo#token=${token}`, oneClickUrl: `${base}/api/email/unsubscribe?token=${encodeURIComponent(token)}` };
  }
}

export const NOVEDADES_MAX_RECIPIENTS_DEFAULT = 500;
/** Tope de destinatarios de un envio del aviso de Novedades (`email.novedades.max_recipients_per_send`, 1..5000); fila ausente o ilegible = 500. Lo consume T3768. */
export async function readNovedadesMaxRecipients(r: RepositorySet): Promise<number> {
  const raw = (await r.adminParameters.find('email.novedades.max_recipients_per_send'))?.value;
  return raw !== undefined && /^[1-9][0-9]{0,3}$/.test(raw) && Number(raw) <= 5000 ? Number(raw) : NOVEDADES_MAX_RECIPIENTS_DEFAULT;
}

async function readIpLimit(deps: ApplicationDeps): Promise<number> {
  const raw = await deps.uow.runInTransaction(async (r) => (await r.adminParameters.find('email.unsubscribe.ip_limit_per_hour'))?.value);
  return raw !== undefined && /^[1-9][0-9]{0,4}$/.test(raw) && Number(raw) <= 10000 ? Number(raw) : UNSUBSCRIBE_IP_PER_HOUR_DEFAULT;
}

/** @implements REQ-INV23-023, INV-023-012, EDGE-023-027 */
export class UnsubscribeUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: HourLimiter) {}

  /** `token` = el candidato leido (consulta, JSON o form, en ese orden; lo resuelve la ruta). 204 (retorno) o 404 uniforme. */
  async execute(token: unknown, clientIp: string): Promise<void> {
    const parsed = verifyUnsubscribeToken(unsubscribeKeyOf(this.deps), token, previousUnsubscribeKeyOf(this.deps));
    if (parsed === null) return this.failed(clientIp);
    const now = this.deps.clock.nowIsoTimestamp();
    let found = true;
    await this.deps.uow.runInTransaction(async (r) => {
      if ((await r.users.findById(parsed.userId)) === null) { found = false; return; }
      if (isNotificationTopic(parsed.topic)) await r.notificationEmail.upsert(parsed.userId, { [parsed.topic]: false }, now);
      else await r.emailSubscriptions.set(parsed.userId, 'NOVEDADES', false, 'UNSUBSCRIBE_LINK', now);
    });
    if (!found) await this.failed(clientIp);
  }

  /** M-R4-01: el limite por IP cuenta solo los fallos de verificacion (un token valido no se puede fabricar; la baja masiva de Gmail/Yahoo/Apple no debe recibir 429). */
  private async failed(clientIp: string): Promise<never> {
    this.ipLimiter.consume(clientIp, await readIpLimit(this.deps));
    throw unsubscribeInvalid();
  }
}

/** @implements REQ-INV23-023, INV-023-012 */
export class ValidateUnsubscribeTokenUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: HourLimiter) {}

  /** Devuelve solo el tema; nunca correo, usuario ni estado actual. No baja nada. */
  async execute(input: unknown, clientIp: string): Promise<{ readonly topic: UnsubscribeTopic }> {
    const token = typeof input === 'object' && input !== null && !Array.isArray(input) && Object.keys(input).every((k) => k === 'token') ? (input as Record<string, unknown>)['token'] : undefined;
    const parsed = verifyUnsubscribeToken(unsubscribeKeyOf(this.deps), token, previousUnsubscribeKeyOf(this.deps));
    if (parsed === null) return this.failed(clientIp);
    if ((await this.deps.uow.runInTransaction((r) => r.users.findById(parsed.userId))) === null) return this.failed(clientIp);
    return { topic: parsed.topic };
  }

  /** M-R4-01: solo los fallos de verificacion consumen el limite por IP. */
  private async failed(clientIp: string): Promise<never> {
    this.ipLimiter.consume(clientIp, await readIpLimit(this.deps));
    throw unsubscribeInvalid();
  }
}

export type EmailSubscriptionsView = components['schemas']['EmailSubscriptions'];

/** @implements REQ-INV23-021 */
export class GetEmailSubscriptionsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<EmailSubscriptionsView> {
    const read = async (r: RepositorySet): Promise<EmailSubscriptionsView> => ({ lists: await r.emailSubscriptions.get(userId) });
    return this.deps.uow.runReadOnly === undefined ? this.deps.uow.runInTransaction(read) : this.deps.uow.runReadOnly(read);
  }
}

/** @implements REQ-INV23-021, REQ-INV23-023 */
export class PutEmailSubscriptionsUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly userLimiter: HourLimiter) {}

  async execute(userId: string, body: unknown): Promise<EmailSubscriptionsView> {
    this.userLimiter.consume(userId, 120);
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw schemaError('body');
    for (const key of Object.keys(body)) if (key !== 'lists') throw schemaError(key);
    const lists = (body as Record<string, unknown>)['lists'];
    if (typeof lists !== 'object' || lists === null || Array.isArray(lists) || Object.keys(lists).length === 0) throw schemaError('lists');
    for (const key of Object.keys(lists)) if (key !== 'NOVEDADES') throw schemaError(`lists.${key}`);
    const wanted = (lists as Record<string, unknown>)['NOVEDADES'];
    if (typeof wanted !== 'boolean') throw schemaError('lists.NOVEDADES');
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      await r.emailSubscriptions.set(userId, 'NOVEDADES', wanted, 'ACCOUNT', now);
      return { lists: await r.emailSubscriptions.get(userId) };
    });
  }
}

/** @implements REQ-INV23-024, INV-023-013, EDGE-023-028 */
export class ReceiveEmailProviderEventUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: HourLimiter) {}

  /** Retorna sin efecto con firma valida y evento sin supresion; lanza el 401 uniforme en todo fallo de autenticacion. Nunca registra direcciones. */
  async execute(provider: string, rawBody: Uint8Array, headers: Readonly<Record<string, string | string[] | undefined>>, clientIp: string): Promise<void> {
    this.ipLimiter.consume(clientIp, EMAIL_WEBHOOK_IP_PER_HOUR);
    const now = this.deps.clock.nowIsoTimestamp();
    const verified = this.deps.emailLists?.webhook?.verify(provider, rawBody, headers, Date.parse(now)) ?? null;
    if (verified === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
    const { id, event } = verified;
    if (event.type !== 'HARD_BOUNCE' && event.type !== 'COMPLAINT') return;
    const key = suppressionKeyOf(this.deps);
    const reason = event.type;
    await this.deps.uow.runInTransaction(async (r) => {
      let index = 0;
      for (const address of event.addresses) {
        await r.emailSuppressions.insert({ providerEventId: `${id}:${index}`, emailHash: hashSuppressedAddress(key, address), hashVersion: key.version, reason, createdAt: now });
        index += 1;
      }
    });
  }
}
