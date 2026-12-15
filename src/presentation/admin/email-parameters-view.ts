/**
 * Textos y reglas del bloque «Correo de Tipi» de /admin → Parámetros (023, Bloque F, R6, T3772; enmienda `admin-parameters` 1.16.0 APPROVED). Una fila por clave: modo de envío (`ALL`, `CRITICAL_ONLY`
 * o `PAUSED`), restablecimiento de contraseña (vigencia y límites por IP y por correo), baja en un clic, aviso a administradores y destinatarios del aviso de Novedades. Sin correos ni identificadores en
 * pantalla. El servidor sigue siendo la autoridad: las validaciones previas espejan su rango (el que informa en `constraints`).
 *
 * @implements REQ-INV23-029, EDGE-023-030, REQ-CFG9-001, EDGE-024-012
 */
import type { ParameterConstraints, ParameterKey } from './parameters-api.ts';
import { microToUsdField, parseUsdToMicro, usdAmount } from './scene-limits-view.ts';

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
/**
 * 024 Bloque F (T4010, REQ-PAR24-001): seis claves de invitaciones por correo y verificacion, ya `writable` en el catalogo (solo SUPER_ADMIN escribe; el resto ve solo lectura).
 * Van aparte de `EMAIL_OPS_KEYS` porque esa lista se fija contra el orden del contrato `admin-parameters` 1.16.0 (t3772).
 */
export const EMAIL_DELIVERY_KEYS = [
  'invitations.email.ttl_days',
  'invitations.email.max_active_per_user',
  'invitations.email.ip_limit_per_hour',
  'email.sending_paused',
  'email.verification_required',
  'email.verification.ttl_hours',
] as const satisfies readonly ParameterKey[];
/** 024 Bloque N (T4152): tarifa por correo para el costo mensual estimado; se escribe y se ve en USD (INV-024-007). Va despues de las de entrega. */
export const EMAIL_COST_KEYS = ['email.cost_micro_usd_per_email'] as const satisfies readonly ParameterKey[];
export type EmailDeliveryKey = (typeof EMAIL_DELIVERY_KEYS)[number];
/** Orden de pantalla: las 8 de 023, las 6 de 024 (Bloque F) y la tarifa por correo (Bloque N). */
export const EMAIL_PANEL_KEYS = [...EMAIL_OPS_KEYS, ...EMAIL_DELIVERY_KEYS, ...EMAIL_COST_KEYS] as const;
export type EmailOpsKey = (typeof EMAIL_PANEL_KEYS)[number];
export const isEmailOpsKey = (key: string): key is EmailOpsKey => (EMAIL_PANEL_KEYS as readonly string[]).includes(key);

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
  readonly kind: 'mode' | 'boolean' | 'integer' | 'usd';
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
  'invitations.email.ttl_days': { heading: 'Vigencia del enlace de invitación por correo', unit: 'días', kind: 'integer' },
  'invitations.email.max_active_per_user': { heading: 'Invitaciones por correo activas por persona', unit: 'invitaciones', kind: 'integer' },
  'invitations.email.ip_limit_per_hour': { heading: 'Invitaciones por correo por IP', unit: 'envíos por hora', kind: 'integer' },
  'email.sending_paused': { heading: 'Pausa de invitaciones por correo', kind: 'boolean' },
  'email.verification_required': { heading: 'Exigir verificar el correo al registrarse', kind: 'boolean' },
  'email.verification.ttl_hours': { heading: 'Vigencia del enlace de verificación de correo', unit: 'horas', kind: 'integer' },
  'email.cost_micro_usd_per_email': { heading: 'Costo por correo enviado', unit: 'USD por correo', kind: 'usd' },
};

export type EmailFieldCheck = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string };

/** Valida el borrador antes de enviarlo; el servidor repite la regla (422 si no coincide). */
export function validateEmailField(key: EmailOpsKey, raw: string, constraints: ParameterConstraints): EmailFieldCheck {
  const kind = EMAIL_FIELD[key].kind;
  if (kind === 'mode') return (EMAIL_MODES as readonly string[]).includes(raw) ? { ok: true, value: raw } : { ok: false, message: 'Elige Enviar todo, Solo críticos o En pausa.' };
  if (kind === 'boolean') return raw === 'true' || raw === 'false' ? { ok: true, value: raw } : { ok: false, message: 'Elige Activado o Apagado.' };
  if (kind === 'usd') {
    // El servidor guarda micro-USD; aqui se escribe y se muestra USD (0 es valido: sin tarifa).
    const min = constraints.min ?? 0;
    const max = constraints.max ?? min;
    const micro = parseUsdToMicro(raw);
    const bad = `Escribe un monto en USD entre ${microToUsdField(min)} y ${microToUsdField(max)}, con hasta 6 decimales (por ejemplo 0,001).`;
    return typeof micro === 'number' && micro >= min && micro <= max ? { ok: true, value: String(micro) } : { ok: false, message: bad };
  }
  const min = constraints.min ?? 1;
  const max = constraints.max ?? min;
  return /^[1-9]\d*$/.test(raw) && Number(raw) >= min && Number(raw) <= max ? { ok: true, value: raw } : { ok: false, message: `Escribe un número entero entre ${min} y ${max}, sin espacios.` };
}

/** Valor legible de un valor vigente o por defecto. */
export function emailShownValue(key: EmailOpsKey, value: string): string {
  const kind = EMAIL_FIELD[key].kind;
  if (kind === 'mode') return EMAIL_MODE_LABEL[value]?.split(' (')[0] ?? value;
  if (kind === 'boolean') return EMAIL_BOOLEAN_LABEL[value] ?? value;
  if (kind === 'usd') return /^\d+$/.test(value) ? `${usdAmount(Number(value))} USD por correo` : value;
  const unit = EMAIL_FIELD[key].unit;
  return unit === undefined ? value : `${value} ${unit}`;
}

/** Valor del campo de edicion: en USD para la tarifa, tal cual para el resto. */
export const emailFormValue = (key: EmailOpsKey, value: string): string => (EMAIL_FIELD[key].kind === 'usd' && /^\d+$/.test(value) ? microToUsdField(Number(value)) : value);
