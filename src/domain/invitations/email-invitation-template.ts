/**
 * Plantilla del correo de invitación (feature 023, Bloque F, T3625; REQ-INV23-004). PURA: dice quién invita y lleva el enlace `/register#invite=<token>` (fragmento); NO incluye mascotas, hogares ni datos clínicos,
 * ni el motivo de la invitación. Los textos del invitador se escapan para HTML y se limpian de saltos de línea para el asunto (sin inyección de cabeceras).
 *
 * @implements REQ-INV23-004, REQ-INV23-010
 */
export interface InvitationEmailInput {
  readonly inviterDisplayName: string;
  readonly inviterUsername: string;
  /** Origen público sin barra final (`ARGOS_PUBLIC_BASE_URL`). */
  readonly publicBaseUrl: string;
  readonly token: string;
  readonly ttlDays: number;
}

export interface InvitationEmailContent {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u00ad]/g; // T-3 (/trinity): controles, bidireccionales y de ancho cero
const clean = (value: string, max: number): string => value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Enlace de registro con la invitación: el token va en el FRAGMENTO (`/register#invite=`), que el navegador no envía al servidor ni a `Referer` (T-1/C-3, orden de Neo). */
export const invitationLink = (publicBaseUrl: string, token: string): string => `${publicBaseUrl.replace(/\/+$/, '')}/register#invite=${encodeURIComponent(token)}`;

export function buildInvitationEmail(input: InvitationEmailInput): InvitationEmailContent {
  const name = clean(input.inviterDisplayName, 60) || 'Alguien';
  const username = clean(input.inviterUsername, 40);
  const link = invitationLink(input.publicBaseUrl, input.token);
  const subject = `${name} te invita a unirte a Tipi`;
  const who = username === '' ? name : `${name} (@${username})`;
  const text = [
    `${name} te invita a unirte a Tipi`,
    '',
    `Hola. ${who} te invitó a crear una cuenta en Tipi, la plataforma de seguimiento y bienestar para las mascotas del hogar.`,
    '',
    'Para aceptar, crea tu cuenta con este mismo correo:',
    link,
    '',
    `El enlace vale ${input.ttlDays} días y solo se puede usar una vez. Si no conoces a ${name} o no esperabas este correo, ignóralo: no se crea ninguna cuenta.`,
    '',
    'Tipi · tipi.pet. Este mensaje se envió porque alguien escribió tu correo en una invitación.',
  ].join('\n');
  const html = [
    '<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2a24;line-height:1.5">',
    `<h1 style="font-size:20px">${escapeHtml(name)} te invita a unirte a Tipi</h1>`,
    `<p>Hola. ${escapeHtml(who)} te invitó a crear una cuenta en Tipi, la plataforma de seguimiento y bienestar para las mascotas del hogar.</p>`,
    '<p>Para aceptar, crea tu cuenta con este mismo correo:</p>',
    `<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#2f5d46;color:#ffffff;border-radius:8px;text-decoration:none">Crear mi cuenta</a></p>`,
    `<p>Si el botón no funciona, copia este enlace en tu navegador:<br>${escapeHtml(link)}</p>`,
    `<p>El enlace vale ${input.ttlDays} días y solo se puede usar una vez. Si no conoces a ${escapeHtml(name)} o no esperabas este correo, ignóralo: no se crea ninguna cuenta.</p>`,
    '<p style="font-size:12px;color:#5a6a61">Tipi · tipi.pet. Este mensaje se envió porque alguien escribió tu correo en una invitación.</p>',
    '</body></html>',
  ].join('');
  return { subject, text, html };
}

/** Enlace de verificación de correo: el token va en el FRAGMENTO (`/verificar-correo#token=`), nunca en la consulta ni en la ruta (T3811). */
export const verificationLink = (publicBaseUrl: string, token: string): string => `${publicBaseUrl.replace(/\/+$/, '')}/verificar-correo#token=${encodeURIComponent(token)}`;

/** Correo de verificación de un registro nuevo (D23-19, REQ-AUT23-010): sin mascotas ni datos de la cuenta. */
export function buildVerificationEmail(input: { readonly publicBaseUrl: string; readonly token: string; readonly ttlHours: number }): InvitationEmailContent {
  const link = verificationLink(input.publicBaseUrl, input.token);
  const subject = 'Confirma tu correo en Tipi';
  const text = [
    'Confirma tu correo en Tipi',
    '',
    'Para terminar de crear tu cuenta, confirma tu correo con este enlace:',
    link,
    '',
    `El enlace vale ${input.ttlHours} horas y solo se puede usar una vez. Si no creaste una cuenta en Tipi, ignora este mensaje.`,
    '',
    'Tipi · tipi.pet.',
  ].join('\n');
  const html = [
    '<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2a24;line-height:1.5">',
    '<h1 style="font-size:20px">Confirma tu correo en Tipi</h1>',
    '<p>Para terminar de crear tu cuenta, confirma tu correo con este enlace:</p>',
    `<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#2f5d46;color:#ffffff;border-radius:8px;text-decoration:none">Confirmar mi correo</a></p>`,
    `<p>Si el botón no funciona, copia este enlace en tu navegador:<br>${escapeHtml(link)}</p>`,
    `<p>El enlace vale ${input.ttlHours} horas y solo se puede usar una vez. Si no creaste una cuenta en Tipi, ignora este mensaje.</p>`,
    '<p style="font-size:12px;color:#5a6a61">Tipi · tipi.pet.</p>',
    '</body></html>',
  ].join('');
  return { subject, text, html };
}
