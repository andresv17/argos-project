/**
 * Textos y reglas del bloque «Correo de Tipi» de /admin → Parámetros (023, Bloque F, R6, T3772; enmienda `admin-parameters` 1.16.0 APPROVED). Una fila por clave: modo de envío (`ALL`, `CRITICAL_ONLY`
 * o `PAUSED`), restablecimiento de contraseña (vigencia y límites por IP y por correo), baja en un clic, aviso a administradores y destinatarios del aviso de Novedades. Sin correos ni identificadores en
 * pantalla. El servidor sigue siendo la autoridad: las validaciones previas espejan su rango (el que informa en `constraints`).
 *
 * @implements REQ-INV23-029, EDGE-023-030, REQ-CFG9-001
 */
import type { ParameterConstraints, ParameterKey } from './parameters-api.ts';

export const EMAIL_OPS_KEYS = [
  'email.sending_mode',
  'auth.password_reset.ttl_minutes',
  'auth.password_reset.ip_limit_per_hour',
  'auth.password_reset.email_limit_per_hour',
  'email.unsubscribe.ip_limit_per_hour',
  'email.admin_notice.enabled',
  'email.admin_notice.min_interval_minutes',
  'email.novedades.max_recipients_per_send',
] as const satisfies readonly ParameterKey[];
export type EmailOpsKey = (typeof EMAIL_OPS_KEYS)[number];
export const isEmailOpsKey = (key: string): key is EmailOpsKey => (EMAIL_OPS_KEYS as readonly string[]).includes(key);

export const EMAIL_BLOCK_TITLE = 'Correo de Tipi';
export const EMAIL_SAVED_SUFFIX = 'guardado.';
export const EMAIL_MODES = ['ALL', 'CRITICAL_ONLY', 'PAUSED'] as const;
export const EMAIL_MODE_LABEL: Readonly<Record<string, string>> = {
  ALL: 'Enviar todo',
  CRITICAL_ONLY: 'Solo críticos (restablecimiento, verificación y avisos de seguridad)',
  PAUSED: 'En pausa (no sale ningún correo)',
};
export const EMAIL_MODE_HINT = 'Solo críticos deja salir restablecimiento de contraseña, verificación de correo y avisos de seguridad; no salen invitaciones ni notificaciones. En pausa no sale nada; el restablecimiento sigue respondiendo lo mismo para no revelar si el correo existe.';
export const EMAIL_PAUSED_LEGACY_NOTICE = 'La pausa de invitaciones por correo está activa: mientras lo esté, el modo efectivo es «En pausa», sea cual sea el modo elegido aquí.';
export const EMAIL_BOOLEAN_LABEL: Readonly<Record<string, string>> = { true: 'Activado', false: 'Apagado' };

interface FieldText {
  readonly heading: string;
  readonly unit?: string;
  readonly kind: 'mode' | 'boolean' | 'integer';
}
export const EMAIL_FIELD: Readonly<Record<EmailOpsKey, FieldText>> = {
  'email.sending_mode': { heading: 'Modo de envío de correos', kind: 'mode' },
  'auth.password_reset.ttl_minutes': { heading: 'Vigencia del enlace de restablecimiento', unit: 'minutos', kind: 'integer' },
  'auth.password_reset.ip_limit_per_hour': { heading: 'Restablecimientos por IP', unit: 'solicitudes por hora', kind: 'integer' },
  'auth.password_reset.email_limit_per_hour': { heading: 'Restablecimientos por correo', unit: 'solicitudes por hora', kind: 'integer' },
  'email.unsubscribe.ip_limit_per_hour': { heading: 'Bajas en un clic por IP', unit: 'bajas por hora', kind: 'integer' },
  'email.admin_notice.enabled': { heading: 'Aviso a administradores de solicitudes pendientes', kind: 'boolean' },
  'email.admin_notice.min_interval_minutes': { heading: 'Tiempo mínimo entre avisos a administradores', unit: 'minutos', kind: 'integer' },
  'email.novedades.max_recipients_per_send': { heading: 'Destinatarios por envío de Novedades', unit: 'destinatarios', kind: 'integer' },
};

export type EmailFieldCheck = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string };

/** Valida el borrador antes de enviarlo; el servidor repite la regla (422 si no coincide). */
export function validateEmailField(key: EmailOpsKey, raw: string, constraints: ParameterConstraints): EmailFieldCheck {
  const kind = EMAIL_FIELD[key].kind;
  if (kind === 'mode') return (EMAIL_MODES as readonly string[]).includes(raw) ? { ok: true, value: raw } : { ok: false, message: 'Elige Enviar todo, Solo críticos o En pausa.' };
  if (kind === 'boolean') return raw === 'true' || raw === 'false' ? { ok: true, value: raw } : { ok: false, message: 'Elige Activado o Apagado.' };
  const min = constraints.min ?? 1;
  const max = constraints.max ?? min;
  return /^[1-9]\d*$/.test(raw) && Number(raw) >= min && Number(raw) <= max ? { ok: true, value: raw } : { ok: false, message: `Escribe un número entero entre ${min} y ${max}, sin espacios.` };
}

/** Valor legible de un valor vigente o por defecto. */
export function emailShownValue(key: EmailOpsKey, value: string): string {
  const kind = EMAIL_FIELD[key].kind;
  if (kind === 'mode') return EMAIL_MODE_LABEL[value]?.split(' (')[0] ?? value;
  if (kind === 'boolean') return EMAIL_BOOLEAN_LABEL[value] ?? value;
  const unit = EMAIL_FIELD[key].unit;
  return unit === undefined ? value : `${value} ${unit}`;
}
