import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3835 por HTTP sobre SQLite (023, Bloque F; account-email-verification 0.1.0 APPROVED por Neo, T3834): `POST /account/email/verification`. El titular con sesion pide el enlace de verificacion de SU correo local
 * con `email.verification_required` APAGADA (defecto): emite igual (token de un solo uso, solo hash), responde siempre 202 vacio uniforme y se limita por IP (10/h) y por cuenta (60 s).
 * REQ-AUT23-010, REQ-AUT23-015, EDGE-023-031, INV-023-004.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const tokenOf = (text: string): string => /verificar-correo#token=([A-Za-z0-9_-]+)/.exec(text)![1]!;
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};
const registration = (username: string, email: string) => ({ username, displayName: username, password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email, adultDeclaration: true, termsAccepted: true });
const URL = '/api/account/email/verification';
const tokens = (a: Api, username: string): number => a.db.prepare('SELECT count(*) FROM email_verification_tokens WHERE user_id = (SELECT id FROM users WHERE username = ?)').pluck().get(username) as number;

/** Cuenta ACTIVE con correo local sin verificar (la bandera `email.verification_required` NO se enciende) y su cookie. */
async function boot(): Promise<{ a: Api; sender: MemoryEmailSender; cookie: string }> {
  const sender = new MemoryEmailSender();
  const a = await createApi(undefined, { email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  api = a;
  expect((await a.call('POST', '/api/auth/register', { body: registration('titular.uno', 'titular@ejemplo.com'), contract: false })).status).toBe(201);
  a.db.prepare("UPDATE users SET account_status = 'ACTIVE' WHERE username = 'titular.uno'").run();
  const cookie = (await a.call('POST', '/api/auth/login', { body: { username: 'titular.uno', password: 'Clave2026x!' }, contract: false })).cookie!;
  expect(cookie).toContain('argos_session');
  await flush();
  expect(sender.sent).toHaveLength(0); // bandera apagada: el registro no emitio nada
  return { a, sender, cookie };
}
const request = (a: Api, cookie: string | undefined, extra: { body?: unknown; csrf?: boolean; ip?: string } = {}) => a.call('POST', URL, { ...(cookie === undefined ? {} : { cookie }), ...extra, contract: false });

describe('T3835 emision bajo demanda con la bandera apagada [REQ-AUT23-015, EDGE-023-031]', () => {
  it('REQ-AUT23-015, EDGE-023-031, SC-023-015: con email.verification_required apagada EMITE igual: 202 vacio sin cache, un correo con el enlace, solo hash en la base, y el enlace verifica el correo', async () => {
    const { a, sender, cookie } = await boot();
    expect(a.db.prepare("SELECT value FROM platform_parameters WHERE key = 'email.verification_required'").get()).toBeUndefined();
    const res = await request(a, cookie);
    expect([res.status, res.text, res.headers['cache-control']]).toEqual([202, '', 'no-store']);
    await flush();
    expect(sender.sent.map((m) => m.to)).toEqual(['titular@ejemplo.com']);
    const token = tokenOf(sender.sent[0]!.text);
    const row = a.db.prepare('SELECT token_hash, created_at, expires_at, consumed_at FROM email_verification_tokens').get() as { token_hash: string; created_at: string; expires_at: string; consumed_at: string | null };
    expect(row.consumed_at).toBeNull();
    expect(Date.parse(row.expires_at) - Date.parse(row.created_at)).toBe(24 * 3_600_000);
    const dump = JSON.stringify(a.db.prepare('SELECT * FROM email_verification_tokens').all());
    expect(dump).not.toContain(token);
    expect(dump).not.toContain('titular@');
    const resetRequest = (): Promise<{ status: number }> => a.call('POST', '/api/auth/password-reset/request', { body: { email: 'titular@ejemplo.com' }, contract: false, ip: '203.0.113.50' });
    expect((await resetRequest()).status).toBe(202); // SC-023-015: sin correo verificado, mismo 202 y sin envio
    await flush();
    expect(sender.sent).toHaveLength(1);
    const verified = await a.call('POST', '/api/auth/email/verify', { body: { token }, contract: false });
    expect(verified.status).toBe(200);
    expect((await resetRequest()).status).toBe(202); // SC-023-015: verificado, ahora si llega el enlace de restablecimiento
    await flush();
    expect(sender.sent).toHaveLength(2);
    expect(a.db.prepare("SELECT email_verified_at IS NOT NULL FROM users WHERE username = 'titular.uno'").pluck().get()).toBe(1);
    expect((await a.call('POST', '/api/auth/email/verify', { body: { token }, contract: false })).status).toBe(404); // un solo uso
  });

  it('respuesta uniforme: sin correo local, ya verificado o envio pausado dan el MISMO 202 que una emision real, sin filas ni correo', async () => {
    const { a, sender, cookie } = await boot();
    const issued = await request(a, cookie);
    await flush();
    expect(sender.sent).toHaveLength(1);
    const shape = (r: { status: number; text: string; headers: Record<string, unknown> }) => [r.status, r.text, r.headers['cache-control'], r.headers['content-type'], r.headers['retry-after']];
    const reference = shape(issued);

    a.db.prepare('DELETE FROM email_verification_tokens').run();
    a.db.prepare("UPDATE users SET email = NULL WHERE username = 'titular.uno'").run(); // sin correo local
    const noEmail = await request(a, cookie);
    a.db.prepare("UPDATE users SET email = 'titular@ejemplo.com', email_verified_at = '2026-11-01T00:00:00.000Z' WHERE username = 'titular.uno'").run(); // ya verificado
    const verified = await request(a, cookie);
    a.db.prepare('UPDATE users SET email_verified_at = NULL WHERE username = \'titular.uno\'').run();
    setParam(a, 'email.sending_paused', 'true'); // envio pausado
    const paused = await request(a, cookie);
    await flush();
    expect([shape(noEmail), shape(verified), shape(paused)]).toEqual([reference, reference, reference]);
    expect(tokens(a, 'titular.uno')).toBe(0);
    expect(sender.sent).toHaveLength(1); // ningun correo mas
  });

  it('sin envio conectado (deps.email ausente) tambien 202 y no se escribe nada', async () => {
    const a = await createApi();
    api = a;
    await a.call('POST', '/api/auth/register', { body: registration('titular.uno', 'titular@ejemplo.com'), contract: false });
    a.db.prepare("UPDATE users SET account_status = 'ACTIVE' WHERE username = 'titular.uno'").run();
    const cookie = (await a.call('POST', '/api/auth/login', { body: { username: 'titular.uno', password: 'Clave2026x!' }, contract: false })).cookie!;
    const res = await request(a, cookie);
    expect([res.status, res.text]).toEqual([202, '']);
    expect(tokens(a, 'titular.uno')).toBe(0);
  });

  it('SOLO actua sobre la cuenta de la sesion: otra cuenta no recibe token ni correo', async () => {
    const { a, sender, cookie } = await boot();
    await a.call('POST', '/api/auth/register', { body: registration('titular.dos', 'otra@ejemplo.com'), contract: false });
    await flush();
    expect((await request(a, cookie)).status).toBe(202);
    await flush();
    expect(tokens(a, 'titular.uno')).toBe(1);
    expect(tokens(a, 'titular.dos')).toBe(0);
    expect(sender.sent.map((m) => m.to)).toEqual(['titular@ejemplo.com']);
  });
});

describe('T3835 cuerpo, sesion y CSRF [REQ-AUT23-015, INV-023-004]', () => {
  it('con propiedades en el cuerpo (correo o identificador de cuenta) = 422 y no se emite; cuerpo vacio o {} = 202', async () => {
    const { a, sender, cookie } = await boot();
    for (const body of [{ email: 'victima@ejemplo.com' }, { userId: '00000000-0000-4000-8000-000000000001' }, { extra: 1 }, [1], 'texto']) {
      const res = await request(a, cookie, { body });
      expect(problemOf(res), JSON.stringify(body)).toMatchObject({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    }
    await flush();
    expect(tokens(a, 'titular.uno')).toBe(0);
    expect(sender.sent).toHaveLength(0);
    expect((await request(a, cookie, { body: {} })).status).toBe(202);
  });

  it('sin sesion = 401; sin cabecera CSRF = rechazo sin emitir; la sesion restringida por clave temporal = 403 ERR-ACC-FORBIDDEN', async () => {
    const { a, sender, cookie } = await boot();
    expect(problemOf(await request(a, undefined))).toMatchObject({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
    const noCsrf = await request(a, cookie, { csrf: false });
    expect(noCsrf.status).toBeGreaterThanOrEqual(400);
    expect(noCsrf.status).toBeLessThan(500);
    // Sesion restringida: clave temporal vigente al iniciar sesion.
    a.db.prepare("UPDATE users SET must_change_password = 1, temporary_password_issued_at = ? WHERE username = 'titular.uno'").run(a.deps.clock.nowIsoTimestamp());
    const restricted = (await a.call('POST', '/api/auth/login', { body: { username: 'titular.uno', password: 'Clave2026x!' }, contract: false })).cookie!;
    expect(problemOf(await request(a, restricted))).toMatchObject({ status: 403, code: 'ERR-ACC-FORBIDDEN' });
    await flush();
    expect(tokens(a, 'titular.uno')).toBe(0);
    expect(sender.sent).toHaveLength(0);
  });
});

describe('T3835 limites por cuenta (60 s) y por IP (10/h) [REQ-AUT23-015]', () => {
  it('un segundo pedido antes de 60 s = 429 ERR-RATE-LIMITED con Retry-After y sin segundo correo; pasados 60 s emite uno nuevo y el anterior deja de servir', async () => {
    const { a, sender, cookie } = await boot();
    expect((await request(a, cookie)).status).toBe(202);
    await flush();
    const first = tokenOf(sender.sent[0]!.text);
    const blocked = await request(a, cookie);
    expect(problemOf(blocked)).toMatchObject({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(60);
    await flush();
    expect(sender.sent).toHaveLength(1);
    expect(tokens(a, 'titular.uno')).toBe(1);
    // Justo al limite (59 s) sigue bloqueado; a los 60 s ya no.
    const base = Date.parse(a.deps.clock.nowIsoTimestamp());
    const at = (ms: number) => a.clock.setClock(new Date(base + ms).toISOString().slice(0, 10), new Date(base + ms).toISOString());
    at(59_000);
    expect((await request(a, cookie)).status).toBe(429);
    at(60_000);
    expect((await request(a, cookie)).status).toBe(202);
    await flush();
    expect(sender.sent).toHaveLength(2);
    expect((await a.call('POST', '/api/auth/email/verify', { body: { token: first }, contract: false })).status).toBe(404); // rotado
    expect((await a.call('POST', '/api/auth/email/verify', { body: { token: tokenOf(sender.sent[1]!.text) }, contract: false })).status).toBe(200);
  });

  it('por IP: tras 10 pedidos en la hora el undecimo es 429 aunque la cuenta ya no este en enfriamiento', async () => {
    const { a, sender, cookie } = await boot();
    const base = Date.parse(a.deps.clock.nowIsoTimestamp());
    const at = (ms: number) => a.clock.setClock(new Date(base + ms).toISOString().slice(0, 10), new Date(base + ms).toISOString());
    for (let n = 0; n < 10; n += 1) {
      at(n * 61_000);
      expect((await request(a, cookie)).status, `pedido ${n + 1}`).toBe(202);
    }
    await flush();
    expect(sender.sent).toHaveLength(10);
    at(10 * 61_000);
    const limited = await request(a, cookie);
    expect(problemOf(limited)).toMatchObject({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(60); // espera de la ventana de IP, no del enfriamiento de cuenta
    await flush();
    expect(sender.sent).toHaveLength(10);
  });
});
