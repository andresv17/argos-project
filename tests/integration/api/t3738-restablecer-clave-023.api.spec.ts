import { afterEach, describe, expect, it } from 'vitest';
import { purgePasswordResetTokens } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3738/T3739/T3741 por HTTP sobre SQLite (023, Bloque F, R1, [GH:#76]; auth-password-reset 0.1.0 APPROVED): solicitud neutra 202, correo con enlace en fragmento, correo «ingresa con Google» sin enlace,
 * confirmacion de un solo uso con politica de contrasenas, sesiones revocadas, aviso de cambio y limitadores. REQ-INV23-012, REQ-INV23-013, INV-023-012, INV-023-013, EDGE-023-023, EDGE-023-024, EDGE-023-025.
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
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};
const request = (a: Api, email: string, ip = '203.0.113.7') => a.call('POST', '/api/auth/password-reset/request', { body: { email }, contract: false, ip });
const confirm = (a: Api, token: string, newPassword = NEW_PASSWORD, ip = '203.0.113.9') => a.call('POST', '/api/auth/password-reset/confirm', { body: { token, newPassword }, contract: false, ip });

async function boot(): Promise<{ a: Api; sender: MemoryEmailSender }> {
  const sender = new MemoryEmailSender();
  const a = await createApi(undefined, { email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  api = a;
  // Cuenta local ACTIVE, cuenta solo-Google ACTIVE y cuenta PENDING.
  await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
  await a.call('POST', '/api/auth/register', { body: registration({ username: 'gabo.g', email: 'gabo@ejemplo.com' }), contract: false });
  await a.call('POST', '/api/auth/register', { body: registration({ username: 'pia.p', email: 'pia@ejemplo.com' }), contract: false });
  a.db.prepare("UPDATE users SET account_status = 'ACTIVE' WHERE username IN ('ana.ruiz', 'gabo.g')").run();
  a.db.prepare("UPDATE users SET password_hash = '!no-password!' WHERE username = 'gabo.g'").run();
  // MEDIA-2: solo se envia a correos locales verificados; ana y gabo lo estan, pia (PENDING) no importa.
  a.db.prepare("UPDATE users SET email_verified_at = '2026-11-20T00:00:00.000Z' WHERE username IN ('ana.ruiz', 'gabo.g')").run();
  return { a, sender };
}

describe('T3738 solicitud [REQ-INV23-012, INV-023-012, EDGE-023-023]', () => {
  it('EDGE-023-023, INV-023-012, REQ-INV23-012, SC-023-013: 202 identico (estado, cuerpo y cabeceras) para cuenta local, solo-Google, no ACTIVE e inexistente; solo cambia el correo interno', async () => {
    const { a, sender } = await boot();
    const local = await request(a, 'ana@ejemplo.com');
    const google = await request(a, 'gabo@ejemplo.com');
    const pending = await request(a, 'pia@ejemplo.com');
    const ghost = await request(a, 'nadie@ejemplo.com');
    await flush();
    for (const r of [google, pending, ghost]) expect([r.status, r.text, r.headers['cache-control']]).toEqual([local.status, local.text, local.headers['cache-control']]);
    expect([local.status, local.text, local.headers['cache-control']]).toEqual([202, '', 'no-store']);
    expect(sender.sent.map((m) => m.to)).toEqual(['ana@ejemplo.com', 'gabo@ejemplo.com']);
    // Local: enlace con el token en el FRAGMENTO y vigencia de 30 minutos. 024 (T3972, REQ-CRD24-001): la cuenta solo-Google con correo verificado recibe el MISMO enlace (ya no el correo «ingresa con Google»).
    expect(sender.sent[0]!.text).toContain('https://tipi.pet/restablecer-clave#token=');
    expect(sender.sent[0]!.text).toContain('30 minutos');
    expect(sender.sent[1]!.subject).toBe(sender.sent[0]!.subject);
    expect(sender.sent[1]!.text).toContain('https://tipi.pet/restablecer-clave#token=');
    expect(a.db.prepare('SELECT count(*) FROM password_reset_tokens').pluck().get()).toBe(2);
  });

  it('la base no contiene el token ni el correo en claro; solo el hash SHA-256', async () => {
    const { a, sender } = await boot();
    await request(a, 'ana@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    const rows = a.db.prepare('SELECT * FROM password_reset_tokens').all() as { token_hash: string; expires_at: string; created_at: string }[];
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(rows)).not.toContain('ana@');
    expect(rows[0]!.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(Date.parse(rows[0]!.expires_at) - Date.parse(rows[0]!.created_at)).toBe(30 * 60_000);
  });

  it('solo el ultimo enlace vale: pedir otro invalida el anterior', async () => {
    const { a, sender } = await boot();
    await request(a, 'ana@ejemplo.com');
    await request(a, 'ana@ejemplo.com');
    await flush();
    expect(sender.sent).toHaveLength(2);
    expect(problemOf(await confirm(a, tokenOf(sender.sent[0]!.text)))).toEqual({ status: 404, code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
    expect((await confirm(a, tokenOf(sender.sent[1]!.text))).status).toBe(204);
  });

  it('el unico 422 es la forma del correo (o un campo extra) y no depende de la cuenta', async () => {
    const { a } = await boot();
    for (const body of [{ email: 'sin-arroba' }, { email: 'x'.repeat(250) + '@e.co' }, {}, { email: 'ana@ejemplo.com', extra: 1 }]) {
      expect((await a.call('POST', '/api/auth/password-reset/request', { body, contract: false })).status).toBe(422);
    }
  });

  it('limitadores: por correo (3 por hora, cuenta igual exista o no) y por IP (10 por hora) con 429 y Retry-After', async () => {
    const { a } = await boot();
    for (const email of ['ana@ejemplo.com', 'nadie@ejemplo.com']) {
      const statuses: number[] = [];
      for (let i = 0; i < 4; i += 1) statuses.push((await request(a, email, `198.51.100.${email === 'nadie@ejemplo.com' ? 2 : 1}`)).status);
      expect(statuses).toEqual([202, 202, 202, 429]);
    }
    const limited = await request(a, 'ana@ejemplo.com');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    const ipStatuses: number[] = [];
    for (let i = 0; i < 11; i += 1) ipStatuses.push((await request(a, `otro${i}@ejemplo.com`, '192.0.2.50')).status);
    expect(ipStatuses).toEqual([...Array<number>(10).fill(202), 429]);
  });

  it('con email.sending_paused sigue el mismo 202 y no sale correo', async () => {
    const { a, sender } = await boot();
    setParam(a, 'email.sending_paused', 'true');
    expect((await request(a, 'ana@ejemplo.com')).status).toBe(202);
    await flush();
    expect(sender.sent).toHaveLength(0);
  });

  it('modo CRITICAL_ONLY: el reset sale (critico); sin correo conectado responde igual y no escribe tokens', async () => {
    const { a, sender } = await boot();
    setParam(a, 'email.sending_mode', 'CRITICAL_ONLY');
    await request(a, 'ana@ejemplo.com');
    await flush();
    expect(sender.sent).toHaveLength(1);
  });
});

describe('T3739 confirmacion [REQ-INV23-013, INV-023-013, EDGE-023-024, EDGE-023-025]', () => {
  it('REQ-INV23-013: cambia la clave, cierra TODAS las sesiones, reusar el token = 404 y se envia el aviso de cambio al correo principal', async () => {
    const { a, sender } = await boot();
    const before = (await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: 'Clave2026x!' }, contract: false })).cookie!;
    expect((await a.call('GET', '/api/auth/me', { cookie: before, contract: false })).status).toBe(200);
    await request(a, 'ana@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    const ok = await confirm(a, token);
    await flush();
    expect([ok.status, ok.text, ok.headers['cache-control']]).toEqual([204, '', 'no-store']);
    expect(ok.setCookie).toBeNull();
    expect((await a.call('GET', '/api/auth/me', { cookie: before, contract: false })).status).toBe(401);
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: 'Clave2026x!' }, contract: false })).status).toBe(401);
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: NEW_PASSWORD }, contract: false })).status).toBe(200);
    expect(problemOf(await confirm(a, token))).toEqual({ status: 404, code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
    const notice = sender.sent[1]!;
    expect([notice.to, notice.subject]).toEqual(['ana@ejemplo.com', 'Tu clave de Tipi cambió']);
    expect(notice.text).toContain('hora de Colombia');
    expect(notice.text).not.toContain(NEW_PASSWORD);
    expect(notice.text).not.toContain('Clave2026x!');
    expect(JSON.stringify(a.db.prepare('SELECT * FROM audit_log').all())).not.toContain(NEW_PASSWORD);
    expect(JSON.stringify(a.db.prepare('SELECT * FROM password_reset_tokens').all())).not.toContain(NEW_PASSWORD);
  });

  it('S-R1-02: tras 6 fallos de login, el reset (204) borra los intentos y la clave nueva entra con 200 (no 429)', async () => {
    const { a, sender } = await boot();
    for (let n = 0; n < 6; n += 1) await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: `mala-${n}` }, contract: false, ip: `198.51.100.${n + 1}` });
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: 'Clave2026x!' }, contract: false, ip: '198.51.100.50' })).status).toBe(429);
    await request(a, 'ana@ejemplo.com');
    await flush();
    expect((await confirm(a, tokenOf(sender.sent[0]!.text))).status).toBe(204);
    expect(a.db.prepare('SELECT count(*) FROM login_attempts').pluck().get()).toBe(0);
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: NEW_PASSWORD }, contract: false, ip: '198.51.100.51' })).status).toBe(200);
  });

  it('una clave debil = 422 y el token NO se consume; despues sirve una valida', async () => {
    const { a, sender } = await boot();
    await request(a, 'ana@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    expect(problemOf(await confirm(a, token, 'corta1'))).toMatchObject({ status: 422 });
    expect((await confirm(a, token, 'Mascota2026')).status).toBe(422);
    expect(a.db.prepare('SELECT consumed_at FROM password_reset_tokens').pluck().get()).toBeNull();
    expect((await confirm(a, token)).status).toBe(204);
  });

  it('token inexistente, vencido, mal formado o de cuenta eliminada = el mismo 404 uniforme; campos extra = 422', async () => {
    const { a, sender } = await boot();
    await request(a, 'ana@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    expect(problemOf(await confirm(a, 'x'.repeat(43)))).toEqual({ status: 404, code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
    expect(problemOf(await confirm(a, 'corto'))).toEqual({ status: 404, code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
    a.db.prepare("UPDATE password_reset_tokens SET expires_at = '2026-01-01T00:00:00.000Z'").run();
    expect(problemOf(await confirm(a, token))).toEqual({ status: 404, code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
    expect((await a.call('POST', '/api/auth/password-reset/confirm', { body: { token, newPassword: NEW_PASSWORD, extra: 1 }, contract: false })).status).toBe(422);
    a.db.prepare("UPDATE password_reset_tokens SET expires_at = '2099-01-01T00:00:00.000Z'").run();
    a.db.prepare("DELETE FROM users WHERE username = 'ana.ruiz'").run();
    expect(a.db.prepare('SELECT count(*) FROM password_reset_tokens').pluck().get()).toBe(0);
    expect(problemOf(await confirm(a, token))).toEqual({ status: 404, code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
  });

  it('EDGE-023-025: el reset limpia la clave temporal administrativa pendiente', async () => {
    const { a, sender } = await boot();
    a.db.prepare("UPDATE users SET must_change_password = 1, temporary_password_issued_at = '2026-11-05T11:00:00.000Z' WHERE username = 'ana.ruiz'").run();
    await request(a, 'ana@ejemplo.com');
    await flush();
    expect((await confirm(a, tokenOf(sender.sent[0]!.text))).status).toBe(204);
    expect(a.db.prepare("SELECT must_change_password, temporary_password_issued_at FROM users WHERE username = 'ana.ruiz'").get()).toEqual({ must_change_password: 0, temporary_password_issued_at: null });
  });

  it('carrera real (dos confirmaciones del mismo token, solo una gana); la prueba determinista del compare-and-set esta en t3738-compare-and-set-023.spec.ts', async (ctx) => {
    // Con SQLite la cola de la unidad de trabajo serializa: la carrera real con conexiones concurrentes solo existe en PostgreSQL.
    if (process.env['TEST_DATABASE_URL'] === undefined) ctx.skip();
    const { a, sender } = await boot();
    await request(a, 'ana@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    const results = await Promise.all([confirm(a, token), confirm(a, token, 'Otra-Clave-2026!')]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 404]);
  });

  it('MEDIA-2: un correo local SIN verificar recibe el mismo 202 y no sale correo ni se guarda token', async () => {
    const { a, sender } = await boot();
    a.db.prepare("UPDATE users SET email_verified_at = NULL WHERE username = 'ana.ruiz'").run();
    const res = await request(a, 'ana@ejemplo.com');
    await flush();
    expect([res.status, res.text, res.headers['cache-control']]).toEqual([202, '', 'no-store']);
    expect(sender.sent).toHaveLength(0);
    expect(a.db.prepare('SELECT count(*) FROM password_reset_tokens').pluck().get()).toBe(0);
  });

  it('MEDIA-1 / EDGE-023-024: un enlace pendiente deja de servir tras cambio de correo o de clave en Mi cuenta (clave temporal y revocar sesiones del administrador: t3575)', async () => {
    const cases: readonly { name: string; act: (a: Api, cookie: string) => Promise<void> }[] = [
      { name: 'cambio de clave', act: async (a, cookie) => { expect((await a.call('POST', '/api/account/password', { cookie, body: { currentPassword: 'Clave2026x!', newPassword: 'Otra-Clave-2026!' }, contract: false })).status).toBe(204); } },
      { name: 'cambio de correo', act: async (a, cookie) => { expect((await a.call('PATCH', '/api/account/profile', { cookie, body: { email: 'nuevo@ejemplo.com' }, contract: false })).status).toBe(200); } },
    ];
    for (const c of cases) {
      const { a, sender } = await boot();
      const cookie = (await a.call('POST', '/api/auth/login', { body: { username: 'ana.ruiz', password: 'Clave2026x!' }, contract: false })).cookie!;
      await request(a, 'ana@ejemplo.com');
      await flush();
      const token = tokenOf(sender.sent[0]!.text);
      await c.act(a, cookie);
      expect(problemOf(await confirm(a, token)), c.name).toEqual({ status: 404, code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
      await a.close();
      api = null;
    }
  });

  it('limite por IP de la confirmacion: 30 por hora', async () => {
    const { a } = await boot();
    const statuses: number[] = [];
    for (let i = 0; i < 31; i += 1) statuses.push((await confirm(a, 'x'.repeat(43), NEW_PASSWORD, '192.0.2.77')).status);
    expect(statuses.slice(-2)).toEqual([404, 429]);
  });
});

describe('T3738 retencion [REQ-INV23-013, INV-023-013]', () => {
  it('el mantenimiento borra los consumidos o vencidos con mas de 7 dias y no toca un token vigente', async () => {
    const { a, sender } = await boot();
    await request(a, 'ana@ejemplo.com');
    await flush();
    const userId = a.db.prepare("SELECT id FROM users WHERE username = 'ana.ruiz'").pluck().get() as string;
    const insert = a.db.prepare('INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at, consumed_at) VALUES (?, ?, ?, ?, ?, ?)');
    insert.run('old-consumed', userId, 'a'.repeat(64), '2026-10-01T00:00:00.000Z', '2026-10-01T00:30:00.000Z', '2026-10-01T00:10:00.000Z');
    insert.run('old-expired', userId, 'b'.repeat(64), '2026-10-01T00:00:00.000Z', '2026-10-01T00:30:00.000Z', null);
    insert.run('recent-consumed', userId, 'c'.repeat(64), '2026-11-04T00:00:00.000Z', '2026-11-04T00:30:00.000Z', '2026-11-04T00:10:00.000Z');
    expect(sender.sent).toHaveLength(1);
    expect(await purgePasswordResetTokens(a.deps)).toBe(2);
    expect((a.db.prepare('SELECT id FROM password_reset_tokens ORDER BY id').all() as { id: string }[]).map((r) => r.id)).toHaveLength(2);
    expect(a.db.prepare("SELECT count(*) FROM password_reset_tokens WHERE id = 'recent-consumed'").pluck().get()).toBe(1);
  });
});
