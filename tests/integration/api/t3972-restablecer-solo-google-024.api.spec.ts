import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3972/T3973 por HTTP sobre SQLite (024, Bloque D, GH #180; auth-password-reset 0.1.x sin cambio de ruta, account-credentials 0.1.0 x-sdd-derived (a)): una cuenta SOLO-Google con correo VERIFICADO recibe el enlace de
 * un solo uso (no el correo «ingresa con Google»); sin correo verificado, 202 neutro sin envio; al confirmar se fija la primera contrasena, se cierran todas las sesiones y sale `PASSWORD_CREATED`.
 * @implements REQ-CRD24-001, REQ-CRD24-004, EDGE-024-007, INV-024-004
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const NEW_PASSWORD = 'Argos-2026-Luna!';
const tokenOf = (text: string): string => /restablecer-clave#token=([A-Za-z0-9_-]+)/.exec(text)![1]!;
const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'ana.ruiz', displayName: 'Ana', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'ana@ejemplo.com', adultDeclaration: true, termsAccepted: true, ...overrides });
const request = (a: Api, email: string, ip = '203.0.113.7') => a.call('POST', '/api/auth/password-reset/request', { body: { email }, contract: false, ip });
const confirm = (a: Api, token: string, newPassword = NEW_PASSWORD, ip = '203.0.113.9') => a.call('POST', '/api/auth/password-reset/confirm', { body: { token, newPassword }, contract: false, ip });

async function boot(): Promise<{ a: Api; sender: MemoryEmailSender }> {
  const sender = new MemoryEmailSender();
  const a = await createApi(undefined, { email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  api = a;
  // gabo.g: solo-Google con correo local verificado; luna.l: solo-Google con correo local SIN verificar; ana.ruiz: cuenta local de control.
  await a.call('POST', '/api/auth/register', { body: registration({ username: 'gabo.g', email: 'gabo@ejemplo.com' }), contract: false });
  await a.call('POST', '/api/auth/register', { body: registration({ username: 'luna.l', email: 'luna@ejemplo.com' }), contract: false });
  await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
  a.db.prepare("UPDATE users SET account_status = 'ACTIVE'").run();
  a.db.prepare("UPDATE users SET password_hash = '!no-password!' WHERE username IN ('gabo.g', 'luna.l')").run();
  a.db.prepare("UPDATE users SET email_verified_at = '2026-11-20T00:00:00.000Z' WHERE username IN ('gabo.g', 'ana.ruiz')").run();
  return { a, sender };
}

describe('T3972 solicitud para cuentas solo-Google [REQ-CRD24-001, EDGE-024-007, INV-024-004]', () => {
  it('con correo verificado recibe el enlace de un solo uso; sin verificar o inexistente, nada sale; las tres respuestas son identicas [EDGE-024-007, REQ-CRD24-001]', async () => {
    const { a, sender } = await boot();
    const verified = await request(a, 'gabo@ejemplo.com');
    const unverified = await request(a, 'luna@ejemplo.com');
    const ghost = await request(a, 'nadie@ejemplo.com');
    await flush();
    for (const r of [unverified, ghost]) expect([r.status, r.text, r.headers['cache-control']]).toEqual([verified.status, verified.text, verified.headers['cache-control']]);
    expect([verified.status, verified.text]).toEqual([202, '']);
    expect(sender.sent.map((m) => m.to)).toEqual(['gabo@ejemplo.com']);
    expect(sender.sent[0]!.subject).toBe('Crea una clave nueva para Tipi');
    expect(sender.sent[0]!.text).toContain('https://tipi.pet/restablecer-clave#token=');
    expect(sender.sent[0]!.text).not.toMatch(/Continuar con Google/);
    expect(a.db.prepare('SELECT count(*) FROM password_reset_tokens').pluck().get()).toBe(1);
  });
});

describe('T3973 confirmacion para quien no tenia contrasena [REQ-CRD24-001, REQ-CRD24-004]', () => {
  it('fija la primera contrasena, permite el acceso con usuario y contrasena, cierra todas las sesiones y envia PASSWORD_CREATED (sin token ni contrasena) [REQ-CRD24-004]', async () => {
    const { a, sender } = await boot();
    await request(a, 'gabo@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'gabo.g', password: NEW_PASSWORD }, contract: false })).status).toBe(401);
    const ok = await confirm(a, token);
    await flush();
    expect([ok.status, ok.text]).toEqual([204, '']);
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'gabo.g', password: NEW_PASSWORD }, contract: false })).status).toBe(200);
    expect(problemOf(await confirm(a, token))).toEqual({ status: 404, code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
    const notice = sender.sent[1]!;
    expect([notice.to, notice.subject]).toEqual(['gabo@ejemplo.com', 'Creaste una clave para tu cuenta de Tipi']);
    expect(notice.text).toContain('con el enlace que pediste por correo');
    expect(notice.text).toContain('cerramos todas tus sesiones');
    expect(notice.text + notice.html).not.toContain(NEW_PASSWORD);
    expect(notice.text + notice.html).not.toContain(token);
  });

  it('una cuenta que ya tenia contrasena sigue recibiendo PASSWORD_CHANGED, no PASSWORD_CREATED', async () => {
    const { a, sender } = await boot();
    await request(a, 'ana@ejemplo.com');
    await flush();
    await confirm(a, tokenOf(sender.sent[0]!.text));
    await flush();
    expect(sender.sent[1]!.subject).toBe('Tu clave de Tipi cambió');
  });
});
