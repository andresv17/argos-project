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

/** Consulta de direcciones suprimidas (rebote duro o queja). Por defecto ninguna (R4 la conecta, T3761). */
export interface EmailSuppressionPort {
  isSuppressed(address: string): Promise<boolean>;
}

/** Enlace de baja en un clic del tema (`/baja-correo#token=...`, email-subscriptions 0.1.0). `null` mientras R4 (T3761/T3774) no lo conecte. */
export interface NotificationUnsubscribePort {
  linkFor(userId: string, topic: EmailNotificationTopic): string | null;
}
