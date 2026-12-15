/**
 * Plantillas transaccionales de cuenta (feature 023, Bloque F, R1 y R2, T3739/T3745/T3746; contrato `email-transactional` 0.1.0, APPROVED T3744; prototipos aprobados `claude/prototipos-023-r1r2/`). PURAS: texto fijo con campos
 * sustituidos y escapados, sin HTML libre del usuario. Catalogo CERRADO: un tipo o un campo fuera de la tabla falla cerrado (`TransactionalTemplateError`). Ningun correo lleva datos clinicos, microchip, identidad de la
 * contraparte ni datos del lector del QR (INV-023-011); los tokens viajan solo en el FRAGMENTO del enlace.
 *
 * Modo de envio (contrato, derivado d): `CRITICAL` sale en `ALL` y `CRITICAL_ONLY`; `ALL` solo en `ALL`; en `PAUSED` no sale ninguna.
 *
 * 024 (T3976, contrato `email-transactional` 0.1.5, APPROVED T3971): `PASSWORD_CREATED` y `GOOGLE_UNLINKED` (modo CRITICAL; sin contrasena, token ni identificador de Google).
 *
 * @implements REQ-INV23-012, REQ-INV23-013, REQ-INV23-015, REQ-INV23-016, REQ-INV23-017, INV-023-011, INV-023-013, REQ-CRD24-004
 */
import { addMillis } from '../auth/utc-timestamp.ts';

export interface TransactionalEmailContent {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

export type TransactionalSendMode = 'CRITICAL' | 'ALL';

/** Catalogo de las plantillas de R1 y R2 (las de R3..R5 del contrato se agregan en sus sub-bloques). `fields` = campos de entrada permitidos por tipo. */
export const TRANSACTIONAL_TEMPLATE_CATALOG = {
  PASSWORD_RESET_LINK: { mode: 'CRITICAL', fields: ['token', 'expiresInMinutes'] },
  PASSWORD_RESET_GOOGLE_ONLY: { mode: 'CRITICAL', fields: [] },
  PASSWORD_CHANGED: { mode: 'CRITICAL', fields: ['changedAt', 'scope'] },
  GOOGLE_LINKED: { mode: 'CRITICAL', fields: ['linkedAt'] },
  PASSWORD_CREATED: { mode: 'CRITICAL', fields: ['username', 'createdAt', 'via'] },
  GOOGLE_UNLINKED: { mode: 'CRITICAL', fields: ['username', 'unlinkedAt'] },
  ACCOUNT_DELETED: { mode: 'CRITICAL', fields: ['deletedAt'] },
  ACCOUNT_APPROVED: { mode: 'ALL', fields: ['username'] },
  ACCOUNT_REJECTED: { mode: 'ALL', fields: [] },
  ADMIN_PENDING_REQUESTS: { mode: 'ALL', fields: ['pendingCount'] },
} as const satisfies Record<string, { readonly mode: TransactionalSendMode; readonly fields: readonly string[] }>;

export type TransactionalTemplateType = keyof typeof TRANSACTIONAL_TEMPLATE_CATALOG;
export type TransactionalFields = Readonly<Record<string, string | number>>;

export class TransactionalTemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransactionalTemplateError';
  }
}

export const isTransactionalTemplateType = (value: unknown): value is TransactionalTemplateType => typeof value === 'string' && Object.prototype.hasOwnProperty.call(TRANSACTIONAL_TEMPLATE_CATALOG, value);

/** `true` si la plantilla sale con el modo de envio vigente (`PAUSED` no deja salir ninguna). */
export function templateAllowedInMode(type: TransactionalTemplateType, mode: 'ALL' | 'CRITICAL_ONLY' | 'PAUSED'): boolean {
  if (mode === 'PAUSED') return false;
  return mode === 'ALL' || TRANSACTIONAL_TEMPLATE_CATALOG[type].mode === 'CRITICAL';
}

