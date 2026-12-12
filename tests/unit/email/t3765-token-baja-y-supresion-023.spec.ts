import { describe, expect, it, vi } from 'vitest';
import { buildListFooter, listUnsubscribeHeaders } from '../../../src/domain/email/list-email-footer.ts';
import { hashSuppressedAddress, signUnsubscribeToken, verifyUnsubscribeToken } from '../../../src/domain/email/unsubscribe-token.ts';
import { hashInviteEmail } from '../../../src/domain/invitations/email-invitation.ts';
import { EmailSendError } from '../../../src/application/ports/email-sender.port.ts';
import { ResendEmailSender } from '../../../src/infrastructure/adapters/resend-email-sender.adapter.ts';
import { loadEmailListsConfig } from '../../../src/infrastructure/config/email-lists-config.ts';

/**
 * T3765 (023, Bloque F, R4, [GH:#76]; email-subscriptions 0.1.0 y email-provider-webhooks 0.1.0 APPROVED): HMAC del token de baja con clave PROPIA y version, hash de supresion separado, cabeceras RFC 8058 y adaptador de Resend.
 * REQ-INV23-022, REQ-INV23-023, REQ-INV23-024, INV-023-013.
 */
const KEY = { secret: 'unsubscribe-key-A-0123456789abcdef0123', version: 1 };
const USER = '3f1c1a9e-7a2b-4c8d-9e0f-1234567890ab';

describe('token de baja [REQ-INV23-023]', () => {
  it('firma y verifica ida y vuelta para cada tema; el token no contiene el correo', () => {
    for (const topic of ['NOVEDADES', 'QR_CONTACT_LEFT', 'QR_SCANNED', 'ACTION_REQUIRED', 'HEALTH_REMINDERS', 'CAREGIVER'] as const) {
      const token = signUnsubscribeToken(KEY, USER, topic);
      expect(verifyUnsubscribeToken(KEY, token)).toEqual({ userId: USER, topic });
      expect(token).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Z_]+\.[0-9a-f]{64}$/);
    }
  });

  it('cualquier alteracion es nula: firma, tema, usuario, version, forma y longitud', () => {
    const token = signUnsubscribeToken(KEY, USER, 'NOVEDADES');
    const [v, u, t, s] = token.split('.') as [string, string, string, string];
    const other = signUnsubscribeToken(KEY, 'otro-usuario', 'NOVEDADES').split('.')[1]!;
    for (const bad of [`${v}.${u}.${t}.${'0'.repeat(64)}`, `${v}.${u}.QR_SCANNED.${s}`, `${v}.${other}.${t}.${s}`, `v2.${u}.${t}.${s}`, `${v}.${u}.${t}`, `${token}.x`, '', 'x'.repeat(600), `${v}.${u}.FOO.${s}`, `${v}.%%%.${t}.${s}`]) {
      expect(verifyUnsubscribeToken(KEY, bad)).toBeNull();
    }
    expect(verifyUnsubscribeToken(KEY, 42)).toBeNull();
    expect(verifyUnsubscribeToken(KEY, undefined)).toBeNull();
  });

  it('la clave es PROPIA: otra clave, otra version o la clave de invitaciones no validan; rotar invalida los enlaces viejos', () => {
    const token = signUnsubscribeToken(KEY, USER, 'NOVEDADES');
    expect(verifyUnsubscribeToken({ secret: 'otra-clave-B-0123456789abcdef0123456', version: 1 }, token)).toBeNull();
    expect(verifyUnsubscribeToken({ ...KEY, version: 2 }, token)).toBeNull();
    const inviteKey = { secret: 'invite-key-C-0123456789abcdef012345678', version: 1 };
    expect(verifyUnsubscribeToken(inviteKey, token)).toBeNull();
    expect(signUnsubscribeToken(inviteKey, USER, 'NOVEDADES')).not.toBe(token);
  });
});

describe('hash de supresion [REQ-INV23-024, INV-023-013]', () => {
  const SUPPRESSION = { secret: 'suppression-key-D-0123456789abcdef01', version: 1 };
  it('INV-023-013, REQ-INV23-024: normaliza la direccion, es de 64 hex y no coincide con el HMAC de invitaciones ni con la firma del token', () => {
    const hash = hashSuppressedAddress(SUPPRESSION, '  Ana@Ejemplo.COM ');
    expect(hash).toBe(hashSuppressedAddress(SUPPRESSION, 'ana@ejemplo.com'));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain('ana');
    expect(hash).not.toBe(hashInviteEmail('ana@ejemplo.com', SUPPRESSION.secret, 1));
    expect(hashSuppressedAddress({ ...SUPPRESSION, version: 2 }, 'ana@ejemplo.com')).not.toBe(hash);
    expect(hashSuppressedAddress({ secret: 'otra-E-0123456789abcdef0123456789abc', version: 1 }, 'ana@ejemplo.com')).not.toBe(hash);
  });
});

