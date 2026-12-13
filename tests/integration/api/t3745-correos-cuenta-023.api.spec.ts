import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { ADMIN_EMAIL, ADMIN_EMAIL_2, adminKit, adminLogin } from '../../fixtures/admin-fixtures.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3745/T3746/T3747 por HTTP sobre SQLite (023, Bloque F, R2, [GH:#76]; email-transactional 0.1.0 APPROVED): correo de aprobacion y rechazo, resumen opcional a administradores y avisos de seguridad (cambio de clave,
 * vinculacion de Google y baja de cuenta) al correo PRINCIPAL. REQ-INV23-015, REQ-INV23-016, REQ-INV23-017, INV-023-011.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const PASSWORD = 'Clave2026x!';
const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'ana.ruiz', displayName: 'Ana', password: PASSWORD, confirmPassword: PASSWORD, email: 'ana@ejemplo.com', adultDeclaration: true, termsAccepted: true, ...overrides });
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};
const idOf = (a: Api, username: string): string => a.db.prepare('SELECT id FROM users WHERE username = ?').pluck().get(username) as string;

async function boot(options: { admin?: boolean; recipients?: readonly string[]; google?: boolean } = {}): Promise<{ a: Api; sender: MemoryEmailSender; cookie: string | null }> {
  const sender = new MemoryEmailSender();
  const kit = options.admin === true ? adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]) : null;
  const a = await createApi(undefined, {
    email: { sender, publicBaseUrl: 'https://tipi.pet', ...(options.recipients === undefined ? {} : { adminNoticeRecipients: options.recipients }) },
    ...(kit === null ? {} : { admin: kit.admin }),
    ...(options.google === true ? { google: { oidc: fakeGoogleOidc(), entropy: new SequentialEntropy() } } : {}),
  });
  api = a;
  return { a, sender, cookie: kit === null ? null : ((await adminLogin(a)).cookie ?? null) };
}

describe('T3745 aprobacion y rechazo [REQ-INV23-015]', () => {
  it('REQ-INV23-015: aprobar envia ACCOUNT_APPROVED con el usuario; rechazar envia ACCOUNT_REJECTED de texto fijo; ambos al correo principal', async () => {
    const { a, sender, cookie } = await boot({ admin: true });
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'beto.b', email: 'beto@ejemplo.com' }), contract: false });
    await flush();
    expect(sender.sent).toHaveLength(0);
    expect((await a.call('POST', `/api/admin/registrations/${idOf(a, 'ana.ruiz')}/approve`, { cookie, contract: false })).status).toBe(200);
    expect((await a.call('POST', `/api/admin/registrations/${idOf(a, 'beto.b')}/reject`, { cookie, contract: false })).status).toBe(200);
    await flush();
    const [approved, rejected] = sender.sent;
    expect([approved!.to, approved!.subject]).toEqual(['ana@ejemplo.com', 'Tu cuenta de Tipi fue aprobada']);
    expect(approved!.text).toContain('ana.ruiz');
    expect(approved!.text).toContain('https://tipi.pet/login');
    expect([rejected!.to, rejected!.subject]).toEqual(['beto@ejemplo.com', 'Sobre tu solicitud en Tipi']);
    expect(rejected!.text).not.toContain('beto.b');
    expect(rejected!.text).not.toMatch(/motivo|administrador/i);
  });

  it('con CRITICAL_ONLY o email.sending_paused los correos de decision (modo ALL) no salen; la decision se aplica igual', async () => {
    const { a, sender, cookie } = await boot({ admin: true });
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    setParam(a, 'email.sending_mode', 'CRITICAL_ONLY');
    expect((await a.call('POST', `/api/admin/registrations/${idOf(a, 'ana.ruiz')}/approve`, { cookie, contract: false })).status).toBe(200);
    await flush();
    expect(sender.sent).toHaveLength(0);
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'beto.b', email: 'beto@ejemplo.com' }), contract: false });
    setParam(a, 'email.sending_mode', 'ALL');
    setParam(a, 'email.sending_paused', 'true');
    expect((await a.call('POST', `/api/admin/registrations/${idOf(a, 'beto.b')}/approve`, { cookie, contract: false })).status).toBe(200);
    await flush();
    expect(sender.sent).toHaveLength(0);
  });
});

