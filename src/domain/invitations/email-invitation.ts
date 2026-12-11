/**
 * Dominio de la invitación por correo (feature 023, Bloque F, T3626; REQ-INV23-003, REQ-INV23-010, INV-023-003). PURO: del token solo se guarda su hash SHA-256 y del correo solo un HMAC con clave
 * derivada y separada por dominio; ni el correo ni el token en claro llegan a la base. El token lo genera el puerto `SecureTokenPort` (32 bytes aleatorios en base64url).
 *
 * @implements REQ-INV23-003, REQ-INV23-010, INV-023-003, INV-023-004
 */
import { createHash, createHmac } from 'node:crypto';
import { addMillis } from '../auth/utc-timestamp.ts';

export const EMAIL_INVITATION_STATUSES = ['PENDING', 'CONSUMED', 'REVOKED', 'EXPIRED'] as const;
export type EmailInvitationStatus = (typeof EMAIL_INVITATION_STATUSES)[number];
export const EMAIL_INVITATION_CONTEXT_KINDS = ['HOUSEHOLD', 'CO_OWNER', 'CAREGIVER'] as const;
export type EmailInvitationContextKind = (typeof EMAIL_INVITATION_CONTEXT_KINDS)[number];

/** Correo ≤ 254 (REQ-INV23-002). */
export const EMAIL_MAX_LENGTH = 254;
const EMAIL_SHAPE = /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[^\s@<>"',;:()[\]\\]+$/;

/** Defectos del catálogo `/admin` (T3630): vigencia 7 días, 10 invitaciones activas por persona, 20 envíos por hora y por IP. */
export const EMAIL_INVITATION_TTL_DAYS_DEFAULT = 7;
export const EMAIL_INVITATION_MAX_ACTIVE_DEFAULT = 10;
export const EMAIL_INVITATION_IP_PER_HOUR_DEFAULT = 20;

/** Correo normalizado (NFC, recortado, minúsculas) o `null` si no tiene forma de correo o supera 254. */
export function normalizeInviteEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.normalize('NFC').trim().toLowerCase();
  return email.length >= 3 && email.length <= EMAIL_MAX_LENGTH && EMAIL_SHAPE.test(email) ? email : null;
}

/** Hash del token (SHA-256 hexadecimal): lo único del token que se guarda. */
export const hashInviteToken = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');

/** HMAC del correo normalizado con clave derivada (`HMAC(secreto, 'email-invitation-v1')`): sirve para deduplicar y validar la coincidencia sin guardar el correo. */
export function hashInviteEmail(email: string, secret: string): string {
  const key = createHmac('sha256', secret).update('email-invitation-v1', 'utf8').digest();
  return createHmac('sha256', key).update(email, 'utf8').digest('hex');
}

/** Forma plausible de un token de invitación (base64url, 20..128): descarta basura antes de tocar la base. */
export const isInviteTokenShape = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{20,128}$/.test(value);

/** Código corto mostrado en la lista de pendientes en lugar del correo (REQ-INV23-010). */
export const invitationCode = (id: string): string => id.replace(/-/g, '').slice(0, 8);

/** `PENDING` vencida se muestra como `EXPIRED` sin escribir. */
export const effectiveInvitationStatus = (status: EmailInvitationStatus, expiresAt: string, now: string): EmailInvitationStatus => (status === 'PENDING' && expiresAt <= now ? 'EXPIRED' : status);

export const addDaysIso = (iso: string, days: number): string => addMillis(iso, days * 86_400_000);