const BRAND = 'Tipi';
const AUTOMATIC = 'Este es un mensaje automático de seguridad de tu cuenta. No respondas a este correo.';
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u00ad]/g;
const clean = (value: string, max: number): string => value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const base = (publicBaseUrl: string): string => publicBaseUrl.replace(/\/+$/, '');

/** Enlace de restablecimiento: el token va en el FRAGMENTO (`/restablecer-clave#token=`), nunca en la ruta ni en la consulta (regla de 015; T3740). */
export const passwordResetLink = (publicBaseUrl: string, token: string): string => `${base(publicBaseUrl)}/restablecer-clave#token=${encodeURIComponent(token)}`;

/** Instante canonico UTC a «11 de diciembre de 2026, 10:42 (hora de Colombia)». Colombia es UTC-5 sin horario de verano: aritmetica pura, sin reloj ni `Intl`. */
export function formatColombiaInstant(utcTimestamp: string): string {
  const local = addMillis(utcTimestamp, -5 * 3_600_000);
  const day = Number(local.slice(8, 10));
  return `${day} de ${MONTHS[Number(local.slice(5, 7)) - 1]!} de ${local.slice(0, 4)}, ${local.slice(11, 16)} (hora de Colombia)`;
}

interface Layout {
  readonly subject: string;
  readonly heading: string;
  /** Parrafos antes del boton; el valor entre `{{b:...}}` se pone en negrita en el HTML. */
  readonly intro: readonly string[];
  readonly button?: { readonly label: string; readonly url: string };
  readonly outro: readonly string[];
  readonly footer: string;
}

const bold = (value: string): string => `{{b:${value}}}`;
const plain = (line: string): string => line.replace(/\{\{b:([^}]*)\}\}/g, '$1');
const html = (line: string): string => escapeHtml(line.replace(/\{\{b:([^}]*)\}\}/g, '\u0001$1\u0002')).replace(/\u0001/g, '<strong>').replace(/\u0002/g, '</strong>');

function render(layout: Layout): TransactionalEmailContent {
  const lines: string[] = [layout.heading, '', ...layout.intro.flatMap((p) => [plain(p), ''])];
  if (layout.button !== undefined) lines.push(`${layout.button.label}:`, layout.button.url, '');
  for (const p of layout.outro) lines.push(plain(p), '');
  lines.push(layout.footer);
  const parts = [
    '<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2a24;line-height:1.5">',
    `<h1 style="font-size:20px">${escapeHtml(layout.heading)}</h1>`,
    ...layout.intro.map((p) => `<p>${html(p)}</p>`),
  ];
  if (layout.button !== undefined) {
    parts.push(
      `<p><a href="${escapeHtml(layout.button.url)}" style="display:inline-block;padding:10px 18px;background:#2f5d46;color:#ffffff;border-radius:8px;text-decoration:none">${escapeHtml(layout.button.label)}</a></p>`,
      `<p>Si el botón no funciona, copia esta dirección en tu navegador:<br>${escapeHtml(layout.button.url)}</p>`,
    );
  }
  parts.push(...layout.outro.map((p) => `<p>${html(p)}</p>`), `<p style="font-size:12px;color:#5a6a61">${escapeHtml(layout.footer)}</p>`, '</body></html>');
  return { subject: layout.subject, text: lines.join('\n'), html: parts.join('') };
}

function requireFields(type: TransactionalTemplateType, fields: TransactionalFields): void {
  const allowed: readonly string[] = TRANSACTIONAL_TEMPLATE_CATALOG[type].fields;
  for (const key of Object.keys(fields)) if (!allowed.includes(key)) throw new TransactionalTemplateError(`${type}: campo fuera del catalogo (${key})`);
  for (const key of allowed) if (fields[key] === undefined) throw new TransactionalTemplateError(`${type}: falta el campo ${key}`);
}

