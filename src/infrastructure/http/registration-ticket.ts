/**
 * Ticket «cuenta en revisión» (024-02, D24-09 = B, alternativa sin tabla aceptada por Neo): cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/auth/registration-status` que lleva el id de la solicitud
 * FIRMADO con HMAC-SHA256 (clave de propósito propio derivada por HKDF-SHA256 de `ARGOS_AUDIT_HMAC_SECRET`, `info = argos|v1|registration-ticket`; sin secreto nuevo ni tabla). El estado se lee de `users`.
 * Valor: `v1.<userId>.<expiraEnSegundos>.<firma base64url>`. Vigencia 14 días. No es una sesión: solo autoriza `GET /api/auth/registration-status` (INV-024-004).
 *
 * @implements REQ-ACC24-001, REQ-ACC24-002, INV-024-004, INV-ARCH-005
 */

import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import type { FastifyReply } from 'fastify';

export const REGISTRATION_TICKET_COOKIE = 'argos_reg_ticket';
export const REGISTRATION_TICKET_PATH = '/api/auth/registration-status';
export const REGISTRATION_TICKET_TTL_SECONDS = 14 * 24 * 60 * 60;
const VERSION = 'v1';
const SALT = Buffer.from('argos-registration-ticket', 'utf8');
const INFO = Buffer.from('argos|v1|registration-ticket', 'utf8');
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export class RegistrationTicketCodec {
  private readonly key: Buffer;

  constructor(auditSecretHex: string) {
    this.key = Buffer.from(hkdfSync('sha256', Buffer.from(auditSecretHex, 'hex'), SALT, INFO, 32));
    Object.defineProperty(this, 'key', { enumerable: false });
  }

  private sign(body: string): string {
    return createHmac('sha256', this.key).update(body, 'utf8').digest('base64url');
  }

  /** Valor de la cookie para la solicitud `userId` emitida en `nowMs`. */
  issue(userId: string, nowMs: number): string {
    const body = `${VERSION}.${userId}.${Math.floor(nowMs / 1000) + REGISTRATION_TICKET_TTL_SECONDS}`;
    return `${body}.${this.sign(body)}`;
  }

  /** Id de la solicitud y su instante de emisión si la firma es válida y no venció; `null` en cualquier otro caso (sin distinguir la causa). */
  verify(value: string | undefined, nowMs: number): { readonly userId: string; readonly issuedAtMs: number } | null {
    const parts = (value ?? '').split('.');
    // Se calcula siempre la firma (también con valor ausente) para no distinguir caminos por latencia.
    const [version = '', userId = '', expires = '', signature = ''] = parts;
    const expected = Buffer.from(this.sign(`${version}.${userId}.${expires}`));
    const given = Buffer.from(signature);
    const matches = given.length === expected.length && timingSafeEqual(given, expected);
    const exp = Number(expires);
    if (parts.length !== 4 || !matches || version !== VERSION || !ID_PATTERN.test(userId) || !Number.isInteger(exp) || exp * 1000 <= nowMs) return null;
    return { userId, issuedAtMs: (exp - REGISTRATION_TICKET_TTL_SECONDS) * 1000 };
  }
}

export function setRegistrationTicketCookie(reply: FastifyReply, value: string, secure: boolean): void {
  reply.setCookie(REGISTRATION_TICKET_COOKIE, value, { httpOnly: true, sameSite: 'strict', path: REGISTRATION_TICKET_PATH, maxAge: REGISTRATION_TICKET_TTL_SECONDS, secure });
}

/** `Set-Cookie` de borrado (Max-Age=0): en el 404 de estado y en la respuesta del inicio de sesión que consume el ticket. */
export function clearRegistrationTicketCookie(reply: FastifyReply, secure: boolean): void {
  reply.clearCookie(REGISTRATION_TICKET_COOKIE, { httpOnly: true, sameSite: 'strict', path: REGISTRATION_TICKET_PATH, secure });
}
