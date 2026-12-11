/**
 * Plantillas de correo de NOTIFICACION (feature 023, Bloque F, R3, T3753 y R5, T3767; contrato `email-transactional` 0.1.3 APPROVED, familia `NOTIFICATION`; prototipo aprobado `claude/prototipos-023-r3/`). PURAS: texto fijo con campos
 * sustituidos y escapados, sin HTML libre del usuario. Catalogo CERRADO (12 plantillas: 3 de R3 y 9 de R5, de las cuales 8 son NOTIFICATION y NEWS_PUBLISHED, de lista, vive en `news-template.ts`): un tipo o un campo fuera de la tabla falla cerrado.
 * Ningun correo lleva datos clinicos, microchip, identidad de la contraparte ni datos del lector del QR (nombre, medio, nota, IP, token, hash; INV-023-011). Marca Tipi (directiva 258).
 * Pie: motivo del envio, «Apagar este tipo de correos» (enlace de baja de `email-subscriptions` 0.1.0 cuando R4 lo conecta) y ajuste en Mi cuenta -> Preferencias de correo.
 *
 * @implements REQ-INV23-019, REQ-INV23-020, REQ-INV23-025, REQ-INV23-026, REQ-INV23-027, INV-023-011, INV-023-013
 */
import { formatColombiaInstant, type TransactionalEmailContent } from './transactional-templates.ts';
import type { EmailNotificationTopic } from '../notifications/email-topics.ts';

export const NOTIFICATION_TEMPLATE_CATALOG = {
  QR_CONTACT_LEFT: { topic: 'QR_CONTACT_LEFT', fields: ['username', 'petName', 'petLink'] },
  QR_SCANNED: { topic: 'QR_SCANNED', fields: ['username', 'petName', 'occurredAt'] },
  QR_AUTO_DEACTIVATED: { topic: 'QR_SCANNED', fields: ['username', 'petName'] },
  // R5 (0.1.3): ACTION_REQUIRED sin datos de la contraparte, del invitador, del hogar ni microchip; recordatorios solo con fecha.
  INVITE_EXISTING_USER: { topic: 'ACTION_REQUIRED', fields: ['username', 'inviteKind', 'appLink'] },
  CHIP_CLAIM_RECEIVED: { topic: 'ACTION_REQUIRED', fields: ['username', 'petName', 'appLink'] },
  DISPUTE_OPENED: { topic: 'ACTION_REQUIRED', fields: ['username', 'petName', 'appLink'] },
  DISPUTE_RESOLVED: { topic: 'ACTION_REQUIRED', fields: ['username', 'petName', 'appLink'] },
  VACCINE_DUE_SOON: { topic: 'HEALTH_REMINDERS', fields: ['username', 'petName', 'occurredAt', 'petLink'] },
  DEWORMING_DUE_SOON: { topic: 'HEALTH_REMINDERS', fields: ['username', 'petName', 'occurredAt', 'petLink'] },
  CARE_ROUTINE_OVERDUE: { topic: 'CAREGIVER', fields: ['username', 'petName', 'occurredAt', 'petLink'] },
  CARE_LINK_EXPIRING: { topic: 'CAREGIVER', fields: ['username', 'petName', 'occurredAt', 'petLink'] },
} as const satisfies Record<string, { readonly topic: EmailNotificationTopic; readonly fields: readonly string[] }>;

export type NotificationTemplateType = keyof typeof NOTIFICATION_TEMPLATE_CATALOG;
export type NotificationFields = Readonly<Record<string, string>>;

export class NotificationTemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotificationTemplateError';
  }
}

export const isNotificationTemplateType = (value: unknown): value is NotificationTemplateType => typeof value === 'string' && Object.prototype.hasOwnProperty.call(NOTIFICATION_TEMPLATE_CATALOG, value);

/**
 * Mapa tipo de 016 -> plantilla (0.1.3 `x-sdd-derived` (i)): `inviteKind` solo selecciona texto fijo. Un tipo fuera del mapa (solo in-app) devuelve `null`: el despachador no envia ni reserva.
 */