const str = (fields: TransactionalFields, key: string): string => {
  const value = fields[key];
  if (typeof value !== 'string') throw new TransactionalTemplateError(`campo ${key} no es texto`);
  return value;
};
const int = (fields: TransactionalFields, key: string): number => {
  const value = fields[key];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) throw new TransactionalTemplateError(`campo ${key} no es un entero`);
  return value;
};

/** Construye el correo de una plantilla del catalogo cerrado; falla cerrado ante un tipo o campo desconocido. */
export function buildTransactionalEmail(type: TransactionalTemplateType, publicBaseUrl: string, fields: TransactionalFields = {}): TransactionalEmailContent {
  if (!isTransactionalTemplateType(type)) throw new TransactionalTemplateError('tipo de plantilla fuera del catalogo');
  requireFields(type, fields);
  const origin = base(publicBaseUrl);
  switch (type) {
    case 'PASSWORD_RESET_LINK': {
      const minutes = int(fields, 'expiresInMinutes');
      return render({
        subject: `Crea una clave nueva para ${BRAND}`,
        heading: 'Crea una clave nueva',
        intro: [`Recibimos una solicitud para restablecer la clave de tu cuenta de ${BRAND}. Usa el botón para elegir una nueva.`],
        button: { label: 'Crear clave nueva', url: passwordResetLink(origin, str(fields, 'token')) },
        outro: [`El enlace sirve una sola vez y vence en ${bold(`${minutes} minutos`)}. Si no lo pediste, ignora este correo: tu clave actual sigue igual.`],
        footer: AUTOMATIC,
      });
    }
    case 'PASSWORD_RESET_GOOGLE_ONLY':
      return render({
        subject: `Cómo entrar a ${BRAND}`,
        heading: 'Entra con tu cuenta de Google',
        intro: [`Alguien pidió ayuda para entrar a ${BRAND} con este correo. Tu cuenta no usa una clave de ${BRAND}: ingresa con el botón «Continuar con Google» del inicio de sesión.`],
        button: { label: 'Ir al inicio de sesión', url: `${origin}/login` },
        outro: ['Si no fuiste tú, no necesitas hacer nada.'],
        footer: AUTOMATIC,
      });
    case 'PASSWORD_CHANGED':
      return render({
        subject: `Tu clave de ${BRAND} cambió`,
        heading: 'Tu clave cambió',
        intro: [`La clave de tu cuenta de ${BRAND} se cambió el ${bold(formatColombiaInstant(str(fields, 'changedAt')))}. ${str(fields, 'scope') === 'ALL' ? 'Por seguridad cerramos todas tus sesiones abiertas.' : 'Por seguridad cerramos tus otras sesiones abiertas; la que estás usando sigue abierta.'}`, `Si no fuiste tú, restablece tu clave de inmediato y escríbenos desde la sección de ayuda de ${BRAND}.`],
        button: { label: 'Restablecer mi clave', url: `${origin}/restablecer-clave` },
        outro: [],
        footer: AUTOMATIC,
      });
    case 'GOOGLE_LINKED':
      return render({
        subject: `Vinculaste Google a tu cuenta de ${BRAND}`,
        heading: 'Vinculaste una cuenta de Google',
        intro: [`El ${bold(formatColombiaInstant(str(fields, 'linkedAt')))} se vinculó una cuenta de Google a tu cuenta de ${BRAND}. Desde ahora también puedes entrar con ese botón.`, 'Si no fuiste tú, restablece tu clave de inmediato y revisa «Mi cuenta».'],
        button: { label: 'Restablecer mi clave', url: `${origin}/restablecer-clave` },
        outro: [],
        footer: AUTOMATIC,
      });
    case 'PASSWORD_CREATED': {
      const via = str(fields, 'via');
      if (via !== 'RESET_LINK' && via !== 'ACCOUNT_PAGE') throw new TransactionalTemplateError('campo via fuera del catalogo');
      return render({
        subject: `Creaste una clave para tu cuenta de ${BRAND}`,
        heading: 'Creaste una clave nueva',
        intro: [
          `Hola, ${bold(clean(str(fields, 'username'), 40))}. El ${bold(formatColombiaInstant(str(fields, 'createdAt')))} se creó la primera clave de tu cuenta de ${BRAND}, ${via === 'RESET_LINK' ? 'con el enlace que pediste por correo' : 'desde «Mi cuenta», después de confirmar tu identidad con Google'}. Desde ahora también puedes entrar con tu usuario y tu clave.`,
          `${via === 'RESET_LINK' ? 'Por seguridad cerramos todas tus sesiones abiertas.' : 'Por seguridad cerramos tus otras sesiones abiertas; la que estás usando sigue abierta.'} Si no fuiste tú, restablece tu clave de inmediato y revisa «Mi cuenta».`,
        ],
        button: { label: 'Restablecer mi clave', url: `${origin}/restablecer-clave` },
        outro: [],
        footer: AUTOMATIC,
      });
    }
    case 'GOOGLE_UNLINKED':
      return render({
        subject: `Desvinculaste Google de tu cuenta de ${BRAND}`,
        heading: 'Desvinculaste tu cuenta de Google',
        intro: [`Hola, ${bold(clean(str(fields, 'username'), 40))}. El ${bold(formatColombiaInstant(str(fields, 'unlinkedAt')))} se desvinculó la cuenta de Google de tu cuenta de ${BRAND}. Desde ahora entras solo con tu usuario o correo y tu clave.`, 'Si no fuiste tú, restablece tu clave de inmediato y revisa «Mi cuenta».'],
        button: { label: 'Restablecer mi clave', url: `${origin}/restablecer-clave` },
        outro: [],
        footer: AUTOMATIC,
      });
    case 'ACCOUNT_DELETED':
      return render({
        subject: `Eliminamos tu cuenta de ${BRAND}`,
        heading: 'Tu cuenta fue eliminada',
        intro: [`El ${bold(formatColombiaInstant(str(fields, 'deletedAt')))} eliminamos tu cuenta de ${BRAND} y no volveremos a escribirte a este correo.`, `Si no pediste esto, contacta a un administrador de ${BRAND} cuanto antes.`],
        outro: [],
        footer: AUTOMATIC,
      });
    case 'ACCOUNT_APPROVED':
      return render({
        subject: `Tu cuenta de ${BRAND} fue aprobada`,
        heading: 'Tu cuenta está activa',
        intro: [`Hola, ${bold(clean(str(fields, 'username'), 40))}. Un administrador aprobó tu cuenta. Ya puedes iniciar sesión.`],
        button: { label: 'Iniciar sesión', url: `${origin}/login` },
        outro: [],
        footer: `Recibes este correo porque pediste una cuenta en ${BRAND}. No respondas a este mensaje.`,
      });
    case 'ACCOUNT_REJECTED':
      return render({
        subject: `Sobre tu solicitud en ${BRAND}`,
        heading: 'No pudimos activar tu cuenta',
        intro: [`Revisamos tu solicitud y, por ahora, no pudimos activar tu cuenta de ${BRAND}.`, 'Si crees que se trata de un error, puedes volver a solicitar el acceso más adelante.'],
        outro: [],
        footer: `Recibes este correo porque pediste una cuenta en ${BRAND}. No respondas a este mensaje.`,
      });
    case 'ADMIN_PENDING_REQUESTS': {
      const count = int(fields, 'pendingCount');
      return render({
        subject: 'Hay solicitudes de cuenta pendientes',
        heading: 'Solicitudes pendientes',
        intro: [`${bold(String(count))} ${count === 1 ? 'solicitud de cuenta espera' : 'solicitudes de cuenta esperan'} revisión.`],
        button: { label: 'Revisar solicitudes', url: `${origin}/admin` },
        outro: [],
        footer: `Recibes este resumen por ser administrador de ${BRAND}. El envío se configura en Parámetros. No respondas a este mensaje.`,
      });
    }
  }
}