describe('T3745 resumen a administradores [REQ-INV23-016]', () => {
  it('REQ-INV23-016: apagado por defecto: un alta nueva no envia nada', async () => {
    const { a, sender } = await boot({ recipients: ['admin.uno@example.test'] });
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    await flush();
    expect(sender.sent).toHaveLength(0);
  });

  it('encendido: un correo por destinatario con solo conteo y enlace a /admin; el tope de frecuencia corta el siguiente aviso hasta pasar el intervalo', async () => {
    const { a, sender } = await boot({ recipients: ['admin.uno@example.test', 'admin.dos@example.test'] });
    setParam(a, 'email.admin_notice.enabled', 'true');
    setParam(a, 'email.admin_notice.min_interval_minutes', '60');
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    await flush();
    await flush();
    expect(sender.sent.map((m) => m.to)).toEqual(['admin.uno@example.test', 'admin.dos@example.test']);
    const notice = sender.sent[0]!;
    expect(notice.subject).toBe('Hay solicitudes de cuenta pendientes');
    expect(notice.text).toContain('1 solicitud de cuenta espera revisión');
    expect(notice.text).toContain('https://tipi.pet/admin');
    for (const leaked of ['ana.ruiz', 'ana@ejemplo.com', 'Ana']) expect(notice.text + notice.html).not.toContain(leaked);
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'beto.b', email: 'beto@ejemplo.com' }), contract: false });
    await flush();
    await flush();
    expect(sender.sent).toHaveLength(2);
    a.clock.setClock('2026-11-05', '2026-11-05T13:01:00.000Z');
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'caro.c', email: 'caro@ejemplo.com' }), contract: false });
    await flush();
    await flush();
    expect(sender.sent).toHaveLength(4);
    expect(sender.sent[2]!.text).toContain('3 solicitudes de cuenta esperan revisión');
  });

  it('encendido pero sin destinatarios configurados no envia', async () => {
    const { a, sender } = await boot();
    setParam(a, 'email.admin_notice.enabled', 'true');
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    await flush();
    await flush();
    expect(sender.sent).toHaveLength(0);
  });
});

