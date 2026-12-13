import { afterEach, describe, expect, it } from 'vitest';
import { problemOf, createApi, type Api } from './api-harness.ts';

/**
 * T3752 por HTTP sobre SQLite (023, Bloque F, R3, [GH:#76]; notification-email-preferences 0.1.0 APPROVED): lectura por defecto SIN escritura masiva, PUT parcial e idempotente, ACTIVITY y valores invalidos 422,
 * emailStatus de las tres formas y PUT aceptado aunque el correo no este verificado. REQ-INV23-018, EDGE-023-026.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const NC = { contract: false } as const;
const URL = '/api/notifications/email-preferences';
const DEFAULTS = { QR_CONTACT_LEFT: true, QR_SCANNED: false, ACTION_REQUIRED: false, HEALTH_REMINDERS: false, CAREGIVER: false };
const rows = (a: Api): number => a.db.prepare('SELECT COUNT(*) FROM notification_email_preferences').pluck().get() as number;
const idOf = (a: Api, username: string): string => a.db.prepare('SELECT id FROM users WHERE username = ?').pluck().get(username) as string;

async function boot(): Promise<{ a: Api; cookie: string }> {
  const a = await createApi();
  api = a;
  return { a, cookie: await a.login('andres') };
}

describe('T3752 lectura por defecto [REQ-INV23-018, EDGE-023-026]', () => {
  it('una cuenta previa lee QR_CONTACT_LEFT = true y el resto false, con no-store y SIN crear filas (ni al leer ni al migrar)', async () => {
    const { a, cookie } = await boot();
    expect(rows(a)).toBe(0);
    const res = await a.call('GET', URL, { cookie, ...NC });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect((res.json as { topics: unknown }).topics).toEqual(DEFAULTS);
    expect(Object.keys(res.json as object).sort()).toEqual(['emailStatus', 'topics']);
    expect(rows(a)).toBe(0);
    expect(res.text).not.toMatch(/@/); // nunca incluye correos
  });

  it('sin sesion 401 en GET y PUT', async () => {
    const { a } = await boot();
    expect((await a.call('GET', URL, { cookie: null, ...NC })).status).toBe(401);
    expect((await a.call('PUT', URL, { cookie: null, body: { topics: { CAREGIVER: true } }, ...NC })).status).toBe(401);
  });
});

describe('T3752 emailStatus [REQ-INV23-018, EDGE-023-026]', () => {
  it('NO_PRIMARY_EMAIL sin correo, UNVERIFIED con correo local sin verificar y VERIFIED con correo verificado o con identidad de Google', async () => {
    const { a, cookie } = await boot();
    const andres = idOf(a, 'andres');
    a.db.prepare('UPDATE users SET email = NULL, email_verified_at = NULL WHERE id = ?').run(andres);
    expect(((await a.call('GET', URL, { cookie, ...NC })).json as { emailStatus: string }).emailStatus).toBe('NO_PRIMARY_EMAIL');
    a.db.prepare("UPDATE users SET email = 'andres@ejemplo.com', email_verified_at = NULL WHERE id = ?").run(andres);
    expect(((await a.call('GET', URL, { cookie, ...NC })).json as { emailStatus: string }).emailStatus).toBe('UNVERIFIED');
    a.db.prepare("UPDATE users SET email_verified_at = '2026-11-01T00:00:00.000Z' WHERE id = ?").run(andres);
    expect(((await a.call('GET', URL, { cookie, ...NC })).json as { emailStatus: string }).emailStatus).toBe('VERIFIED');
    a.db.prepare("UPDATE users SET email = 'andres@ejemplo.com', email_verified_at = NULL, primary_email_source = 'GOOGLE' WHERE id = ?").run(andres);
    a.db.prepare("INSERT INTO auth_identities (provider, provider_subject, user_id, created_at, email) VALUES ('GOOGLE', 'sub-andres', ?, '2026-11-01T00:00:00.000Z', 'andres.g@ejemplo.com')").run(andres);
    expect(((await a.call('GET', URL, { cookie, ...NC })).json as { emailStatus: string }).emailStatus).toBe('VERIFIED');
  });
});

describe('T3752 PUT parcial e idempotente [REQ-INV23-018]', () => {
  it('solo escribe los temas enviados; repetir el mismo PUT deja el mismo estado; volver al defecto tambien guarda fila', async () => {
    const { a, cookie } = await boot();
    const first = await a.call('PUT', URL, { cookie, body: { topics: { CAREGIVER: true } }, ...NC });
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toContain('no-store');
    expect((first.json as { topics: unknown }).topics).toEqual({ ...DEFAULTS, CAREGIVER: true });
    expect(rows(a)).toBe(1);
    const again = await a.call('PUT', URL, { cookie, body: { topics: { CAREGIVER: true } }, ...NC });
    expect(again.json).toEqual(first.json);
    expect(rows(a)).toBe(1);
    const off = await a.call('PUT', URL, { cookie, body: { topics: { QR_CONTACT_LEFT: false } }, ...NC });
    expect((off.json as { topics: unknown }).topics).toEqual({ ...DEFAULTS, QR_CONTACT_LEFT: false, CAREGIVER: true });
    const back = await a.call('PUT', URL, { cookie, body: { topics: { QR_CONTACT_LEFT: true } }, ...NC });
    expect((back.json as { topics: Record<string, boolean> }).topics['QR_CONTACT_LEFT']).toBe(true);
    expect(rows(a)).toBe(2); // volver al defecto no borra la fila
    expect(((await a.call('GET', URL, { cookie, ...NC })).json as { topics: unknown }).topics).toEqual({ ...DEFAULTS, CAREGIVER: true });
  });

  it('con correo SIN verificar el PUT se acepta y se guarda (no es error)', async () => {
    const { a, cookie } = await boot();
    a.db.prepare("UPDATE users SET email = 'andres@ejemplo.com', email_verified_at = NULL WHERE username = 'andres'").run();
    const res = await a.call('PUT', URL, { cookie, body: { topics: { QR_SCANNED: true } }, ...NC });
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ emailStatus: 'UNVERIFIED', topics: { QR_SCANNED: true } });
  });

  it('ACTIVITY, un tema desconocido, un valor no booleano, cuerpo vacio o con claves extra = 422 ERR-SCHEMA-VALIDATION-FAILED y no escribe nada', async () => {
    const { a, cookie } = await boot();
    for (const body of [{ topics: { ACTIVITY: true } }, { topics: { OTRO: true } }, { topics: { CAREGIVER: 'yes' } }, { topics: { CAREGIVER: 1 } }, { topics: {} }, {}, { topics: { CAREGIVER: true }, extra: 1 }, { topics: [true] }, [] as unknown as object]) {
      const res = await a.call('PUT', URL, { cookie, body, ...NC });
      expect([res.status, problemOf(res).code], JSON.stringify(body)).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
    expect(rows(a)).toBe(0);
  });

  it('no afecta las preferencias in-app de 016 y el PUT exige CSRF', async () => {
    const { a, cookie } = await boot();
    await a.call('PUT', URL, { cookie, body: { topics: { QR_CONTACT_LEFT: false } }, ...NC });
    expect((await a.call('GET', '/api/notifications/preferences', { cookie, ...NC })).json).toMatchObject({ caregiver: true, activity: true, healthQr: true });
    expect((await a.call('PUT', URL, { cookie, csrf: false, body: { topics: { CAREGIVER: true } }, ...NC })).status).toBe(403);
  });
});
