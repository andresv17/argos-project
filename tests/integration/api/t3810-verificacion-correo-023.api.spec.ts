import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ADMIN_EMAIL, ADMIN_EMAIL_2, adminKit, adminLogin } from '../../fixtures/admin-fixtures.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3810..T3812 por HTTP sobre SQLite (023, Bloque F, [GH:#76]; auth-registration 0.4.0 APPROVED): verificacion de correo por enlace de los registros nuevos (D23-19), reenvio con credenciales, y bloqueo de la
 * aprobacion en /admin mientras el parametro este activo. REQ-AUT23-010, EDGE-023-021, SC-023-012, INV-023-004.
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
const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'nueva.usuaria', displayName: 'Nueva', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'nueva@ejemplo.com', adultDeclaration: true, termsAccepted: true, ...overrides });
const verify = (a: Api, token: string) => a.call('POST', '/api/auth/email/verify', { body: { token }, contract: false });

async function boot(options: { admin?: boolean; required?: boolean } = {}): Promise<{ a: Api; sender: MemoryEmailSender; cookie: string | null }> {
  const sender = new MemoryEmailSender();
  const kit = options.admin === true ? adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]) : null;
  const a = await createApi(undefined, { email: { sender, publicBaseUrl: 'https://tipi.pet' }, ...(kit === null ? {} : { admin: kit.admin }) });
  api = a;
  if (options.required !== false) setParam(a, 'email.verification_required', 'true');
  return { a, sender, cookie: kit === null ? null : ((await adminLogin(a)).cookie ?? null) };
}

describe('T3810 verificacion por enlace [REQ-AUT23-010, SC-023-012]', () => {
  it('REQ-AUT23-010, SC-023-012: con el parametro activo el registro envia el enlace; confirmarlo verifica el correo y reusarlo = 404 [REQ-ACC24-003, REQ-ACC24-004]', async () => {
    const { a, sender } = await boot();
    expect((await a.call('POST', '/api/auth/register', { body: registration(), contract: false })).status).toBe(201);
    await flush();
    expect(sender.sent.map((m) => m.to)).toEqual(['nueva@ejemplo.com']);
    const token = tokenOf(sender.sent[0]!.text);
    const dump = JSON.stringify(a.db.prepare('SELECT * FROM email_verification_tokens').all());
    expect(dump).not.toContain(token);
    expect(dump).not.toContain('nueva@');
    const ok = await verify(a, token);
    expect([ok.status, ok.headers['cache-control']]).toEqual([200, 'no-store']);
    expect(a.db.prepare("SELECT email_verified_at IS NOT NULL FROM users WHERE username = 'nueva.usuaria'").pluck().get()).toBe(1);
    expect((await verify(a, token)).status).toBe(404);
    expect((await verify(a, 'x'.repeat(43))).status).toBe(404);
    expect((await a.call('POST', '/api/auth/email/verify', { body: {}, contract: false })).status).toBe(422);
  });

  it('H-04: email.sending_paused cubre tambien el correo de verificacion (el registro sigue y no sale correo)', async () => {
    const { a, sender } = await boot();
    setParam(a, 'email.sending_paused', 'true');
    expect((await a.call('POST', '/api/auth/register', { body: registration(), contract: false })).status).toBe(201);
    await flush();
    expect(sender.sent).toHaveLength(0);
  });

  it('apagado (defecto) el registro funciona como antes: sin correo ni filas', async () => {
    const { a, sender } = await boot({ required: false });
    expect((await a.call('POST', '/api/auth/register', { body: registration(), contract: false })).status).toBe(201);
    await flush();
    expect(sender.sent).toHaveLength(0);
    expect(a.db.prepare('SELECT count(*) FROM email_verification_tokens').pluck().get()).toBe(0);
  });

  it('un token vencido o de un correo que la cuenta ya cambio = 404', async () => {
    const { a, sender } = await boot();
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    a.db.prepare("UPDATE users SET email = 'otro@ejemplo.com' WHERE username = 'nueva.usuaria'").run();
    expect((await verify(a, token)).status).toBe(404);
    a.db.prepare("UPDATE email_verification_tokens SET expires_at = '2026-01-01T00:00:00.000Z'").run();
    expect((await verify(a, token)).status).toBe(404);
  });

  it('reenviar con credenciales rota el token; credenciales invalidas o cuenta inexistente dan el mismo 202 sin correo', async () => {
    const { a, sender } = await boot();
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    await flush();
    const first = tokenOf(sender.sent[0]!.text);
    const resend = (identifier: string, password: string) => a.call('POST', '/api/auth/email/verification/resend', { body: { identifier, password }, contract: false });
    const ok = await resend('nueva.usuaria', 'Clave2026x!');
    const wrong = await resend('nueva.usuaria', 'Incorrecta2026!');
    const ghost = await resend('nadie', 'Clave2026x!');
    await flush();
    expect([ok.status, wrong.status, ghost.status]).toEqual([202, 202, 202]);
    expect([ok.text, wrong.text]).toEqual([ghost.text, ghost.text]);
    expect(sender.sent).toHaveLength(2);
    expect((await verify(a, first)).status).toBe(404);
    expect((await verify(a, tokenOf(sender.sent[1]!.text))).status).toBe(200);
  });

  it('cambiar el correo local en Mi cuenta emite un enlace nuevo y el anterior deja de servir', async () => {
    const { a, sender } = await boot();
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    await flush();
    const first = tokenOf(sender.sent[0]!.text);
    a.db.prepare("UPDATE users SET account_status = 'ACTIVE' WHERE username = 'nueva.usuaria'").run();
    const cookie = (await a.call('POST', '/api/auth/login', { body: { username: 'nueva.usuaria', password: 'Clave2026x!' }, contract: false })).cookie!;
    expect(cookie).toContain('argos_session');
    expect((await a.call('PATCH', '/api/account/profile', { cookie, body: { email: 'cambiado@ejemplo.com' }, contract: false })).status).toBe(200);
    await flush();
    expect(sender.sent.map((m) => m.to)).toEqual(['nueva@ejemplo.com', 'cambiado@ejemplo.com']);
    expect((await verify(a, first)).status).toBe(404);
    expect((await verify(a, tokenOf(sender.sent[1]!.text))).status).toBe(200);
  });
});