export const TEMPLATE_OF_NOTIFICATION_TYPE: Readonly<Record<string, { readonly template: NotificationTemplateType; readonly inviteKind?: InviteKind }>> = {
  QR_CONTACT_LEFT: { template: 'QR_CONTACT_LEFT' },
  QR_SCANNED: { template: 'QR_SCANNED' },
  QR_AUTO_DEACTIVATED: { template: 'QR_AUTO_DEACTIVATED' },
  CO_OWNER_INVITE_RECEIVED: { template: 'INVITE_EXISTING_USER', inviteKind: 'CO_OWNER' },
  HOUSEHOLD_INVITE_RECEIVED: { template: 'INVITE_EXISTING_USER', inviteKind: 'HOUSEHOLD' },
  CHIP_CLAIM_RECEIVED: { template: 'CHIP_CLAIM_RECEIVED' },
  DISPUTE_OPENED: { template: 'DISPUTE_OPENED' },
  DISPUTE_RESOLVED: { template: 'DISPUTE_RESOLVED' },
  VACCINE_DUE_SOON: { template: 'VACCINE_DUE_SOON' },
  DEWORMING_DUE_SOON: { template: 'DEWORMING_DUE_SOON' },
  CARE_ROUTINE_OVERDUE: { template: 'CARE_ROUTINE_OVERDUE' },
  CARE_LINK_EXPIRING: { template: 'CARE_LINK_EXPIRING' },
};

export type InviteKind = 'HOUSEHOLD' | 'CO_OWNER';
export const templateOfNotificationType = (type: string): { readonly template: NotificationTemplateType; readonly inviteKind?: InviteKind } | null =>
  Object.prototype.hasOwnProperty.call(TEMPLATE_OF_NOTIFICATION_TYPE, type) ? TEMPLATE_OF_NOTIFICATION_TYPE[type]! : null;

/** Tipos cuyo recordatorio se colapsa por (usuario, tipo, mascota, fecha de vencimiento) ademas de la clave de 016 (EDGE-023-029). */
export const REMINDER_TEMPLATES: readonly NotificationTemplateType[] = ['VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON', 'CARE_ROUTINE_OVERDUE', 'CARE_LINK_EXPIRING'];

/** Etiqueta de cada tema (la misma de la pantalla «Preferencias de correo»). */
export const EMAIL_TOPIC_LABELS: Readonly<Record<EmailNotificationTopic, string>> = {
  QR_CONTACT_LEFT: 'Alguien dejó un mensaje sobre tu mascota',
  QR_SCANNED: 'Se escaneó el QR de tu mascota',
  ACTION_REQUIRED: 'Acciones que esperan tu respuesta',
  HEALTH_REMINDERS: 'Recordatorios de salud',
  CAREGIVER: 'Cuidadores',
};

const BRAND = 'Tipi';
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u00ad]/g;
const clean = (value: string, max: number): string => value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const base = (publicBaseUrl: string): string => publicBaseUrl.replace(/\/+$/, '');

/** Enlace directo a la ficha de la mascota (ruta autenticada `/?pet=<id>`, 016): sin token ni dato del lector. */
export const petLinkOf = (publicBaseUrl: string, petId: string): string => `${base(publicBaseUrl)}/?pet=${encodeURIComponent(petId)}`;

/** Enlace a Solicitudes (R5: los avisos ACTION_REQUIRED no llevan detalle; el detalle vive en la app). */
export const requestsLinkOf = (publicBaseUrl: string): string => `${base(publicBaseUrl)}/solicitudes`;

export interface NotificationEmailOptions {
  /** Enlace de baja en un clic (`/baja-correo#token=...`); `null` mientras R4 (T3761/T3774) no lo conecte: el pie remite a Mi cuenta. */
  readonly unsubscribeUrl: string | null;
}

/** Enlace del correo: debe nacer del origen de la app (falla cerrado); `pet` exige la ruta `/?pet=`. */
function requireOwnLink(url: string, origin: string, pet: boolean): void {
  const ok = pet ? url.startsWith(`${origin}/?pet=`) : url === origin || url.startsWith(`${origin}/`);
  if (!ok) throw new NotificationTemplateError('enlace fuera del origen de la aplicacion');
}

/** Dia (hora de Colombia) de un vencimiento: 016 ancla los recordatorios sanitarios en la medianoche de Bogota, asi que el instante UTC se muestra sin hora. */
export function formatColombiaDay(instant: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(instant)) throw new NotificationTemplateError('fecha de vencimiento invalida');
  return formatColombiaInstant(instant).split(',')[0]!;
}

