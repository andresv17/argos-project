import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ANA, USERNAMES } from '../../fixtures/identity-fixtures.ts';
import { createApi, createIdentityApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3772/T3773 por HTTP sobre SQLite (023, Bloque F, R6, [GH:#76]; admin-parameters 1.16.0 APPROVED): modo de envio en caliente (`ALL`, `CRITICAL_ONLY`, `PAUSED`; `email.sending_paused = true` vale PAUSED), limites y
 * vigencia leidos del catalogo. REQ-INV23-029, EDGE-023-030, INV-023-012.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 40));
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};
const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'ana.ruiz', displayName: 'Ana', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'ana@ejemplo.com', adultDeclaration: true, termsAccepted: true, ...overrides });
const request = (a: Api, email: string, ip = '203.0.113.7') => a.call('POST', '/api/auth/password-reset/request', { body: { email }, contract: false, ip });

async function bootReset(): Promise<{ a: Api; sender: MemoryEmailSender }> {
  const sender = new MemoryEmailSender();
  const a = await createApi(undefined, { email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  api = a;
  await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
  a.db.prepare("UPDATE users SET account_status = 'ACTIVE', email_verified_at = '2026-11-20T00:00:00.000Z' WHERE username = 'ana.ruiz'").run();
  return { a, sender };
}

describe('T3772 modo de envio: restablecimiento [REQ-INV23-029, EDGE-023-030]', () => {
  it('EDGE-023-030: CRITICAL_ONLY deja salir el restablecimiento; PAUSED no deja salir nada y el 202 neutro no cambia; ALL vuelve a enviar (cambio en caliente)', async () => {
    const { a, sender } = await bootReset();
    setParam(a, 'email.sending_mode', 'CRITICAL_ONLY');
    const critical = await request(a, 'ana@ejemplo.com');
    await flush();
    expect(sender.sent).toHaveLength(1);
    setParam(a, 'email.sending_mode', 'PAUSED');
    const paused = await request(a, 'ana@ejemplo.com');
    await flush();
    expect(sender.sent).toHaveLength(1);
    expect([paused.status, paused.text, paused.headers['cache-control']]).toEqual([critical.status, critical.text, critical.headers['cache-control']]);
    expect([paused.status, paused.text]).toEqual([202, '']);
    setParam(a, 'email.sending_mode', 'ALL');
    await request(a, 'ana@ejemplo.com');
    await flush();
    expect(sender.sent).toHaveLength(2);
  });

  it('email.sending_paused = true equivale a PAUSED aunque el modo sea ALL o CRITICAL_ONLY', async () => {
    const { a, sender } = await bootReset();
    setParam(a, 'email.sending_paused', 'true');
    for (const mode of ['ALL', 'CRITICAL_ONLY']) {
      setParam(a, 'email.sending_mode', mode);
      expect((await request(a, 'ana@ejemplo.com')).status).toBe(202);
      await flush();
    }
    expect(sender.sent).toHaveLength(0);
  });

  it('un valor ilegible del modo se lee como ALL (fila invalida no rompe el arranque)', async () => {
    const { a, sender } = await bootReset();
    setParam(a, 'email.sending_mode', 'cualquier-cosa');
    await request(a, 'ana@ejemplo.com');
    await flush();
    expect(sender.sent).toHaveLength(1);
  });
});

describe('T3772 limites y vigencia del restablecimiento leidos del catalogo [REQ-INV23-029]', () => {
  it('auth.password_reset.ttl_minutes fija la vigencia del enlace', async () => {
    const { a, sender } = await bootReset();
    setParam(a, 'auth.password_reset.ttl_minutes', '10');
    await request(a, 'ana@ejemplo.com');
    await flush();
    const row = a.db.prepare('SELECT created_at, expires_at FROM password_reset_tokens').get() as { created_at: string; expires_at: string };
    expect(Date.parse(row.expires_at) - Date.parse(row.created_at)).toBe(10 * 60_000);
    expect(sender.sent[0]!.text).toContain('10 minutos');
  });

  it('auth.password_reset.ip_limit_per_hour corta por IP con 429 ERR-RATE-LIMITED', async () => {
    const { a } = await bootReset();
    setParam(a, 'auth.password_reset.ip_limit_per_hour', '2');
    expect((await request(a, 'a1@ejemplo.com', '198.51.100.1')).status).toBe(202);
    expect((await request(a, 'a2@ejemplo.com', '198.51.100.1')).status).toBe(202);
    expect(problemOf(await request(a, 'a3@ejemplo.com', '198.51.100.1'))).toMatchObject({ status: 429, code: 'ERR-RATE-LIMITED' });
  });

  it('auth.password_reset.email_limit_per_hour corta por correo con 429', async () => {
    const { a } = await bootReset();
    setParam(a, 'auth.password_reset.email_limit_per_hour', '1');
    expect((await request(a, 'ana@ejemplo.com', '198.51.100.2')).status).toBe(202);
    expect(problemOf(await request(a, 'ana@ejemplo.com', '198.51.100.3'))).toMatchObject({ status: 429, code: 'ERR-RATE-LIMITED' });
  });
});

describe('T3772 modo de envio: verificacion de correo [REQ-INV23-029]', () => {
  it('CRITICAL_ONLY deja salir la verificacion; PAUSED no', async () => {
    const sender = new MemoryEmailSender();
    const a = await createApi(undefined, { email: { sender, publicBaseUrl: 'https://tipi.pet' } });
    api = a;
    setParam(a, 'email.verification_required', 'true');
    setParam(a, 'email.sending_mode', 'CRITICAL_ONLY');
    expect((await a.call('POST', '/api/auth/register', { body: registration({ username: 'uno.uno', email: 'uno@ejemplo.com' }), contract: false })).status).toBe(201);
    await flush();
    expect(sender.sent.map((m) => m.to)).toEqual(['uno@ejemplo.com']);
    setParam(a, 'email.sending_mode', 'PAUSED');
    expect((await a.call('POST', '/api/auth/register', { body: registration({ username: 'dos.dos', email: 'dos@ejemplo.com' }), contract: false })).status).toBe(201);
    await flush();
    expect(sender.sent).toHaveLength(1);
  });
});

describe('T3772 modo de envio: invitaciones [REQ-INV23-029, EDGE-023-030]', () => {
  const send = (a: Api, cookie: string, email: string) => a.call('POST', '/api/invitations/email', { cookie, body: { email }, contract: false });
  it('CRITICAL_ONLY y PAUSED responden 503 ERR-INV23-SENDING-PAUSED sin guardar ni enviar; ALL envia', async () => {
    const sender = new MemoryEmailSender();
    api = await createIdentityApi({ email: { sender, publicBaseUrl: 'https://tipi.pet' } });
    const a = api;
    const cookie = await a.login(USERNAMES[ANA]!);
    for (const mode of ['CRITICAL_ONLY', 'PAUSED']) {
      setParam(a, 'email.sending_mode', mode);
      expect(problemOf(await send(a, cookie, 'lucia@ejemplo.com'))).toEqual({ status: 503, code: 'ERR-INV23-SENDING-PAUSED' });
    }
    expect(a.db.prepare('SELECT count(*) FROM email_invitations').pluck().get()).toBe(0);
    setParam(a, 'email.sending_mode', 'ALL');
    expect((await send(a, cookie, 'lucia@ejemplo.com')).status).toBe(202);
    await flush();
    expect(sender.sent).toHaveLength(1);
    setParam(a, 'email.sending_paused', 'true');
    expect(problemOf(await send(a, cookie, 'otra@ejemplo.com'))).toEqual({ status: 503, code: 'ERR-INV23-SENDING-PAUSED' });
  });
});
