import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS } from '../../../src/domain/platform/admin-parameter-catalog.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ANA, BRUNO, USERNAMES } from '../../fixtures/identity-fixtures.ts';
import { createIdentityApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3630 (023, Bloque F, [GH:#76]): parametros de /admin para invitaciones por correo (tope por persona, limitador por IP, vigencia e interruptor de pausa), leidos en caliente de las filas.
 * REQ-INV23-009, INV-CFG9-003.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};
async function setup(): Promise<{ a: Api; sender: MemoryEmailSender; cookie: string }> {
  const sender = new MemoryEmailSender();
  api = await createIdentityApi({ email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  return { a: api, sender, cookie: await api.login(USERNAMES[ANA]!) };
}
const send = (a: Api, cookie: string, email: string, ip?: string) => a.call('POST', '/api/invitations/email', { cookie, body: { email }, contract: false, ...(ip === undefined ? {} : { ip }) });

describe('T3630 catalogo [REQ-INV23-009]', () => {
  it('REQ-INV23-009: las cuatro claves estan al final del catalogo cerrado, escribibles y con sus defectos', () => {
    expect(ADMIN_PARAMETER_KEYS.slice(-14, -10)).toEqual(['invitations.email.ttl_days', 'invitations.email.max_active_per_user', 'invitations.email.ip_limit_per_hour', 'email.sending_paused']);
    const spec = (k: (typeof ADMIN_PARAMETER_KEYS)[number]) => ADMIN_PARAMETER_CATALOG[k];
    expect([spec('invitations.email.ttl_days').defaultValue, spec('invitations.email.max_active_per_user').defaultValue, spec('invitations.email.ip_limit_per_hour').defaultValue, spec('email.sending_paused').defaultValue]).toEqual(['7', '10', '20', 'false']);
    expect(spec('email.sending_paused').isCanonical('true')).toBe(true);
    expect(spec('invitations.email.max_active_per_user').isCanonical('0')).toBe(false);
    expect(spec('invitations.email.max_active_per_user').isCanonical('101')).toBe(false);
  });
});

describe('T3630 interruptor de pausa [REQ-INV23-009]', () => {
  it('con la pausa activa el invitador recibe 503 ERR-INV23-SENDING-PAUSED y no se escribe ni envia nada; al apagarla vuelve a funcionar', async () => {
    const { a, sender, cookie } = await setup();
    setParam(a, 'email.sending_paused', 'true');
    expect(problemOf(await send(a, cookie, 'lucia@ejemplo.com'))).toEqual({ status: 503, code: 'ERR-INV23-SENDING-PAUSED' });
    expect(a.db.prepare('SELECT count(*) FROM email_invitations').pluck().get()).toBe(0);
    setParam(a, 'email.sending_paused', 'false');
    expect((await send(a, cookie, 'lucia@ejemplo.com')).status).toBe(202);
    await flush();
    expect(sender.sent).toHaveLength(1);
  });

  it('la pausa no rompe los flujos que ya responden 202 neutro (invitar a un Tipi o co-propiedad se mantienen) ni deja filas', async () => {
    const { a, cookie } = await setup();
    setParam(a, 'email.sending_paused', 'true');
    const household = a.db.prepare('SELECT id FROM households LIMIT 1').pluck().get() as string;
    expect((await a.call('POST', `/api/households/${household}/invitations`, { cookie, body: { email: 'lucia@ejemplo.com', role: 'READER' }, contract: false })).status).toBe(202);
    expect(a.db.prepare('SELECT count(*) FROM email_invitations').pluck().get()).toBe(0);
  });
});

describe('T3630 tope por persona y limitador por IP editables [REQ-INV23-009]', () => {
  it('el tope por persona sale de la fila (2) y el ilegible vuelve al defecto', async () => {
    const { a, cookie } = await setup();
    setParam(a, 'invitations.email.max_active_per_user', '2');
    expect((await send(a, cookie, 'uno@ejemplo.com')).status).toBe(202);
    expect((await send(a, cookie, 'dos@ejemplo.com')).status).toBe(202);
    expect(problemOf(await send(a, cookie, 'tres@ejemplo.com'))).toEqual({ status: 429, code: 'ERR-INV23-LIMIT-REACHED' });
    setParam(a, 'invitations.email.max_active_per_user', 'abc');
    expect((await send(a, cookie, 'tres@ejemplo.com')).status).toBe(202);
  });

  it('el limitador por IP corta con 429 ERR-RATE-LIMITED y Retry-After al pasar el tope por hora; otra IP no se afecta', async () => {
    const { a, cookie } = await setup();
    setParam(a, 'invitations.email.ip_limit_per_hour', '2');
    const other = await a.login(USERNAMES[BRUNO]!);
    expect((await send(a, cookie, 'uno@ejemplo.com', '203.0.113.7')).status).toBe(202);
    expect((await send(a, other, 'dos@ejemplo.com', '203.0.113.7')).status).toBe(202);
    const blocked = await send(a, cookie, 'tres@ejemplo.com', '203.0.113.7');
    expect(problemOf(blocked)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect((await send(a, cookie, 'tres@ejemplo.com', '203.0.113.8')).status).toBe(202);
  });

  it('la vigencia sale de la fila: 3 dias', async () => {
    const { a, cookie } = await setup();
    setParam(a, 'invitations.email.ttl_days', '3');
    await send(a, cookie, 'uno@ejemplo.com');
    const row = a.db.prepare('SELECT created_at AS c, expires_at AS e FROM email_invitations').get() as { c: string; e: string };
    expect((Date.parse(row.e) - Date.parse(row.c)) / 86_400_000).toBe(3);
  });
});