describe('T3812 /admin Solicitudes y aprobacion [REQ-AUT23-010]', () => {
  it('la lista muestra emailVerified; aprobar sin verificar = 409 ERR-AUTH23-EMAIL-NOT-VERIFIED y, tras verificar, se aprueba', async () => {
    const { a, sender, cookie } = await boot({ admin: true });
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    await flush();
    const id = a.db.prepare("SELECT id FROM users WHERE username = 'nueva.usuaria'").pluck().get() as string;
    const list = async () => ((await a.call('GET', '/api/admin/registrations', { cookie, contract: false })).json as { items: { username: string; emailVerified: boolean }[] }).items.find((i) => i.username === 'nueva.usuaria')!;
    expect((await list()).emailVerified).toBe(false);
    expect(problemOf(await a.call('POST', `/api/admin/registrations/${id}/approve`, { cookie, contract: false }))).toEqual({ status: 409, code: 'ERR-AUTH23-EMAIL-NOT-VERIFIED' });
    expect(a.db.prepare('SELECT account_status FROM users WHERE id = ?').pluck().get(id)).toBe('PENDING');
    await verify(a, tokenOf(sender.sent[0]!.text));
    expect((await list()).emailVerified).toBe(true);
    expect((await a.call('POST', `/api/admin/registrations/${id}/approve`, { cookie, contract: false })).status).toBe(200);
  });

  it('con el parametro apagado se aprueba sin verificar; una cuenta previa sin token no se obliga', async () => {
    const { a, cookie } = await boot({ admin: true, required: false });
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    const id = a.db.prepare("SELECT id FROM users WHERE username = 'nueva.usuaria'").pluck().get() as string;
    setParam(a, 'email.verification_required', 'true'); // se enciende DESPUES de registrarse: la cuenta previa no se obliga
    expect((await a.call('POST', `/api/admin/registrations/${id}/approve`, { cookie, contract: false })).status).toBe(200);
  });
});
