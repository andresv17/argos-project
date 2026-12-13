import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ANA, BRUNO, REFERENCE_NOW, REFERENCE_TODAY, USERNAMES } from '../../fixtures/identity-fixtures.ts';
import { createIdentityApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3627 por HTTP sobre SQLite (023, Bloque F, [GH:#76]; contrato email-invitations 0.1.0 APPROVED): enviar, listar, reenviar (rota el token) y revocar con 202 neutro.
 * REQ-INV23-002, REQ-INV23-003, REQ-INV23-005, REQ-INV23-010, INV-023-003, INV-023-004, EDGE-023-001, EDGE-023-002.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

/** T-2: el enfriamiento de reenvio es de 60 s; las pruebas que reenvian avanzan el reloj fijo. */
const later = (a: Api, seconds: number): void => a.clock.setClock(REFERENCE_TODAY, new Date(Date.parse(REFERENCE_NOW) + seconds * 1000).toISOString());
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const tokenOf = (text: string): string => /register#invite=([A-Za-z0-9_-]+)/.exec(text)![1]!;

async function setup(): Promise<{ api: Api; sender: MemoryEmailSender; cookie: string }> {
  const sender = new MemoryEmailSender();
  api = await createIdentityApi({ email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  return { api, sender, cookie: await api.login(USERNAMES[ANA]!) };
}
const send = (a: Api, cookie: string, email: string) => a.call('POST', '/api/invitations/email', { cookie, body: { email }, contract: false });

describe('T3627 enviar con 202 neutro [REQ-INV23-002, INV-023-004, EDGE-023-001]', () => {
  it('EDGE-023-001, REQ-INV23-002: un correo nuevo y uno ya registrado reciben el mismo 202 y el mismo cuerpo; solo el nuevo recibe el correo', async () => {
    const { api: a, sender, cookie } = await setup();
    a.db.prepare('UPDATE users SET email = ? WHERE id = ?').run('bruno@ejemplo.com', BRUNO);
    const fresh = await send(a, cookie, 'Lucia@Ejemplo.com');
    const existing = await send(a, cookie, 'bruno@ejemplo.com');
    await flush();
    expect([fresh.status, existing.status]).toEqual([202, 202]);
    expect(fresh.json).toEqual(existing.json);
    expect(fresh.json).toEqual({ received: true });
    expect(sender.sent.map((m) => m.to)).toEqual(['lucia@ejemplo.com']);
    expect(sender.sent[0]!.subject).toContain('te invita a unirte a Tipi');
    expect(sender.sent[0]!.text).toContain('https://tipi.pet/register#invite=');
  });

  it('0.2.0: la base no guarda el correo ni el token en claro (solo cifrado) y la lista devuelve el correo completo al titular, sin codigo, token ni hashes', async () => {
    const { api: a, sender, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    const dump = JSON.stringify(a.db.prepare('SELECT * FROM email_invitations').all());
    expect(dump).not.toContain(token);
    expect(dump).not.toContain('lucia');
    const list = await a.call('GET', '/api/invitations/email', { cookie, contract: false });
    const items = (list.json as { items: { id: string; email: string; status: string; expiresAt: string }[] }).items;
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({ id: items[0]!.id, email: 'lucia@ejemplo.com', status: 'PENDING', expiresAt: items[0]!.expiresAt });
    expect(list.text).not.toContain(token);
  });

  it('el mismo correo vigente del mismo invitador no duplica fila ni correo', async () => {
    const { api: a, sender, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    expect((await send(a, cookie, 'LUCIA@ejemplo.com')).status).toBe(202);
    await flush();
    expect(sender.sent).toHaveLength(1);
    expect(a.db.prepare('SELECT count(*) FROM email_invitations').pluck().get()).toBe(1);
  });

  it('un fallo del proveedor no altera el 202', async () => {
    const { api: a, sender, cookie } = await setup();
    sender.failNext = true;
    expect((await send(a, cookie, 'lucia@ejemplo.com')).status).toBe(202);
    await flush();
    expect(sender.sent).toHaveLength(0);
  });

  it('422 con correo invalido o campo extra; 401 sin sesion; 503 sin correo configurado', async () => {
    const { api: a, cookie } = await setup();
    expect(problemOf(await send(a, cookie, 'sin-arroba'))).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect((await a.call('POST', '/api/invitations/email', { cookie, body: { email: 'a@b.co', otro: 1 }, contract: false })).status).toBe(422);
    expect((await a.call('POST', '/api/invitations/email', { body: { email: 'a@b.co' }, contract: false })).status).toBe(401);
    await a.close();
    api = await createIdentityApi();
    const c2 = await api.login(USERNAMES[ANA]!);
    expect(problemOf(await send(api, c2, 'lucia@ejemplo.com'))).toEqual({ status: 503, code: 'ERR-INV23-SENDING-PAUSED' });
  });

  it('el tope de invitaciones activas responde 429 ERR-INV23-LIMIT-REACHED', async () => {
    const { api: a, cookie } = await setup();
    for (let n = 0; n < 10; n += 1) expect((await send(a, cookie, `persona${n}@ejemplo.com`)).status).toBe(202);
    expect(problemOf(await send(a, cookie, 'otra@ejemplo.com'))).toEqual({ status: 429, code: 'ERR-INV23-LIMIT-REACHED' });
  });
});

describe('T3627 reenviar rota el token y revocar [REQ-INV23-003, REQ-INV23-005, EDGE-023-002]', () => {
  it('EDGE-023-002, REQ-INV23-003, REQ-INV23-005: reenviar con el correo correcto invalida el token anterior y entrega uno nuevo; con otro correo, 404 uniforme', async () => {
    const { api: a, sender, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    await flush();
    const first = tokenOf(sender.sent[0]!.text);
    const id = ((await a.call('GET', '/api/invitations/email', { cookie, contract: false })).json as { items: { id: string }[] }).items[0]!.id;
    expect(problemOf(await a.call('POST', `/api/invitations/email/${id}/resend`, { cookie, body: { email: 'otra@ejemplo.com' }, contract: false }))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    later(a, 61);
    expect((await a.call('POST', `/api/invitations/email/${id}/resend`, { cookie, body: { email: 'lucia@ejemplo.com' }, contract: false })).status).toBe(202);
    await flush();
    const second = tokenOf(sender.sent[1]!.text);
    expect(second).not.toBe(first);
    expect((await a.call('POST', '/api/invitations/email/validate', { body: { token: first }, contract: false })).status).toBe(404);
    const ok = await a.call('POST', '/api/invitations/email/validate', { body: { token: second }, contract: false });
    expect(ok.status).toBe(200);
    expect(ok.headers['cache-control']).toBe('no-store');
    expect(ok.json).toMatchObject({ inviter: { username: USERNAMES[ANA] } });
    expect(ok.text).not.toContain('lucia');
  });

  it('la invitacion de otra persona o inexistente es el mismo 404; revocar es 204 y luego 404; el token revocado no sirve', async () => {
    const { api: a, sender, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    const id = ((await a.call('GET', '/api/invitations/email', { cookie, contract: false })).json as { items: { id: string }[] }).items[0]!.id;
    const other = await a.login(USERNAMES[BRUNO]!);
    expect(problemOf(await a.call('DELETE', `/api/invitations/email/${id}`, { cookie: other, contract: false }))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    expect((await a.call('DELETE', `/api/invitations/email/${id}`, { cookie, contract: false })).status).toBe(204);
    expect((await a.call('DELETE', `/api/invitations/email/${id}`, { cookie, contract: false })).status).toBe(404);
    expect((await a.call('POST', '/api/invitations/email/validate', { body: { token }, contract: false })).status).toBe(404);
    expect(((await a.call('GET', '/api/invitations/email', { cookie, contract: false })).json as { items: unknown[] }).items).toHaveLength(0);
  });

  it('un token vencido, de forma invalida o ausente da el mismo 404 / 422', async () => {
    const { api: a, sender, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    await flush();
    const token = tokenOf(sender.sent[0]!.text);
    a.db.prepare("UPDATE email_invitations SET expires_at = '2026-01-01T00:00:00.000Z'").run();
    expect((await a.call('POST', '/api/invitations/email/validate', { body: { token }, contract: false })).status).toBe(404);
    expect((await a.call('POST', '/api/invitations/email/validate', { body: { token: 'basura' }, contract: false })).status).toBe(404);
    expect((await a.call('POST', '/api/invitations/email/validate', { body: {}, contract: false })).status).toBe(422);
  });
});