describe('configuracion de claves [INV-ARCH-006]', () => {
  const A = 'a'.repeat(40);
  const base = { emailConnected: false, auditSecret: 'audit-secret-0123456789abcdef0123456789', inviteSecret: 'invite-secret-0123456789abcdef012345678' };
  it('sin correo ni produccion rigen claves fijas de desarrollo; con Resend o produccion son obligatorias', () => {
    expect(loadEmailListsConfig(base, {}).unsubscribeKey.secret).toContain('development-only');
    expect(() => loadEmailListsConfig({ ...base, emailConnected: true }, {})).toThrow(/ARGOS_UNSUBSCRIBE_HMAC_SECRET/);
    expect(() => loadEmailListsConfig(base, { NODE_ENV: 'production' })).toThrow(/ARGOS_UNSUBSCRIBE_HMAC_SECRET/);
    expect(() => loadEmailListsConfig(base, { NODE_ENV: 'production', ARGOS_UNSUBSCRIBE_HMAC_SECRET: A })).toThrow(/ARGOS_SUPPRESSION_HMAC_SECRET/);
  });
  it('rechaza claves cortas, repetidas entre si o iguales a la de invitaciones o auditoria; version 1..9999; el mensaje no incluye el valor', () => {
    const B = 'b'.repeat(40);
    expect(() => loadEmailListsConfig(base, { ARGOS_UNSUBSCRIBE_HMAC_SECRET: 'corta' })).toThrow(/inválida/);
    expect(() => loadEmailListsConfig(base, { ARGOS_UNSUBSCRIBE_HMAC_SECRET: A, ARGOS_SUPPRESSION_HMAC_SECRET: A })).toThrow(/HMAC_SECRET inválida/);
    expect(() => loadEmailListsConfig(base, { ARGOS_UNSUBSCRIBE_HMAC_SECRET: base.inviteSecret })).toThrow(/ARGOS_UNSUBSCRIBE_HMAC_SECRET/);
    expect(() => loadEmailListsConfig(base, { ARGOS_UNSUBSCRIBE_HMAC_SECRET: A, ARGOS_UNSUBSCRIBE_HMAC_VERSION: '0' })).toThrow(/VERSION/);
    try {
      loadEmailListsConfig(base, { ARGOS_UNSUBSCRIBE_HMAC_SECRET: base.auditSecret });
    } catch (error) {
      expect((error as Error).message).not.toContain(base.auditSecret);
    }
    const ok = loadEmailListsConfig(base, { ARGOS_UNSUBSCRIBE_HMAC_SECRET: A, ARGOS_UNSUBSCRIBE_HMAC_VERSION: '3', ARGOS_SUPPRESSION_HMAC_SECRET: B, EMAIL_WEBHOOK_SECRET: 'whsec_dGVzdA==' });
    expect([ok.unsubscribeKey.version, ok.suppressionKey.version, ok.webhookSecret]).toEqual([3, 1, 'whsec_dGVzdA==']);
  });
});

describe('configuracion y verificacion de _PREV [H-R4-A, H-R4-B]', () => {
  const A = 'a'.repeat(40);
  const B = 'b'.repeat(40);
  const P = 'p'.repeat(40);
  const Q = 'q'.repeat(40);
  const base = { emailConnected: false, auditSecret: 'audit-secret-0123456789abcdef0123456789', inviteSecret: 'invite-secret-0123456789abcdef012345678' };
  const cur = { ARGOS_UNSUBSCRIBE_HMAC_SECRET: A, ARGOS_UNSUBSCRIBE_HMAC_VERSION: '2', ARGOS_SUPPRESSION_HMAC_SECRET: B, ARGOS_SUPPRESSION_HMAC_VERSION: '2' };
  it('sin _PREV ambas son null; con _PREV y su version se cargan; version ausente, igual a la vigente o clave repetida fallan sin revelar el valor', () => {
    expect(loadEmailListsConfig(base, cur)).toMatchObject({ previousUnsubscribeKey: null, previousSuppressionKey: null });
    const ok = loadEmailListsConfig(base, { ...cur, ARGOS_UNSUBSCRIBE_HMAC_SECRET_PREV: P, ARGOS_UNSUBSCRIBE_HMAC_SECRET_PREV_VERSION: '1', ARGOS_SUPPRESSION_HMAC_SECRET_PREV: Q, ARGOS_SUPPRESSION_HMAC_SECRET_PREV_VERSION: '1' });
    expect([ok.previousUnsubscribeKey, ok.previousSuppressionKey]).toEqual([{ secret: P, version: 1 }, { secret: Q, version: 1 }]);
    expect(() => loadEmailListsConfig(base, { ...cur, ARGOS_UNSUBSCRIBE_HMAC_SECRET_PREV: P })).toThrow(/PREV_VERSION/);
    expect(() => loadEmailListsConfig(base, { ...cur, ARGOS_UNSUBSCRIBE_HMAC_SECRET_PREV: P, ARGOS_UNSUBSCRIBE_HMAC_SECRET_PREV_VERSION: '2' })).toThrow(/vigente/);
    expect(() => loadEmailListsConfig(base, { ...cur, ARGOS_SUPPRESSION_HMAC_SECRET_PREV: A, ARGOS_SUPPRESSION_HMAC_SECRET_PREV_VERSION: '1' })).toThrow(/inválida/);
    try {
      loadEmailListsConfig(base, { ...cur, ARGOS_SUPPRESSION_HMAC_SECRET_PREV: 'corta', ARGOS_SUPPRESSION_HMAC_SECRET_PREV_VERSION: '1' });
    } catch (error) {
      expect((error as Error).message).not.toContain('corta');
    }
  });
  it('verifyUnsubscribeToken acepta la vigente y la anterior, y rechaza otra version, otra clave o sin previous', () => {
    const oldKey = { secret: P, version: 1 };
    const newKey = { secret: A, version: 2 };
    const oldToken = signUnsubscribeToken(oldKey, USER, 'NOVEDADES');
    expect(verifyUnsubscribeToken(newKey, oldToken, oldKey)).toEqual({ userId: USER, topic: 'NOVEDADES' });
    expect(verifyUnsubscribeToken(newKey, signUnsubscribeToken(newKey, USER, 'NOVEDADES'), oldKey)).toEqual({ userId: USER, topic: 'NOVEDADES' });
    expect(verifyUnsubscribeToken(newKey, oldToken)).toBeNull();
    expect(verifyUnsubscribeToken(newKey, oldToken, { secret: Q, version: 1 })).toBeNull();
    expect(verifyUnsubscribeToken(newKey, oldToken.replace(/^v1/, 'v3'), oldKey)).toBeNull();
  });
});

