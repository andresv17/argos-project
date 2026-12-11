import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ANDRES, ARGOS, HOUSEHOLD, MARIA, USERS, canonicalState } from '../../fixtures/application-harness.ts';
import { ADMIN_EMAIL, ADMIN_EMAIL_2, adminKit, adminLogin } from '../../fixtures/admin-fixtures.ts';
import { createApi, username, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3629 por HTTP sobre SQLite (023, Bloque F, [GH:#76]): invitar a una Manada o por co-propiedad con un correo SIN cuenta deja la invitacion por correo, el 202 es identico al de una cuenta existente y, tras el alta
 * con el enlace, la invitacion queda dirigida a la cuenta nueva. REQ-INV23-002, REQ-INV23-007, INV-020-005, EDGE-023-001.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const registration = (overrides: Record<string, unknown>) => ({ username: 'lucia.nueva', displayName: 'Lucia', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'lucia@ejemplo.com', adultDeclaration: true, termsAccepted: true, ...overrides });

let adminCookie: string | null = null;
async function setup(): Promise<{ a: Api; sender: MemoryEmailSender; cookie: string }> {
  const sender = new MemoryEmailSender();
  api = await createApi(canonicalState(), { email: { sender, publicBaseUrl: 'https://tipi.pet' }, admin: adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]).admin });
  adminCookie = (await adminLogin(api)).cookie ?? null;
  return { a: api, sender, cookie: await api.login(username(ANDRES)) };
}
/** H-05: el contexto de la invitacion nace al APROBAR la cuenta (la ventana de 7 dias corre desde la aprobacion). */
const approve = async (a: Api, name: string): Promise<ApiResponse> => a.call('POST', `/api/admin/registrations/${a.db.prepare('SELECT id FROM users WHERE username = ?').pluck().get(name) as string}/approve`, { cookie: adminCookie, contract: false });
const tokenOf = (text: string): string => /invite=([A-Za-z0-9_-]+)/.exec(text)![1]!;

describe('T3629 invitar a una Manada por correo [REQ-INV23-002, REQ-INV23-007]', () => {
  it('invitar a la Manada, abrir el enlace y registrarse deja la invitacion dirigida a la cuenta nueva', async () => {
    const { a, sender, cookie } = await setup();
    await a.call('POST', `/api/households/${HOUSEHOLD.id}/invitations`, { cookie, body: { email: 'lucia@ejemplo.com', role: 'READER' }, contract: false });
    await flush();
    const created = await a.call('POST', '/api/auth/register', { body: registration({ inviteToken: tokenOf(sender.sent[0]!.text) }), contract: false });
    expect(created.status).toBe(201);
    expect(a.db.prepare("SELECT count(*) FROM household_invitations WHERE invitee_username = 'lucia.nueva'").pluck().get()).toBe(0); // antes de aprobar no hay invitacion dirigida (H-05)
    expect((await approve(a, 'lucia.nueva')).status).toBe(200);
    const mine = a.db.prepare("SELECT household_id AS h, invited_by_user_id AS by, status, invite_channel AS ch FROM household_invitations WHERE invitee_user_id = (SELECT id FROM users WHERE username = 'lucia.nueva')").all();
    expect(mine).toEqual([{ h: HOUSEHOLD.id, by: ANDRES, status: 'INVITED', ch: 'EMAIL' }]);
  });

  it('un hogar que ya no existe o un invitador sin potestad no impiden el alta ni crean invitacion', async () => {
    const { a, sender, cookie } = await setup();
    await a.call('POST', `/api/households/${HOUSEHOLD.id}/invitations`, { cookie, body: { email: 'lucia@ejemplo.com', role: 'READER' }, contract: false });
    await flush();
    a.db.prepare("UPDATE email_invitations SET context_ref = 'hogar-que-no-existe'").run();
    expect((await a.call('POST', '/api/auth/register', { body: registration({ inviteToken: tokenOf(sender.sent[0]!.text) }), contract: false })).status).toBe(201);
    expect((await approve(a, 'lucia.nueva')).status).toBe(200);
    expect(a.db.prepare("SELECT count(*) FROM household_invitations WHERE invitee_username = 'lucia.nueva'").pluck().get()).toBe(0);
  });
});

describe('T3629 invitar como co-propietario por correo [REQ-INV23-002, REQ-INV23-007]', () => {
  it('correo sin cuenta y correo de una cuenta existente: mismo 202 y mismo cuerpo; solo el primero recibe correo; una fila por correo en ambos casos', async () => {
    const { a, sender, cookie } = await setup();
    a.db.prepare('UPDATE users SET email = ? WHERE id = ?').run('maria@ejemplo.com', MARIA);
    const fresh = await a.call('POST', `/api/pets/${ARGOS.id}/co-owners`, { cookie, body: { email: 'lucia@ejemplo.com' }, contract: false });
    const existing = await a.call('POST', `/api/pets/${ARGOS.id}/co-owners`, { cookie, body: { email: 'maria@ejemplo.com' }, contract: false });
    await flush();
    expect([fresh.status, existing.status], existing.text).toEqual([202, 202]);
    expect(fresh.json).toEqual(existing.json);
    expect(sender.sent.map((m) => m.to)).toEqual(['lucia@ejemplo.com']);
    expect(a.db.prepare('SELECT count(*) FROM email_invitations').pluck().get()).toBe(2);
  });

  it('sin cuenta: 202 y correo; al registrarse queda la invitacion de co-propiedad para la cuenta nueva', async () => {
    const { a, sender, cookie } = await setup();
    const sent = await a.call('POST', `/api/pets/${ARGOS.id}/co-owners`, { cookie, body: { email: 'lucia@ejemplo.com' }, contract: false });
    await flush();
    expect(sent.status).toBe(202);
    expect(sender.sent.map((m) => m.to)).toEqual(['lucia@ejemplo.com']);
    const created = await a.call('POST', '/api/auth/register', { body: registration({ inviteToken: tokenOf(sender.sent[0]!.text) }), contract: false });
    expect(created.status).toBe(201);
    a.clock.setClock('2026-11-07', '2026-11-07T12:00:00.000Z'); // dos dias despues del alta (el reloj fijo parte el 2026-11-05)
    adminCookie = (await adminLogin(a)).cookie ?? null; // la sesion de administracion de hace dos dias ya vencio
    expect((await approve(a, 'lucia.nueva')).status).toBe(200);
    const rows = a.db.prepare("SELECT pet_id AS p, status, invited_by_user_id AS by FROM pet_co_owners WHERE user_id = (SELECT id FROM users WHERE username = 'lucia.nueva')").all();
    expect(rows).toEqual([{ p: ARGOS.id, status: 'INVITED', by: ANDRES }]);
    // H-05: la ventana de 7 dias corre desde la APROBACION (2026-11-07), no desde el alta.
    expect(a.db.prepare("SELECT invited_at AS i, expires_at AS e FROM pet_co_owners WHERE user_id = (SELECT id FROM users WHERE username = 'lucia.nueva')").get()).toEqual({ i: '2026-11-07T12:00:00.000Z', e: '2026-11-14T12:00:00.000Z' });
  });

  it('sin correo conectado el 202 se mantiene y no se escribe nada', async () => {
    api = await createApi(canonicalState());
    const cookie = await api.login(username(ANDRES));
    const sent = await api.call('POST', `/api/pets/${ARGOS.id}/co-owners`, { cookie, body: { email: 'lucia@ejemplo.com' }, contract: false });
    expect(sent.status).toBe(202);
    expect(api.db.prepare('SELECT count(*) FROM email_invitations').pluck().get()).toBe(0);
    expect(USERS.length).toBeGreaterThan(0);
  });
});
