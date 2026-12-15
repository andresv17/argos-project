import { afterEach, describe, expect, it } from 'vitest';
import { createIdentityApi, type Api, type ApiResponse } from './api-harness.ts';
import { RegistrationTicketCodec } from '../../../src/infrastructure/http/registration-ticket.ts';
import { DEVELOPMENT_AUDIT_HMAC_SECRET } from '../../../src/infrastructure/config/app-config.ts';

/**
 * T3955 (024-02, #193; D24-09 = B): `GET /api/auth/registration-status`. Estados PENDING/APPROVED/REJECTED para el portador del ticket, ausencia de enumeración (404 indistinto sin cookie, con
 * cookie alterada, vencida o de otra cuenta), 409 EMAIL-IN-USE sin ticket y degradación sin cookie. REQ-ACC24-001, REQ-ACC24-002, INV-024-004, EDGE-024-010.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const BODY = { username: 'solicitante.t3955', displayName: 'Solicitante', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'solicitante3955@example.test', adultDeclaration: true, termsAccepted: true };
const URL = '/api/auth/registration-status';
const cookies = (r: ApiResponse): string[] => ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []);
const ticketOf = (r: ApiResponse): string => cookies(r).find((c) => c.startsWith('argos_reg_ticket='))!.split(';')[0]!;
const status = (a: Api, cookie?: string) => a.call('GET', URL, { contract: false, ...(cookie === undefined ? {} : { cookie }) });
const setStatus = (a: Api, value: string): void => void a.db.prepare('UPDATE users SET account_status = ?, decided_at = ? WHERE username = ?').run(value, value === 'PENDING' ? null : '2026-12-14T10:00:00.000Z', BODY.username);

describe('T3955 [REQ-ACC24-001] registro: emisión del ticket', () => {
  it('el 201 emite la cookie HttpOnly, SameSite=Strict, Path propio y 14 días; el cuerpo no trae identidad y no hay sesión [REQ-ACC24-001]', async () => {
    api = await createIdentityApi();
    const r = await api.call('POST', '/api/auth/register', { body: BODY, contract: false });
    expect(r.status).toBe(201);
    expect(r.json).toEqual({ accountStatus: 'PENDING' });
    const cookie = cookies(r).find((c) => c.startsWith('argos_reg_ticket='))!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toContain('Path=/api/auth/registration-status');
    expect(cookie).toContain(`Max-Age=${14 * 24 * 60 * 60}`);
    expect(cookies(r).some((c) => c.startsWith('argos_session='))).toBe(false);
    expect(ticketOf(r)).not.toContain(BODY.username);
    expect(ticketOf(r)).not.toContain(BODY.email);
    expect(api.db.prepare('SELECT COUNT(*) FROM sessions').pluck().get()).toBe(0);
  });

  it('el 409 EMAIL-IN-USE nunca emite ticket', async () => {
    api = await createIdentityApi();
    await api.call('POST', '/api/auth/register', { body: BODY, contract: false });
    const again = await api.call('POST', '/api/auth/register', { body: { ...BODY, username: 'otra.t3955' }, contract: false });
    expect(again.status).toBe(409);
    expect(cookies(again).some((c) => c.startsWith('argos_reg_ticket='))).toBe(false);
  });
});

describe('T3955 [REQ-ACC24-001] [REQ-ACC24-002] estados para el portador', () => {
  it.each([
    ['PENDING', 'PENDING'],
    ['ACTIVE', 'APPROVED'],
    ['REJECTED', 'REJECTED'],
  ] as const)('cuenta %s responde 200 { accountStatus: %s } con no-store y Vary: Cookie, sin identidad; el GET es idempotente [REQ-ACC24-002]', async (db, expected) => {
    api = await createIdentityApi();
    const cookie = ticketOf(await api.call('POST', '/api/auth/register', { body: BODY, contract: false }));
    setStatus(api, db);
    for (let i = 0; i < 2; i += 1) {
      const r = await status(api, cookie);
      expect(r.status).toBe(200);
      expect(r.json).toEqual({ accountStatus: expected });
      expect(r.headers['cache-control']).toBe('no-store');
      expect(String(r.headers['vary'])).toMatch(/Cookie/);
      expect(r.text).not.toContain(BODY.username);
      expect(cookies(r)).toEqual([]);
    }
  });
});

describe('T3955 [REQ-ACC24-002] [INV-024-004] [EDGE-024-010] ausencia de enumeración', () => {
  it('sin cookie, con cookie alterada, de otra firma o con basura: el MISMO 404 (cuerpo y cabeceras) con Set-Cookie de borrado [EDGE-024-010]', async () => {
    api = await createIdentityApi();
    const good = ticketOf(await api.call('POST', '/api/auth/register', { body: BODY, contract: false }));
    const tampered = `${good.slice(0, -2)}${good.endsWith('AA') ? 'BB' : 'AA'}`;
    const swapped = good.replace('.1', '.2'); // cambia la expiración sin re-firmar
    const other = new RegistrationTicketCodec('ab'.repeat(32)).issue('00000000-0000-4000-8000-000000000001', Date.now());
    const attempts = [undefined, 'argos_reg_ticket=', tampered, swapped, `argos_reg_ticket=${other}`, 'argos_reg_ticket=basura', 'argos_reg_ticket=v1.a.b.c'];
    const responses = [];
    for (const attempt of attempts) responses.push(await status(api, attempt === undefined ? undefined : attempt));
    for (const r of responses) {
      expect(r.status).toBe(404);
      expect(r.text).toBe(responses[0]!.text);
      expect(r.headers['cache-control']).toBe('no-store');
      expect(r.headers['content-type']).toBe(responses[0]!.headers['content-type']);
      const del = cookies(r).find((c) => c.startsWith('argos_reg_ticket='))!;
      expect(del).toMatch(/Max-Age=0/);
      expect(del).toContain('Path=/api/auth/registration-status');
      expect(del).toMatch(/HttpOnly/);
    }
  });

  it('un ticket vigente de una cuenta eliminada responde el mismo 404 (la cuenta ya no existe)', async () => {
    api = await createIdentityApi();
    const cookie = ticketOf(await api.call('POST', '/api/auth/register', { body: BODY, contract: false }));
    const absent = await status(api);
    api.db.prepare('PRAGMA foreign_keys = OFF').run();
    api.db.prepare('DELETE FROM users WHERE username = ?').run(BODY.username);
    const r = await status(api, cookie);
    expect([r.status, r.text]).toEqual([404, absent.text]);
  });

  it('un ticket vencido (14 días) responde 404; el códec comprueba firma, versión y vigencia', () => {
    const codec = new RegistrationTicketCodec(DEVELOPMENT_AUDIT_HMAC_SECRET);
    const now = Date.parse('2026-12-14T10:00:00Z');
    const value = codec.issue('user-1', now);
    expect(codec.verify(value, now + 13 * 86_400_000)).toEqual({ userId: 'user-1', issuedAtMs: Math.floor(now / 1000) * 1000 });
    expect(codec.verify(value, now + 14 * 86_400_000 + 1000)).toBeNull();
    expect(codec.verify(undefined, now)).toBeNull();
    expect(codec.verify(`${value}x`, now)).toBeNull();
    expect(new RegistrationTicketCodec('ab'.repeat(32)).verify(value, now)).toBeNull();
  });

  it('el 429 por IP lleva Retry-After y no-store', async () => {
    api = await createIdentityApi();
    let last = await status(api);
    for (let i = 0; i < 70 && last.status !== 429; i += 1) last = await status(api);
    expect(last.status).toBe(429);
    expect(Number(last.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(last.headers['cache-control']).toBe('no-store');
  });
});