function requireFields(type: NotificationTemplateType, fields: NotificationFields): void {
  const allowed: readonly string[] = NOTIFICATION_TEMPLATE_CATALOG[type].fields;
  for (const key of Object.keys(fields)) if (!allowed.includes(key)) throw new NotificationTemplateError(`${type}: campo fuera del catalogo (${key})`);
  for (const key of allowed) if (typeof fields[key] !== 'string' || fields[key] === '') throw new NotificationTemplateError(`${type}: falta el campo ${key}`);
}

interface Layout {
  readonly subject: string;
  readonly heading: string;
  readonly lead: string;
  readonly body: string;
  readonly strong: readonly string[];
  readonly button: { readonly label: string; readonly url: string };
}

/** Construye el correo de una plantilla de notificacion; falla cerrado ante un tipo o campo desconocido. */
export function buildNotificationEmail(type: NotificationTemplateType, publicBaseUrl: string, fields: NotificationFields, options: NotificationEmailOptions): TransactionalEmailContent {
  if (!isNotificationTemplateType(type)) throw new NotificationTemplateError('tipo de plantilla fuera del catalogo');
  requireFields(type, fields);
  const origin = base(publicBaseUrl);
  const username = clean(fields['username']!, 60);
  const petName = clean(fields['petName'] ?? '', 60);
  const topic = NOTIFICATION_TEMPLATE_CATALOG[type].topic;
  let layout: Layout;
  switch (type) {
    case 'QR_CONTACT_LEFT':
      layout = {
        subject: `Alguien dejó un mensaje sobre tu mascota en ${BRAND}`,
        heading: 'Alguien dejó un mensaje sobre tu mascota',
        lead: `Hola, ${username}.`,
        body: `Alguien dejó un mensaje sobre tu mascota ${petName}. Míralo en ${BRAND}.`,
        strong: [username, petName],
        button: { label: `Ver la ficha de ${petName}`, url: fields['petLink']! },
      };
      if (!layout.button.url.startsWith(`${origin}/?pet=`)) throw new NotificationTemplateError('petLink fuera del origen de la aplicacion');
      break;
    case 'QR_SCANNED':
      layout = {
        subject: `Se escaneó el QR de tu mascota en ${BRAND}`,
        heading: 'Se escaneó el QR de tu mascota',
        lead: `Hola, ${username}.`,
        body: `Alguien escaneó el QR de tu mascota ${petName} el ${formatColombiaInstant(fields['occurredAt']!)}.`,
        strong: [username, petName],
        button: { label: `Abrir ${BRAND}`, url: origin },
      };
      break;
    case 'QR_AUTO_DEACTIVATED':
      layout = {
        subject: `El QR de tu mascota se desactivó en ${BRAND}`,
        heading: 'El QR de tu mascota se desactivó',
        lead: `Hola, ${username}.`,
        body: `El QR de emergencia de tu mascota ${petName} se desactivó automáticamente. Puedes revisarlo en ${BRAND}.`,
        strong: [username, petName],
        button: { label: `Abrir ${BRAND}`, url: origin },
      };
      break;
    case 'INVITE_EXISTING_USER': {
      const kind = fields['inviteKind'];
      if (kind !== 'HOUSEHOLD' && kind !== 'CO_OWNER') throw new NotificationTemplateError('INVITE_EXISTING_USER: inviteKind fuera del catalogo');
      layout = {
        subject: `Tienes una acción pendiente en ${BRAND}`,
        heading: 'Tienes una acción pendiente',
        lead: `Hola, ${username}.`,
        body: kind === 'HOUSEHOLD' ? `Tienes una invitación a una Manada esperando tu respuesta en ${BRAND}.` : `Tienes una invitación de co-propiedad esperando tu respuesta en ${BRAND}.`,
        strong: [username],
        button: { label: 'Ver mis solicitudes', url: fields['appLink']! },
      };
      requireOwnLink(layout.button.url, origin, false);
      break;
    }
    case 'CHIP_CLAIM_RECEIVED':
    case 'DISPUTE_OPENED':
    case 'DISPUTE_RESOLVED':
      layout = {
        subject: `Tienes una acción pendiente en ${BRAND}`,
        heading: 'Tienes una acción pendiente',
        lead: `Hola, ${username}.`,
        body: type === 'DISPUTE_RESOLVED' ? `Hay una novedad sobre una solicitud de tu mascota ${petName}. Revísala en ${BRAND}.` : `Tienes una solicitud pendiente sobre tu mascota ${petName}. Revísala en ${BRAND}.`,
        strong: [username, petName],
        button: { label: 'Ver mis solicitudes', url: fields['appLink']! },
      };
      requireOwnLink(layout.button.url, origin, false);
      break;
    case 'VACCINE_DUE_SOON':
    case 'DEWORMING_DUE_SOON':
      layout = {
        subject: `Un recordatorio de salud de tu mascota en ${BRAND}`,
        heading: 'Un recordatorio de salud de tu mascota',
        lead: `Hola, ${username}.`,
        body: `A ${petName} le toca un control de salud pronto, el ${formatColombiaDay(fields['occurredAt']!)}. Revisa su ficha en ${BRAND}.`,
        strong: [username, petName],
        button: { label: `Ver la ficha de ${petName}`, url: fields['petLink']! },
      };
      requireOwnLink(layout.button.url, origin, true);
      break;
    case 'CARE_ROUTINE_OVERDUE':
      layout = {
        subject: `Una rutina de cuidado está atrasada en ${BRAND}`,
        heading: 'Una rutina de cuidado está atrasada',
        lead: `Hola, ${username}.`,
        body: `Una rutina de cuidado de ${petName} quedó pendiente el ${formatColombiaInstant(fields['occurredAt']!)}. Revísala en ${BRAND}.`,
        strong: [username, petName],
        button: { label: `Ver la ficha de ${petName}`, url: fields['petLink']! },
      };
      requireOwnLink(layout.button.url, origin, true);
      break;
    case 'CARE_LINK_EXPIRING':
      layout = {
        subject: `Un enlace de cuidador está por vencer en ${BRAND}`,
        heading: 'Un enlace de cuidador está por vencer',
        lead: `Hola, ${username}.`,
        body: `Un enlace de cuidador temporal de ${petName} vence el ${formatColombiaInstant(fields['occurredAt']!)}. Puedes revisarlo en ${BRAND}.`,
        strong: [username, petName],
        button: { label: `Ver la ficha de ${petName}`, url: fields['petLink']! },
      };
      requireOwnLink(layout.button.url, origin, true);
      break;
  }
  const label = EMAIL_TOPIC_LABELS[topic];
  const reason = `Recibes este correo porque tienes activado el tema «${label}».`;
  const adjust = 'ajústalo en Mi cuenta → Preferencias de correo.';
  const footerText = options.unsubscribeUrl === null ? `${reason} Puedes apagarlo en Mi cuenta → Preferencias de correo. No respondas a este mensaje.` : `${reason} Apagar este tipo de correos: ${options.unsubscribeUrl} o ${adjust} No respondas a este mensaje.`;
  const bold = (text: string): string => layout.strong.reduce((acc, s) => acc.replace(escapeHtml(s), `<strong>${escapeHtml(s)}</strong>`), escapeHtml(text));
  const footerHtml =
    options.unsubscribeUrl === null
      ? `${escapeHtml(reason)} Puedes apagarlo en Mi cuenta → Preferencias de correo. No respondas a este mensaje.`
      : `${escapeHtml(reason)} <a href="${escapeHtml(options.unsubscribeUrl)}">Apagar este tipo de correos</a> o ${escapeHtml(adjust)} No respondas a este mensaje.`;
  const text = [layout.heading, '', layout.lead, layout.body, '', `${layout.button.label}:`, layout.button.url, '', footerText].join('\n');
  const html = [
    '<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2a24;line-height:1.5">',
    `<p style="font-weight:700;color:#2f5d46">${BRAND}</p>`,
    `<h1 style="font-size:20px">${escapeHtml(layout.heading)}</h1>`,
    `<p>${bold(layout.lead)} ${bold(layout.body)}</p>`,
    `<p><a href="${escapeHtml(layout.button.url)}" style="display:inline-block;padding:10px 18px;background:#2f5d46;color:#ffffff;border-radius:8px;text-decoration:none">${escapeHtml(layout.button.label)}</a></p>`,
    `<p>Si el botón no funciona, copia esta dirección en tu navegador:<br>${escapeHtml(layout.button.url)}</p>`,
    `<p style="font-size:12px;color:#5a6a61">${footerHtml}</p>`,
    '</body></html>',
  ].join('');
  return { subject: layout.subject, text, html };
}