describe('cabeceras RFC 8058 y pie de lista [REQ-INV23-022]', () => {
  it('solo URL https, con List-Unsubscribe-Post de un clic y sin mailto', () => {
    expect(listUnsubscribeHeaders('https://tipi.pet/api/email/unsubscribe?token=abc')).toEqual({ 'List-Unsubscribe': '<https://tipi.pet/api/email/unsubscribe?token=abc>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
    expect(listUnsubscribeHeaders('http://127.0.0.1:3100/api/email/unsubscribe?token=abc')).toBeNull();
    expect(listUnsubscribeHeaders('mailto:baja@tipi.pet')).toBeNull();
    expect(listUnsubscribeHeaders(null)).toBeNull();
    expect(listUnsubscribeHeaders('https://tipi.pet/x>\r\nBcc: a@b.c')).toBeNull();
  });
  it('el pie de lista dice por que llega, enlaza «Darte de baja» y escapa el enlace', () => {
    const footer = buildListFooter('https://tipi.pet/baja-correo#token=a"b');
    expect(footer.text).toContain('Recibes este correo porque pediste las novedades de Tipi.');
    expect(footer.text).toContain('Darte de baja: https://tipi.pet/baja-correo#token=a"b');
    expect(footer.html).toContain('<a href="https://tipi.pet/baja-correo#token=a&quot;b">Darte de baja</a>');
  });
});

describe('adaptador de Resend [REQ-INV23-022, D-R4-04]', () => {
  const make = (fetchMock: typeof fetch) => new ResendEmailSender({ apiKey: 'key-0123456789', from: 'Tipi <no-reply@tipi.pet>', fetch: fetchMock });
  const headers = { 'List-Unsubscribe': '<https://tipi.pet/api/email/unsubscribe?token=t>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  it('envia el campo headers solo si vienen y no envia category', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    await make(fetchMock as unknown as typeof fetch).send({ to: 'a@b.co', subject: 's', text: 't', html: 'h', category: 'NOTIFICATION', headers });
    await make(fetchMock as unknown as typeof fetch).send({ to: 'a@b.co', subject: 's', text: 't', html: 'h' });
    const bodies = fetchMock.mock.calls.map((c) => JSON.parse((c as unknown as [string, { body: string }])[1].body) as Record<string, unknown>);
    expect(bodies[0]!['headers']).toEqual(headers);
    expect(bodies[0]!['category']).toBeUndefined();
    expect(bodies[1]!['headers']).toBeUndefined();
  });
  it('un correo de notificacion o de lista sin List-Unsubscribe no sale (ni toca la red)', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    const sender = make(fetchMock as unknown as typeof fetch);
    for (const category of ['NOTIFICATION', 'LIST'] as const) {
      await expect(sender.send({ to: 'a@b.co', subject: 's', text: 't', html: 'h', category })).rejects.toMatchObject({ reason: 'MISSING_UNSUBSCRIBE' });
      await expect(sender.send({ to: 'a@b.co', subject: 's', text: 't', html: 'h', category, headers: { 'List-Unsubscribe': headers['List-Unsubscribe'] } })).rejects.toBeInstanceOf(EmailSendError);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
