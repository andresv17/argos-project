/**
 * Clave del limitador del contacto del lector del QR (Feature 023, Bloque G, T3653; decision /architect T3653): `HMAC-SHA256(secreto de IP, "qrc23:" + IP normalizada + ":" + token_hash)` en hex.
 * Dominio propio (`qrc23:`): no es la HMAC de IP de los demas limitadores (no correlacionable) y esta ligada al token (no sirve para seguir a una IP entre fichas). La IP nunca se guarda en claro.
 * IP no resuelta: clave fija `unknown` (falla cerrada para este POST: comparten el cupo del token).
 *
 * @implements REQ-QRC23-003, EDGE-023-009
 */
import { createHmac } from 'node:crypto';
import { QR_CONTACT_UNKNOWN_IP } from '../../domain/emergency/finder-contact.ts';
import { normalizeClientIp } from '../../domain/sharing/client-ip.ts';

export function finderContactLimitKey(secret: string, ip: string | undefined, tokenHash: string): string {
  const normalized = ip === undefined ? QR_CONTACT_UNKNOWN_IP : normalizeClientIp(ip);
  return createHmac('sha256', secret).update(`qrc23:${normalized}:${tokenHash}`, 'utf8').digest('hex');
}
