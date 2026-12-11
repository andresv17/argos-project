/**
 * Puertos del canal de correo de notificaciones (feature 023, Bloque F, R3, T3752/T3753; D23-26, REQ-INV23-018, REQ-INV23-019, INV-023-013).
 * - `notification_email_preferences`: solo las filas guardadas; el defecto del tema lo aplica el dominio (fila ausente = defecto, sin relleno masivo).
 * - `notification_email_dispatch`: reserva de envio unico por (usuario, clave de deduplicacion); sin correo, contenido, tipo ni mascota.
 * - Supresion (rebote o queja) y enlace de baja: puertos de la composicion; la tabla real y el token llegan en R4 (T3761, T3774). Sin ellos: nada suprimido y sin enlace de baja.
 *
 * @implements REQ-INV23-018, REQ-INV23-019, INV-023-013
 */
import type { EmailNotificationTopic } from '../../domain/notifications/email-topics.ts';

export interface NotificationEmailRepositoryPort {
  /** Solo las filas guardadas del usuario (no aplica defectos). */
  listStored(userId: string): Promise<Partial<Record<EmailNotificationTopic, boolean>>>;
  /** Upsert de los temas enviados (PUT parcial); los demas no se tocan ni se materializan. */
  upsert(userId: string, topics: Readonly<Partial<Record<EmailNotificationTopic, boolean>>>, now: string): Promise<void>;
  /** `INSERT ... ON CONFLICT DO NOTHING`: `true` si reservo la clave (primer envio), `false` si ya existia. */
  reserveDispatch(userId: string, dedupeKey: string, now: string): Promise<boolean>;
  /** Borra por lotes las reservas con `sent_at <= cutoff`; devuelve cuantas. */
  purgeDispatchBefore(cutoff: string, limit: number): Promise<number>;
}

/**
 * Consulta de direcciones suprimidas (rebote duro o queja; R4, T3761). `scope`:
 * - `'MARKETING'` (defecto; notificaciones y listas): bloquea CUALQUIER supresion (rebote duro o queja).
 * - `'ALL'` (transaccionales: reset, verificacion, invitaciones, avisos de cuenta): bloquea SOLO el rebote duro; una queja no impide un restablecimiento ni una verificacion (H-R4-02).
 */
export interface EmailSuppressionPort {
  isSuppressed(address: string, scope?: 'MARKETING' | 'ALL'): Promise<boolean>;
}

/** Enlaces de baja en un clic de un tema: la pagina visible (`/baja-correo#token=...`, fragmento) y el URL del POST de la cabecera RFC 8058 (`/api/email/unsubscribe?token=...`). */
export interface UnsubscribeLinks {
  readonly pageUrl: string;
  readonly oneClickUrl: string;
}

/** Enlace de baja de un tema; `null` si no hay conexion de baja (R3 sin R4). */
export interface NotificationUnsubscribePort {
  linkFor(userId: string, topic: EmailNotificationTopic): UnsubscribeLinks | null;
  /** Enlace de baja de una LISTA (`NOVEDADES`, R5 T3768); ausente o `null` = sin conexion de baja (con `requireUnsubscribe` el aviso no sale). */
  linkForList?(userId: string, list: 'NOVEDADES'): UnsubscribeLinks | null;
}

/** `email_subscriptions` (R4, T3761): lista Novedades; fila ausente = false (sin relleno masivo). */
export type EmailSubscriptionSource = 'REGISTRATION' | 'ACCOUNT' | 'UNSUBSCRIBE_LINK';

export interface EmailSubscriptionRepositoryPort {
  /** Estado efectivo de las listas del usuario. */
  get(userId: string): Promise<{ readonly NOVEDADES: boolean }>;
  /**
   * Alta (`subscribed = true`): escribe la fila con `consent_at = now`. Baja: pone `subscribed = false` y CONSERVA `consent_at` como prueba; sin fila previa no escribe nada (ausente = false). Idempotente.
   */
  set(userId: string, list: 'NOVEDADES', subscribed: boolean, source: EmailSubscriptionSource, now: string): Promise<void>;
  /** Ids de usuario con `subscribed = 1` y `consent_at` registrado, orden ascendente por `user_id`, estrictamente posteriores a `afterUserId` (`null` = desde el inicio); hasta `limit` (aviso de Novedades, R5 T3768). */
  listSubscribed(list: 'NOVEDADES', afterUserId: string | null, limit: number): Promise<string[]>;
  /** Borra por lotes las filas de baja con `updated_at <= cutoff` (24 meses); devuelve cuantas. */
  purgeUnsubscribedBefore(cutoff: string, limit: number): Promise<number>;
}

/** `email_suppressions` (R4, T3761/T3763): solo el HMAC de la direccion. */
export interface EmailSuppressionRecord {
  readonly providerEventId: string;
  readonly emailHash: string;
  readonly hashVersion: number;
  readonly reason: 'HARD_BOUNCE' | 'COMPLAINT' | 'MANUAL';
  readonly createdAt: string;
}

export interface EmailSuppressionRepositoryPort {
  /** `INSERT ... ON CONFLICT DO NOTHING` por `provider_event_id`: `true` si inserto, `false` si ya existia. */
  insert(record: EmailSuppressionRecord): Promise<boolean>;
  /** `true` si hay una supresion de esa direccion (hash y version vigentes); con `hardOnly` cuenta solo `HARD_BOUNCE`. */
  isSuppressed(emailHash: string, hashVersion: number, hardOnly: boolean): Promise<boolean>;
  /** Borra por lotes las direcciones cuyo ULTIMO evento tiene `created_at <= cutoff` (24 meses sin nuevos eventos); devuelve cuantas filas. */
  purgeBefore(cutoff: string, limit: number): Promise<number>;
}