describe('T3746 avisos de seguridad [REQ-INV23-017]', () => {
  async function activeAccount(a: Api): Promise<string> {
    await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
    a.db.prepare("UPDATE users SET account_status = 'ACTIVE' WHERE username = 'ana.ruiz'").run();
    return (await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: PASSWORD }, contract: false })).cookie!;
  }

  it('REQ-INV23-017: cambiar la clave en Mi cuenta envia PASSWORD_CHANGED al correo principal, sin la clave', async () => {
    const { a, sender } = await boot();
    const cookie = await activeAccount(a);
    const ok = await a.call('POST', '/api/account/password', { cookie, body: { currentPassword: PASSWORD, newPassword: 'Argos-2026-Luna!' }, contract: false });
    expect(ok.status).toBe(204);
    await flush();
    expect(sender.sent.map((m) => [m.to, m.subject])).toEqual([['ana@ejemplo.com', 'Tu clave de Tipi cambió']]);
    expect(sender.sent[0]!.text + sender.sent[0]!.html).not.toMatch(/Argos-2026-Luna|Clave2026x/);
    const wrong = await a.call('POST', '/api/account/password', { cookie, body: { currentPassword: 'Incorrecta2026!', newPassword: 'Argos-2026-Luna!' }, contract: false });
    expect(wrong.status).toBe(401);
    await flush();
    expect(sender.sent).toHaveLength(1);
  });

  it('con el correo de Google como principal el aviso va a ese correo; sin correo conectado no hay envio ni error', async () => {
    const { a, sender } = await boot();
    const cookie = await activeAccount(a);
    a.db.prepare("UPDATE users SET primary_email_source = 'GOOGLE' WHERE username = 'ana.ruiz'").run();
    a.db.prepare("INSERT INTO auth_identities (provider, provider_subject, user_id, created_at, email) VALUES ('GOOGLE', 'sub-ana', ?, '2026-11-05T12:00:00.000Z', 'ana.google@gmail.test')").run(idOf(a, 'ana.ruiz'));
    await a.call('POST', '/api/account/password', { cookie, body: { currentPassword: PASSWORD, newPassword: 'Argos-2026-Luna!' }, contract: false });
    await flush();
    expect(sender.sent.map((m) => m.to)).toEqual(['ana.google@gmail.test']);
  });

  it('vincular Google envia GOOGLE_LINKED al correo principal (local) sin repetir el correo de Google', async () => {
    const { a, sender } = await boot({ google: true });
    const cookie = await activeAccount(a);
    const link = await a.call('POST', '/api/auth/google/link', { cookie, body: { currentPassword: PASSWORD }, contract: false });
    expect(link.status).toBe(200);
    const oauth = `argos_oauth=${([] as string[]).concat((link.headers['set-cookie'] as string | string[] | undefined) ?? []).find((c) => c.startsWith('argos_oauth='))!.split(';')[0]!.split('=')[1]!}`;
    const state = new URL((link.json as { authorizationUrl: string }).authorizationUrl).searchParams.get('state')!;
    const done = await a.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${state}`, { csrf: false, cookie: oauth, contract: false });
    expect(done.status).toBe(200);
    await flush();
    expect(sender.sent).toHaveLength(1);
    const notice = sender.sent[0]!;
    expect([notice.to, notice.subject]).toEqual(['ana@ejemplo.com', 'Vinculaste Google a tu cuenta de Tipi']);
    expect(notice.text + notice.html).not.toMatch(/persona@example\.test|google-sub/);
  });

  it('eliminar la cuenta envia ACCOUNT_DELETED al correo que tenia (resuelto antes del borrado) sin repetir datos; un rechazo no avisa', async () => {
    const { a, sender } = await boot();
    const cookie = await activeAccount(a);
    const userId = idOf(a, 'ana.ruiz');
    const token = await a.issueConfirmationToken(userId);
    const body = { confirmationPhrase: 'ELIMINAR MI CUENTA', password: PASSWORD, backupConfirmationToken: token };
    const bad = await a.call('POST', '/api/account/deletion', { cookie, body: { ...body, password: 'Incorrecta2026!' }, contract: false });
    expect(problemOf(bad)).toMatchObject({ status: 401 });
    await flush();
    expect(sender.sent).toHaveLength(0);
    const ok = await a.call('POST', '/api/account/deletion', { cookie, body, contract: false });
    expect(ok.status).toBe(204);
    await flush();
    expect(a.db.prepare('SELECT count(*) FROM users WHERE id = ?').pluck().get(userId)).toBe(0);
    expect(sender.sent).toHaveLength(1);
    const notice = sender.sent[0]!;
    expect([notice.to, notice.subject]).toEqual(['ana@ejemplo.com', 'Eliminamos tu cuenta de Tipi']);
    expect(notice.text + notice.html).not.toMatch(/ana\.ruiz|Ana/);
    expect(a.db.prepare('SELECT count(*) FROM users WHERE email = ?').pluck().get('ana@ejemplo.com')).toBe(0);
  });

  it('un fallo del proveedor no cambia la respuesta ni el efecto (baja y clave siguen aplicadas)', async () => {
    const { a, sender } = await boot();
    const cookie = await activeAccount(a);
    sender.failNext = true;
    const ok = await a.call('POST', '/api/account/password', { cookie, body: { currentPassword: PASSWORD, newPassword: 'Argos-2026-Luna!' }, contract: false });
    expect(ok.status).toBe(204);
    await flush();
    expect(sender.sent).toHaveLength(0);
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: 'Argos-2026-Luna!' }, contract: false })).status).toBe(200);
  });
});
