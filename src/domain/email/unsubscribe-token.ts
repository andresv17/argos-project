/**
 * Token de baja en un clic y hash de direcciones suprimidas (feature 023, Bloque F, R4, T3761; contratos `email-subscriptions` 0.1.0 y `email-provider-webhooks` 0.1.0; REQ-INV23-023, REQ-INV23-024, INV-023-013). PURO:
 * HMAC-SHA-256 sobre `phoneHmac` (el dominio no importa `node:crypto`), cada uso con su CLAVE PROPIA y su prefijo de dominio.
 * - Token de baja: `v<version>.<base64url(userId)>.<TEMA>.<hmac hex>`; el HMAC cubre `unsub:v1:<userId>:<TEMA>:<version>`. Sin tabla ni vencimiento (un correo viejo debe poder dar de baja); la version viaja en claro y solo la vigente valida.
 * - Hash de supresion: HMAC de la direccion normalizada (recorte, NFC, minusculas); la direccion jamas se guarda.
 *
 * @implements REQ-INV23-023, REQ-INV23-024, INV-023-013
 */
import { phoneHmac } from '../emergency/phone-hmac.ts';
import { EMAIL_TOPICS, isEmailTopic, type EmailNotificationTopic } from '../notifications/email-topics.ts';

export const UNSUBSCRIBE_TOPICS = ['NOVEDADES', ...EMAIL_TOPICS] as const;
export type UnsubscribeTopic = (typeof UNSUBSCRIBE_TOPICS)[number];
export const isUnsubscribeTopic = (value: unknown): value is UnsubscribeTopic => value === 'NOVEDADES' || isEmailTopic(value);
export const isNotificationTopic = (topic: UnsubscribeTopic): topic is EmailNotificationTopic => topic !== 'NOVEDADES';

export const UNSUBSCRIBE_TOKEN_MAX_LENGTH = 512;
/** Retencion (D-R4-05, decision de Neo): filas de baja de `email_subscriptions` 24 meses desde `updated_at`; `email_suppressions` 24 meses desde el ultimo evento de la direccion. */
export const EMAIL_LISTS_RETENTION_DAYS = 730;
/** Solo desarrollo y pruebas: nunca rigen con `EMAIL_DRIVER=resend` ni con `NODE_ENV=production` (la configuracion exige las claves reales). */
export const DEVELOPMENT_UNSUBSCRIBE_HMAC_SECRET = 'development-only-unsubscribe-hmac-secret-0001';
export const DEVELOPMENT_SUPPRESSION_HMAC_SECRET = 'development-only-suppression-hmac-secret-0001';

export interface HmacKey {
  readonly secret: string;
  readonly version: number;
}

const b64urlEncode = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlDecode = (value: string): string | null => {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(value)) return null;
  try {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
};

/** Comparacion en tiempo constante de dos cadenas hexadecimales. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const signatureOf = (key: HmacKey, userId: string, topic: UnsubscribeTopic): string => phoneHmac(phoneHmac(key.secret, `unsubscribe-token-v${key.version}`), `unsub:v1:${userId}:${topic}:${key.version}`);

export function signUnsubscribeToken(key: HmacKey, userId: string, topic: UnsubscribeTopic): string {
  return `v${key.version}.${b64urlEncode(userId)}.${topic}.${signatureOf(key, userId, topic)}`;
}

/** `{ userId, topic }` si el token es de la version vigente (o de la anterior `previous`, rotacion H-R4-B) y su firma coincide; `null` ante CUALQUIER fallo (sin distinguir la causa). */
export function verifyUnsubscribeToken(key: HmacKey, token: unknown, previous?: HmacKey | null): { readonly userId: string; readonly topic: UnsubscribeTopic } | null {
  if (typeof token !== 'string' || token.length === 0 || token.length > UNSUBSCRIBE_TOKEN_MAX_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [version, rawUser, topic, signature] = parts as [string, string, string, string];
  const signer = version === `v${key.version}` ? key : previous !== undefined && previous !== null && version === `v${previous.version}` ? previous : null;
  if (signer === null || !isUnsubscribeTopic(topic) || !/^[0-9a-f]{64}$/.test(signature)) return null;
  const userId = b64urlDecode(rawUser);
  if (userId === null || userId.length === 0) return null;
  return constantTimeEqual(signatureOf(signer, userId, topic), signature) ? { userId, topic } : null;
}

/** Direccion normalizada para el hash de supresion (no valida la forma: una direccion rara tambien se suprime). */
export const normalizeSuppressedAddress = (address: string): string => address.normalize('NFC').trim().toLowerCase();

export function hashSuppressedAddress(key: HmacKey, address: string): string {
  return phoneHmac(phoneHmac(key.secret, `email-suppression-v${key.version}`), normalizeSuppressedAddress(address));
}

/** Motivos de supresion (`email_suppressions.reason`). */
export const SUPPRESSION_REASONS = ['HARD_BOUNCE', 'COMPLAINT', 'MANUAL'] as const;
export type SuppressionReason = (typeof SUPPRESSION_REASONS)[number];
