import { afterEach, describe, expect, it } from 'vitest';
import { buildInvitationEmail } from '../../../src/domain/invitations/email-invitation-template.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ADMIN_EMAIL, ADMIN_EMAIL_2, adminKit, adminLogin } from '../../fixtures/admin-fixtures.ts';
import { ANA, REFERENCE_NOW, REFERENCE_TODAY, USERNAMES } from '../../fixtures/identity-fixtures.ts';
import { createApi, createIdentityApi, problemOf, type Api } from './api-harness.ts';

/** Correcciones de /lock y /trinity tras T3634/T3635 (023, Bloque F): H-01, H-02, H-07, H-10 y T-3. REQ-INV23-005, REQ-INV23-009, REQ-AUT23-010, REQ-INV23-004. */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const later = (a: Api, seconds: number): void => a.clock.setClock(REFERENCE_TODAY, new Date(Date.parse(REFERENCE_NOW) + seconds * 1000).toISOString());
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};
async function setup(): Promise<{ a: Api; sender: MemoryEmailSender; cookie: string }> {
  const sender = new MemoryEmailSender();
  api = await createIdentityApi({ email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  return { a: api, sender, cookie: await api.login(USERNAMES[ANA]!) };
}
const send = (a: Api, cookie: string, email: string) => a.call('POST', '/api/invitations/email', { cookie, body: { email }, contract: false });
const resend = (a: Api, cookie: string, id: string, email: string) => a.call('POST', `/api/invitations/email/${id}/resend`, { cookie, body: { email }, contract: false });
const idsOf = (a: Api): string[] => a.db.prepare('SELECT id FROM email_invitations ORDER BY created_at, id').pluck().all() as string[];

describe('H-01 reenviar no resucita vencidas y respeta el tope [REQ-INV23-005, REQ-INV23-009]', () => {
  it('una invitacion vencida no se reenvia: el mismo 404 y su fila no cambia', async () => {
    const { a, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    a.db.prepare("UPDATE email_invitations SET expires_at = '2026-01-01T00:00:00.000Z'").run();
    const before = JSON.stringify(a.db.prepare('SELECT * FROM email_invitations').all());
    expect(problemOf(await resend(a, cookie, idsOf(a)[0]!, 'lucia@ejemplo.com'))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    expect(JSON.stringify(a.db.prepare('SELECT * FROM email_invitations').all())).toBe(before);
  });

  it.each([
    ['tope - 1 activas', 1, 202],
    ['tope activas (la propia incluida)', 2, 202],
    ['tope + 1 activas (el tope se bajo en /admin)', 3, 429],
  ])('tope de activas = 2 con %s: reenviar responde %i', async (_name, activeRows, expected) => {
    const { a, cookie } = await setup();
    for (let n = 0; n < activeRows; n += 1) expect((await send(a, cookie, `persona${n}@ejemplo.com`)).status).toBe(202);
    setParam(a, 'invitations.email.max_active_per_user', '2');
    later(a, 61);
    const response = await resend(a, cookie, idsOf(a)[0]!, 'persona0@ejemplo.com');
    expect(response.status).toBe(expected);
    if (expected === 429) expect(problemOf(response)).toEqual({ status: 429, code: 'ERR-INV23-LIMIT-REACHED' });
  });
});

describe('H-07 la pausa se reevalua al enviar [REQ-INV23-009]', () => {
  it('si /admin pausa despues de aceptar la peticion y antes de salir el correo, no sale', async () => {
    const { a, sender, cookie } = await setup();
    const deferred: Array<() => Promise<void>> = [];
    (a.deps as { emitAfterResponse?: (task: () => Promise<void>) => void }).emitAfterResponse = (task) => void deferred.push(task);
    expect((await send(a, cookie, 'lucia@ejemplo.com')).status).toBe(202);
    setParam(a, 'email.sending_paused', 'true');
    for (const task of deferred) await task();
    expect(sender.sent).toHaveLength(0);
  });
  it('sin pausa el envio diferido sale', async () => {
    const { a, sender, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    await flush();
    expect(sender.sent).toHaveLength(1);
  });
});

describe('H-02 verificacion exigida sin envio disponible: falla cerrado [REQ-AUT23-010]', () => {
  it('no se emite token y la aprobacion responde 409 ERR-AUTH23-EMAIL-NOT-VERIFIED hasta que no haya forma de verificar', async () => {
    const kit = adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]);
    const a = await createApi(undefined, { admin: kit.admin }); // sin correo conectado
    api = a;
    setParam(a, 'email.verification_required', 'true');
    const { cookie } = await adminLogin(a);
    expect((await a.call('POST', '/api/auth/register', { body: { username: 'nueva.usuaria', displayName: 'Nueva', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'nueva@ejemplo.com', adultDeclaration: true, termsAccepted: true }, contract: false })).status).toBe(201);
    expect(a.db.prepare('SELECT count(*) FROM email_verification_tokens').pluck().get()).toBe(0);
    const id = a.db.prepare("SELECT id FROM users WHERE username = 'nueva.usuaria'").pluck().get() as string;
    expect(problemOf(await a.call('POST', `/api/admin/registrations/${id}/approve`, { cookie: cookie!, contract: false }))).toEqual({ status: 409, code: 'ERR-AUTH23-EMAIL-NOT-VERIFIED' });
    setParam(a, 'email.verification_required', 'false');
    expect((await a.call('POST', `/api/admin/registrations/${id}/approve`, { cookie: cookie!, contract: false })).status).toBe(200);
  });
});

describe('B-1 una cuenta sin correo no se bloquea [REQ-AUT23-010]', () => {
  it('con la verificacion exigida y sin envio, una cuenta PENDING sin correo se aprueba y una con correo no', async () => {
    const kit = adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]);
    const a = await createApi(undefined, { admin: kit.admin });
    api = a;
    setParam(a, 'email.verification_required', 'true');
    const { cookie } = await adminLogin(a);
    const now = a.clock.nowIsoTimestamp();
    const sinCorreo = '11111111-1111-4111-8111-111111111111';
    const conCorreo = '22222222-2222-4222-8222-222222222222';
    await a.deps.uow.runInTransaction(async (r) => {
      const base = { displayName: 'x', createdAt: now, preferredLanguage: 'es' as const, timezone: 'America/Bogota', passwordHash: 'argon2$fixture', accountStatus: 'PENDING' as const };
      await r.users.insert({ ...base, id: sinCorreo, username: 'sin.correo', email: null });
      await r.users.insert({ ...base, id: conCorreo, username: 'con.correo', email: 'con@ejemplo.com' });
    });
    expect(problemOf(await a.call('POST', `/api/admin/registrations/${conCorreo}/approve`, { cookie: cookie!, contract: false }))).toEqual({ status: 409, code: 'ERR-AUTH23-EMAIL-NOT-VERIFIED' });
    expect((await a.call('POST', `/api/admin/registrations/${sinCorreo}/approve`, { cookie: cookie!, contract: false })).status).toBe(200);
  });
});

describe('H-10 la purga no vacia los tokens de una cuenta PENDING [REQ-AUT23-010]', () => {
  it('un token vencido hace mas de 30 dias de una cuenta PENDING se conserva; el de una cuenta ACTIVE se borra', async () => {
    const { a } = await setup();
    const { purgeEmailInvitationRows } = await import('../../../src/application/use-cases/maintenance-use-cases.ts');
    const [pending, active] = a.db.prepare('SELECT id FROM users LIMIT 2').pluck().all() as string[];
    a.db.prepare("UPDATE users SET account_status = 'PENDING' WHERE id = ?").run(pending);
    const old = '2020-01-01T00:00:00.000Z';
    const insert = a.db.prepare('INSERT INTO email_verification_tokens (id, user_id, email_hash, token_hash, created_at, expires_at, consumed_at) VALUES (?, ?, ?, ?, ?, ?, NULL)');
    insert.run('tp', pending, 'a'.repeat(64), '1'.repeat(64), old, old);
    insert.run('ta', active, 'a'.repeat(64), '2'.repeat(64), old, old);
    await purgeEmailInvitationRows(a.deps);
    expect(a.db.prepare('SELECT id FROM email_verification_tokens').pluck().all()).toEqual(['tp']);
  });
});

describe('T-3 nombre del invitador sin bidireccionales ni ancho cero [REQ-INV23-004]', () => {
  it('se filtran RLO/LRI/ancho cero/BOM del nombre en asunto, texto y html', () => {
    const content = buildInvitationEmail({ inviterDisplayName: 'Ma‮re​nu⁦x﻿y', inviterUsername: 'u‏s', publicBaseUrl: 'https://tipi.pet', token: 't', ttlDays: 7 });
    expect(`${content.subject}${content.text}${content.html}`).not.toMatch(/[​-‏‪-‮⁠-⁤⁦-⁩﻿]/);
    expect(content.subject).toBe('Ma re nu x y te invita a unirte a Tipi');
  });
});

describe('T-2 enfriamiento y tope de reenvios por invitacion [REQ-INV23-009]', () => {
  it('frontera del enfriamiento: a 59 s 429 ERR-RATE-LIMITED con Retry-After, a 60 s exactos 202', async () => {
    const { a, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    const id = idsOf(a)[0]!;
    later(a, 59);
    const early = await resend(a, cookie, id, 'lucia@ejemplo.com');
    expect(problemOf(early)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(early.headers['retry-after'])).toBe(1);
    later(a, 60);
    expect((await resend(a, cookie, id, 'lucia@ejemplo.com')).status).toBe(202);
    // el enfriamiento corre desde el ultimo envio: justo despues vuelve a bloquear
    expect(problemOf(await resend(a, cookie, id, 'lucia@ejemplo.com'))).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
  });

  it('tope de 5 reenvios por invitacion: el 5.o pasa y el 6.o responde 429 ERR-INV23-LIMIT-REACHED', async () => {
    const { a, cookie } = await setup();
    await send(a, cookie, 'lucia@ejemplo.com');
    const id = idsOf(a)[0]!;
    let elapsed = 0;
    const statuses: number[] = [];
    for (let n = 0; n < 6; n += 1) {
      elapsed += 61;
      later(a, elapsed);
      statuses.push((await resend(a, cookie, id, 'lucia@ejemplo.com')).status);
    }
    expect(statuses).toEqual([202, 202, 202, 202, 202, 429]);
    expect(a.db.prepare('SELECT resend_count FROM email_invitations').pluck().get()).toBe(5);
  });
});
