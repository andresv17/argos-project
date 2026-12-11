/**
 * Temas del canal de correo de las notificaciones (feature 023, Bloque F, R3, T3752/T3753; contrato `notification-email-preferences` 0.1.0 APPROVED, D23-26). PURO, sin reloj ni E/S.
 * - Cinco temas con mapa PROPIO tema -> tipos de 016 (no es la categoria in-app: `HEALTH_QR` se parte en tres temas). `ACTIVITY` no tiene tipos con correo en 023 y no aparece (Cero Dead UI).
 * - Defecto de LECTURA: `true` SOLO para `QR_CONTACT_LEFT`; fila ausente = defecto del tema (sin escritura masiva a cuentas existentes).
 * - Un tipo fuera del mapa jamas llega al despachador (lista cerrada).
 *
 * @implements REQ-INV23-018, REQ-INV23-019, EDGE-023-026, INV-023-011
 */
import type { NotificationType } from './notification-policy.ts';

export const EMAIL_TOPICS = ['QR_CONTACT_LEFT', 'QR_SCANNED', 'ACTION_REQUIRED', 'HEALTH_REMINDERS', 'CAREGIVER'] as const;
export type EmailNotificationTopic = (typeof EMAIL_TOPICS)[number];

/** Valor efectivo cuando NO existe fila: unica fuente para el GET, el despachador y la UI. */
export const EMAIL_TOPIC_DEFAULTS: Readonly<Record<EmailNotificationTopic, boolean>> = {
  QR_CONTACT_LEFT: true,
  QR_SCANNED: false,
  ACTION_REQUIRED: false,
  HEALTH_REMINDERS: false,
  CAREGIVER: false,
};

/** Mapa tema -> tipos de 016 con correo en 023 (`x-sdd-catalog` del contrato). */
export const EMAIL_TOPIC_TYPES: Readonly<Record<EmailNotificationTopic, readonly NotificationType[]>> = {
  QR_CONTACT_LEFT: ['QR_CONTACT_LEFT'],
  QR_SCANNED: ['QR_SCANNED', 'QR_AUTO_DEACTIVATED'],
  ACTION_REQUIRED: ['CO_OWNER_INVITE_RECEIVED', 'HOUSEHOLD_INVITE_RECEIVED', 'CHIP_CLAIM_RECEIVED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED'],
  HEALTH_REMINDERS: ['VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON'],
  CAREGIVER: ['CARE_ROUTINE_OVERDUE', 'CARE_LINK_EXPIRING'],
};

const TYPE_TO_TOPIC: ReadonlyMap<string, EmailNotificationTopic> = new Map(EMAIL_TOPICS.flatMap((topic) => EMAIL_TOPIC_TYPES[topic].map((type): [string, EmailNotificationTopic] => [type, topic])));

/** Tema de correo de un tipo de 016, o `null` si el tipo no tiene correo (solo in-app). */
export const emailTopicOfType = (type: string): EmailNotificationTopic | null => TYPE_TO_TOPIC.get(type) ?? null;

export const isEmailTopic = (value: unknown): value is EmailNotificationTopic => typeof value === 'string' && (EMAIL_TOPICS as readonly string[]).includes(value);

/** Valores efectivos: defectos del codigo sobrepuestos con las filas guardadas del usuario. */
export function effectiveEmailTopics(stored: Readonly<Partial<Record<EmailNotificationTopic, boolean>>>): Record<EmailNotificationTopic, boolean> {
  const out = { ...EMAIL_TOPIC_DEFAULTS };
  for (const topic of EMAIL_TOPICS) if (typeof stored[topic] === 'boolean') out[topic] = stored[topic]!;
  return out;
}

/** Retencion de `notification_email_dispatch` (decision H-R3-01): filas con `sent_at` de mas de 45 dias. */
export const EMAIL_DISPATCH_RETENTION_DAYS = 45;
