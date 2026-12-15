/**
 * Ticket «cuenta en revisión» (024-02, D24-09 = B, alternativa sin tabla aceptada por Neo): cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/auth/registration-status` que lleva el id de la solicitud
 * FIRMADO con HMAC-SHA256 (clave de propósito propio derivada por HKDF-SHA256 de `ARGOS_AUDIT_HMAC_SECRET`, `info = argos|v1|registration-ticket`; sin secreto nuevo ni tabla). El estado se lee de `users`.
 * Valor: `v1.<userId>.<expiraEnSegundos>.<firma base64url>`. Vigencia 14 días. No es una sesión: solo autoriza `GET /api/auth/registration-status` (INV-024-004).
 *
 * @implements REQ-ACC24-001, REQ-ACC24-002, INV-024-004, INV-ARCH-005, EDGE-024-028, EDGE-024-038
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
  /** Clave LEGADA (HKDF de `ARGOS_AUDIT_HMAC_SECRET`): verifica los tickets emitidos antes de la maestra; tras 14 dias se retira. */
  private readonly key: Buffer;
  /** 024 (T4174): clave del proposito `registration-ticket` derivada de la maestra; si existe, firma los tickets nuevos y se prueba primero al verificar. */
  private readonly derived: Buffer | null;

  constructor(auditSecretHex: string, derivedKey: Buffer | null = null) {
    this.key = Buffer.from(hkdfSync('sha256', Buffer.from(auditSecretHex, 'hex'), SALT, INFO, 32));
    this.derived = derivedKey;
    Object.defineProperty(this, 'key', { enumerable: false });
    Object.defineProperty(this, 'derived', { enumerable: false });
  }

  private sign(body: string, key: Buffer = this.derived ?? this.key): string {
    return createHmac('sha256', key).update(body, 'utf8').digest('base64url');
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
    const given = Buffer.from(signature);
    const equal = (key: Buffer): boolean => {
      const expected = Buffer.from(this.sign(`${version}.${userId}.${expires}`, key));
      return given.length === expected.length && timingSafeEqual(given, expected);
    };
    // Primero la derivada de la maestra y luego la legada (14 dias de transicion); se calculan ambas siempre para no distinguir caminos por latencia.
    const withDerived = this.derived === null ? false : equal(this.derived);
    const withLegacy = equal(this.key);
    const matches = withDerived || withLegacy;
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
