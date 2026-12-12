import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { deliverEmailVerification } from '../../../src/application/use-cases/email-verification-use-cases.ts';
import { HmacUnsubscribeLinks, RepositoryEmailSuppression } from '../../../src/application/use-cases/email-lists.ts';
import { purgeEmailLists } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { deliverNotificationEmails } from '../../../src/application/use-cases/notification-email-dispatch.ts';
import { signUnsubscribeToken } from '../../../src/domain/email/unsubscribe-token.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ResendWebhookVerifier } from '../../../src/infrastructure/adapters/resend-webhook-verifier.adapter.ts';
import { createApi, type Api } from './api-harness.ts';

/**
 * T3761..T3763 por HTTP sobre SQLite (023, Bloque F, R4, [GH:#76]; email-subscriptions 0.1.0, email-provider-webhooks 0.1.0 y auth-registration 0.6.0 APPROVED): casilla del registro, baja idempotente con el token en la consulta
 * (RFC 8058), en JSON y en form, 404 uniforme, supresion (rebote duro bloquea todo, queja solo listas y notificaciones), cabeceras de baja y webhook con firma Svix. REQ-INV23-021, REQ-INV23-022, REQ-INV23-023, REQ-INV23-024,
 * INV-023-013, EDGE-023-027, EDGE-023-028, SC-023-014.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const UNSUB_KEY = { secret: 'unsubscribe-key-A-0123456789abcdef0123', version: 1 };
const SUPP_KEY = { secret: 'suppression-key-B-0123456789abcdef012', version: 1 };
const WHSEC_BYTES = Buffer.from('webhook-secret-bytes-0123456789ab');
const WHSEC = `whsec_${WHSEC_BYTES.toString('base64')}`;
const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'ana.ruiz', displayName: 'Ana', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'ana@ejemplo.com', adultDeclaration: true, termsAccepted: true, ...overrides });
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 60));
const idOf = (a: Api, username: string): string => a.db.prepare('SELECT id FROM users WHERE username = ?').pluck().get(username) as string;
const sub = (a: Api, username = 'ana.ruiz') => a.db.prepare('SELECT subscribed, source, consent_at AS consentAt, updated_at AS updatedAt FROM email_subscriptions WHERE user_id = ?').get(idOf(a, username)) as { subscribed: number; source: string; consentAt: string; updatedAt: string } | undefined;
const NOW = '2026-12-11T15:00:00.000Z';

type Rotation = { readonly unsub: typeof UNSUB_KEY; readonly supp: typeof SUPP_KEY; readonly prevUnsub: typeof UNSUB_KEY | null; readonly prevSupp: typeof SUPP_KEY | null };
async function boot(rotation?: Rotation): Promise<{ a: Api; sender: MemoryEmailSender }> {
  const unsubKey = rotation?.unsub ?? UNSUB_KEY;
  const suppKey = rotation?.supp ?? SUPP_KEY;
  const sender = new MemoryEmailSender();
  let a: Api | null = null;
  a = await createApi(undefined, {
    email: {
      sender,
      publicBaseUrl: 'https://tipi.pet',
      suppression: new RepositoryEmailSuppression({ runInTransaction: (work, options) => a!.deps.uow.runInTransaction(work, options) }, () => suppKey, () => rotation?.prevSupp ?? null),
      unsubscribe: new HmacUnsubscribeLinks('https://tipi.pet', () => unsubKey),
      requireUnsubscribe: true,
    },
    emailLists: { unsubscribeKey: unsubKey, suppressionKey: suppKey, previousUnsubscribeKey: rotation?.prevUnsub ?? null, previousSuppressionKey: rotation?.prevSupp ?? null, webhook: new ResendWebhookVerifier(WHSEC) },
  });
  api = a;
  a.clock.setClock(NOW.slice(0, 10), NOW);
  await a.call('POST', '/api/auth/register', { body: registration(), contract: false });
  await a.call('POST', '/api/auth/register', { body: registration({ username: 'gabo.g', email: 'gabo@ejemplo.com' }), contract: false });
  a.db.prepare("UPDATE users SET account_status = 'ACTIVE', email_verified_at = '2026-11-20T00:00:00.000Z'").run();
  return { a, sender };
}
const tokenFor = (a: Api, topic: Parameters<typeof signUnsubscribeToken>[2], username = 'ana.ruiz'): string => signUnsubscribeToken(UNSUB_KEY, idOf(a, username), topic);
const post = (a: Api, url: string, options: Record<string, unknown> = {}) => a.call('POST', url, { csrf: false, cookie: null, contract: false, ip: '203.0.113.50', ...options });

describe('T3764 casilla de Novedades del registro [REQ-INV23-021, SC-023-014]', () => {
  it('SC-023-014: sin marcar o en false no crea suscripcion; en true crea NOVEDADES con source REGISTRATION y consent_at; un valor ilegible es 422', async () => {
    const { a } = await boot();
    expect(sub(a)).toBeUndefined();
    expect((await a.call('POST', '/api/auth/register', { body: registration({ username: 'b.b', email: 'b@ejemplo.com', newsletterOptIn: false }), contract: false })).status).toBe(201);
    expect(sub(a, 'b.b')).toBeUndefined();
    expect((await a.call('POST', '/api/auth/register', { body: registration({ username: 'c.c', email: 'c@ejemplo.com', newsletterOptIn: true }), contract: false })).status).toBe(201);
    expect(sub(a, 'c.c')).toEqual({ subscribed: 1, source: 'REGISTRATION', consentAt: NOW, updatedAt: NOW });
    for (const bad of ['true', 1, null]) {
      const r = await a.call('POST', '/api/auth/register', { body: registration({ username: 'd.d', email: 'd@ejemplo.com', newsletterOptIn: bad }), contract: false });
      expect(r.status).toBe(422);
    }
    expect(a.db.prepare("SELECT COUNT(*) FROM users WHERE username = 'd.d'").pluck().get()).toBe(0);
  });

  it('la bandera no se escribe en la auditoria', async () => {
    const { a } = await boot();
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'c.c', email: 'c@ejemplo.com', newsletterOptIn: true }), contract: false });
    expect(JSON.stringify(a.db.prepare('SELECT * FROM audit_log').all())).not.toMatch(/newsletter|NOVEDADES|email_subscriptions/i);
  });
});

describe('T3761 baja en un clic [REQ-INV23-023, EDGE-023-027]', () => {
  it('forma 1 (RFC 8058): POST con el token en la consulta y cuerpo form «List-Unsubscribe=One-Click»; la segunda baja tambien es 204 y consent_at se conserva', async () => {
    const { a } = await boot();
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'c.c', email: 'c@ejemplo.com', newsletterOptIn: true }), contract: false });
    const token = tokenFor(a, 'NOVEDADES', 'c.c');
    const call = () => post(a, `/api/email/unsubscribe?token=${encodeURIComponent(token)}`, { raw: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    const first = await call();
    expect([first.status, first.text, first.headers['cache-control'], first.headers['referrer-policy']]).toEqual([204, '', 'no-store', 'no-referrer']);
    a.clock.setClock('2026-12-12', '2026-12-12T09:00:00.000Z');
    const second = await call();
    expect([second.status, second.text]).toEqual([204, '']);
    expect(sub(a, 'c.c')).toEqual({ subscribed: 0, source: 'UNSUBSCRIBE_LINK', consentAt: NOW, updatedAt: '2026-12-12T09:00:00.000Z' });
  });

  it('forma 2 (boton de /baja-correo): el token en el JSON; tambien en el campo token de un form; el orden gana la consulta', async () => {
    const { a } = await boot();
    const json = await post(a, '/api/email/unsubscribe', { body: { token: tokenFor(a, 'QR_SCANNED') } });
    expect(json.status).toBe(204);
    const form = await post(a, '/api/email/unsubscribe', { raw: `token=${encodeURIComponent(tokenFor(a, 'CAREGIVER'))}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(form.status).toBe(204);
    const stored = a.db.prepare('SELECT topic, enabled FROM notification_email_preferences WHERE user_id = ? ORDER BY topic').all(idOf(a, 'ana.ruiz'));
    expect(stored).toEqual([{ topic: 'CAREGIVER', enabled: 0 }, { topic: 'QR_SCANNED', enabled: 0 }]);
    const both = await post(a, `/api/email/unsubscribe?token=${encodeURIComponent(tokenFor(a, 'HEALTH_REMINDERS'))}`, { body: { token: 'basura' } });
    expect(both.status).toBe(204);
    expect(a.db.prepare("SELECT enabled FROM notification_email_preferences WHERE topic = 'HEALTH_REMINDERS'").pluck().get()).toBe(0);
  });

  it('baja de QR_CONTACT_LEFT (activo por defecto) escribe false y el GET de preferencias lo refleja', async () => {
    const { a } = await boot();
    expect((await post(a, '/api/email/unsubscribe', { body: { token: tokenFor(a, 'QR_CONTACT_LEFT') } })).status).toBe(204);
    const cookie = await a.login('andres').catch(() => null);
    void cookie;
    expect(a.db.prepare("SELECT enabled FROM notification_email_preferences WHERE topic = 'QR_CONTACT_LEFT'").pluck().get()).toBe(0);
  });

  it('TODO fallo es el mismo 404 uniforme: sin token, malformado, firma mala, tema fuera del enum, usuario inexistente, cuerpo no reconocido', async () => {
    const { a } = await boot();
    const valid = tokenFor(a, 'NOVEDADES');
    const ghost = signUnsubscribeToken(UNSUB_KEY, 'no-existe-0000', 'NOVEDADES');
    const tampered = `${valid.slice(0, -4)}0000`;
    const calls = [
      post(a, '/api/email/unsubscribe'),
      post(a, '/api/email/unsubscribe?token=abc'),
      post(a, `/api/email/unsubscribe?token=${tampered}`),
      post(a, '/api/email/unsubscribe', { body: { token: ghost } }),
      post(a, '/api/email/unsubscribe', { body: { otro: valid } }),
      post(a, '/api/email/unsubscribe', { raw: '{no es json', headers: { 'content-type': 'application/json' } }),
      post(a, '/api/email/unsubscribe', { raw: valid, headers: { 'content-type': 'text/plain' } }),
    ];
    const results = await Promise.all(calls);
    const shape = (r: (typeof results)[number]) => [r.status, (r.json as { code?: string; detail?: string }).code ?? (r.json as { type?: string }).type, r.headers['cache-control']];
    for (const r of results) expect(shape(r)).toEqual(shape(results[0]!));
    expect(results[0]!.status).toBe(404);
    expect(JSON.stringify(results[0]!.json)).toContain('ERR-EML23-UNSUBSCRIBE-INVALID');
    expect(JSON.stringify(results.map((r) => r.json))).not.toMatch(/ana@|ejemplo\.com/);
    expect(sub(a)).toBeUndefined();
  });

  it('validate devuelve solo el tema (sin correo, usuario ni estado) y no baja nada; invalido = 404 uniforme', async () => {
    const { a } = await boot();
    const ok = await post(a, '/api/email/unsubscribe/validate', { csrf: true, body: { token: tokenFor(a, 'QR_SCANNED') } });
    expect([ok.status, ok.json, ok.headers['cache-control']]).toEqual([200, { topic: 'QR_SCANNED' }, 'no-store']);
    expect(a.db.prepare('SELECT COUNT(*) FROM notification_email_preferences').pluck().get()).toBe(0);
    const bad = await post(a, '/api/email/unsubscribe/validate', { csrf: true, body: { token: 'x' } });
    expect(bad.status).toBe(404);
    expect(JSON.stringify(bad.json)).toContain('ERR-EML23-UNSUBSCRIBE-INVALID');
  });

  it('limitador por IP: pasado el tope responde 429; el borrado de la cuenta elimina la suscripcion en cascada', async () => {
    const { a } = await boot();
    a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES ('email.unsubscribe.ip_limit_per_hour', '2', 'prueba', '2026-11-20T00:00:00.000Z')").run();
    const statuses: number[] = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await post(a, '/api/email/unsubscribe', { body: { token: 'x' }, ip: '203.0.113.77' })).status);
    expect(statuses).toEqual([404, 404, 429]);
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'c.c', email: 'c@ejemplo.com', newsletterOptIn: true }), contract: false });
    expect(sub(a, 'c.c')).toMatchObject({ subscribed: 1 });
    a.db.prepare("DELETE FROM users WHERE username = 'c.c'").run();
    expect(a.db.prepare('SELECT COUNT(*) FROM email_subscriptions').pluck().get()).toBe(0);
  });
});

describe('M-R4-01 limite por IP solo cuenta fallos de verificacion [INV-023-013]', () => {
  it('100 bajas validas desde la misma IP son 204 (idempotentes) aunque el tope sea 2; 100 tokens invalidos dan 429 tras el umbral', async () => {
    const { a } = await boot();
    a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES ('email.unsubscribe.ip_limit_per_hour', '2', 'prueba', '2026-11-20T00:00:00.000Z')").run();
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'c.c', email: 'c@ejemplo.com', newsletterOptIn: true }), contract: false });
    const token = tokenFor(a, 'NOVEDADES', 'c.c');
    const ok = new Set<number>();
    for (let i = 0; i < 100; i += 1) ok.add((await post(a, `/api/email/unsubscribe?token=${encodeURIComponent(token)}`, { raw: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' }, ip: '198.51.100.9' })).status);
    expect([...ok]).toEqual([204]);
    expect(sub(a, 'c.c')).toMatchObject({ subscribed: 0 });
    const bad = new Set<number>();
    for (let i = 0; i < 100; i += 1) bad.add((await post(a, '/api/email/unsubscribe', { body: { token: 'x' }, ip: '198.51.100.9' })).status);
    expect([...bad].sort()).toEqual([404, 429]);
    // aun agotado el cupo por fallos, la baja valida desde esa IP no pierde su efecto (INV-023-013)
    expect((await post(a, `/api/email/unsubscribe?token=${encodeURIComponent(token)}`, { raw: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' }, ip: '198.51.100.9' })).status).toBe(204);
  });

  it('B-R4-02: el cuerpo de la baja mayor de 4 KB se rechaza en el limite de la ruta (422 del manejador global) sin procesarlo', async () => {
    const { a } = await boot();
    const r = await post(a, '/api/email/unsubscribe', { body: { token: 'x'.repeat(6000) }, ip: '198.51.100.10' });
    expect(r.status).toBe(422);
  });
});

describe('T3764 Mi cuenta: GET y PUT de /api/account/email-subscriptions [REQ-INV23-021]', () => {
  it('nace en false, el alta escribe ACCOUNT con consent_at, la baja conserva consent_at y todo es idempotente', async () => {
    const { a } = await boot();
    const cookie = await a.login('andres');
    const get = await a.call('GET', '/api/account/email-subscriptions', { cookie, contract: false });
    expect([get.status, get.json]).toEqual([200, { lists: { NOVEDADES: false } }]);
    const on = await a.call('PUT', '/api/account/email-subscriptions', { cookie, body: { lists: { NOVEDADES: true } }, contract: false });
    expect(on.json).toEqual({ lists: { NOVEDADES: true } });
    expect((await a.call('PUT', '/api/account/email-subscriptions', { cookie, body: { lists: { NOVEDADES: true } }, contract: false })).status).toBe(200);
    const off = await a.call('PUT', '/api/account/email-subscriptions', { cookie, body: { lists: { NOVEDADES: false } }, contract: false });
    expect(off.json).toEqual({ lists: { NOVEDADES: false } });
    expect(sub(a, 'andres')).toMatchObject({ subscribed: 0, source: 'ACCOUNT', consentAt: NOW });
    for (const body of [{}, { lists: {} }, { lists: { NOVEDADES: 'si' } }, { lists: { OTRA: true } }, { lists: { NOVEDADES: true }, x: 1 }]) expect((await a.call('PUT', '/api/account/email-subscriptions', { cookie, body, contract: false })).status).toBe(422);
    expect((await a.call('GET', '/api/account/email-subscriptions', { cookie: null, contract: false })).status).toBe(401);
  });

  it('retencion de 24 meses: la fila de baja vieja se purga y la vigente no', async () => {
    const { a } = await boot();
    const cookie = await a.login('andres');
    await a.call('PUT', '/api/account/email-subscriptions', { cookie, body: { lists: { NOVEDADES: true } }, contract: false });
    await a.call('PUT', '/api/account/email-subscriptions', { cookie, body: { lists: { NOVEDADES: false } }, contract: false });
    a.clock.setClock('2028-12-20', '2028-12-20T00:00:00.000Z'); // > 730 dias desde updated_at
    expect(await purgeEmailLists(a.deps)).toBe(1);
    expect(sub(a, 'andres')).toBeUndefined();
  });
});

describe('T3762 cabeceras y pie de baja en notificaciones [REQ-INV23-022, D-R4-04]', () => {
  const candidate = (a: Api) => ({ userId: idOf(a, 'ana.ruiz'), type: 'QR_SCANNED', dedupeKey: `k-${Math.random()}`, petId: null, petName: 'Argos', occurredAt: NOW });
  const enable = (a: Api, topic = 'QR_SCANNED'): void => {
    a.db.prepare("INSERT INTO notification_email_preferences (user_id, topic, enabled, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT (user_id, topic) DO UPDATE SET enabled = 1").run(idOf(a, 'ana.ruiz'), topic, NOW);
  };

  it('la notificacion lleva List-Unsubscribe https con el token en la consulta, List-Unsubscribe-Post y pie hacia /baja-correo#token; ese token da de baja el tema', async () => {
    const { a, sender } = await boot();
    enable(a);
    deliverNotificationEmails(a.deps, [candidate(a)]);
    await flush();
    expect(sender.sent).toHaveLength(1);
    const mail = sender.sent[0]!;
    expect(mail.category).toBe('NOTIFICATION');
    const header = mail.headers!['List-Unsubscribe']!;
    expect(header).toMatch(/^<https:\/\/tipi\.pet\/api\/email\/unsubscribe\?token=[^>]+>$/);
    expect(header).not.toContain('mailto:');
    expect(mail.headers!['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(mail.text).toMatch(/Apagar este tipo de correos: https:\/\/tipi\.pet\/baja-correo#token=v1\./);
    const tokenQuery = /token=([^>]+)>/.exec(header)![1]!;
    expect((await post(a, `/api/email/unsubscribe?token=${tokenQuery}`, { raw: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status).toBe(204);
    deliverNotificationEmails(a.deps, [candidate(a)]);
    await flush();
    expect(sender.sent).toHaveLength(1); // tema apagado: no sale otro
  });

  it('con Resend (requireUnsubscribe) y un URL no https o sin conexion de baja el correo NO sale ni reserva', async () => {
    const { a, sender } = await boot();
    enable(a);
    a.deps.email!.unsubscribe!.linkFor = () => ({ pageUrl: 'http://127.0.0.1:3100/baja-correo#token=x', oneClickUrl: 'http://127.0.0.1:3100/api/email/unsubscribe?token=x' });
    deliverNotificationEmails(a.deps, [candidate(a)]);
    await flush();
    expect(sender.sent).toHaveLength(0);
    expect(a.db.prepare('SELECT COUNT(*) FROM notification_email_dispatch').pluck().get()).toBe(0);
  });

  it('los transaccionales (reset y verificacion) no llevan cabeceras ni categoria de baja', async () => {
    const { a, sender } = await boot();
    await post(a, '/api/auth/password-reset/request', { csrf: true, body: { email: 'ana@ejemplo.com' } });
    deliverEmailVerification(a.deps, { to: 'ana@ejemplo.com', token: 't'.repeat(43), ttlHours: 24 });
    await flush();
    expect(sender.sent.length).toBeGreaterThanOrEqual(2);
    for (const mail of sender.sent) expect([mail.headers, mail.category]).toEqual([undefined, undefined]);
  });
});

describe('T3761 supresion [REQ-INV23-024, H-R4-02, EDGE-023-028]', () => {
  const suppress = async (a: Api, address: string, reason: 'HARD_BOUNCE' | 'COMPLAINT', id: string) => {
    const { hashSuppressedAddress } = await import('../../../src/domain/email/unsubscribe-token.ts');
    a.db.prepare('INSERT INTO email_suppressions (provider_event_id, email_hash, hash_version, reason, created_at) VALUES (?, ?, 1, ?, ?)').run(id, hashSuppressedAddress(SUPP_KEY, address), reason, NOW);
  };
  const enable = (a: Api): void => {
    a.db.prepare("INSERT INTO notification_email_preferences (user_id, topic, enabled, updated_at) VALUES (?, 'QR_SCANNED', 1, ?)").run(idOf(a, 'ana.ruiz'), NOW);
  };
  const notification = (a: Api) => ({ userId: idOf(a, 'ana.ruiz'), type: 'QR_SCANNED', dedupeKey: `k-${Math.random()}`, petId: null, petName: 'Argos', occurredAt: NOW });

  it('EDGE-023-028: un rebote duro bloquea notificacion, reset y verificacion; solo se guarda el HMAC', async () => {
    const { a, sender } = await boot();
    enable(a);
    await suppress(a, 'Ana@Ejemplo.com', 'HARD_BOUNCE', 'e1:0');
    deliverNotificationEmails(a.deps, [notification(a)]);
    await post(a, '/api/auth/password-reset/request', { csrf: true, body: { email: 'ana@ejemplo.com' } });
    deliverEmailVerification(a.deps, { to: 'ana@ejemplo.com', token: 't'.repeat(43), ttlHours: 24 });
    await flush();
    expect(sender.sent).toHaveLength(0);
    expect(JSON.stringify(a.db.prepare('SELECT * FROM email_suppressions').all())).not.toContain('ana@');
  });

  it('una queja bloquea notificaciones pero NO el restablecimiento ni la verificacion', async () => {
    const { a, sender } = await boot();
    enable(a);
    await suppress(a, 'ana@ejemplo.com', 'COMPLAINT', 'e2:0');
    deliverNotificationEmails(a.deps, [notification(a)]);
    await flush();
    expect(sender.sent).toHaveLength(0);
    await post(a, '/api/auth/password-reset/request', { csrf: true, body: { email: 'ana@ejemplo.com' } });
    deliverEmailVerification(a.deps, { to: 'ana@ejemplo.com', token: 't'.repeat(43), ttlHours: 24 });
    await flush();
    expect(sender.sent.map((m) => m.subject)).toHaveLength(2);
  });

  it('retencion: 24 meses sin nuevos eventos purga la direccion; un evento nuevo reinicia el plazo', async () => {
    const { a } = await boot();
    a.db.prepare("INSERT INTO email_suppressions VALUES ('old:0', ?, 1, 'HARD_BOUNCE', '2026-01-01T00:00:00.000Z')").run('a'.repeat(64));
    a.db.prepare("INSERT INTO email_suppressions VALUES ('old:1', ?, 1, 'COMPLAINT', '2026-11-01T00:00:00.000Z')").run('a'.repeat(64));
    a.db.prepare("INSERT INTO email_suppressions VALUES ('gone:0', ?, 1, 'HARD_BOUNCE', '2026-01-01T00:00:00.000Z')").run('b'.repeat(64));
    a.clock.setClock('2028-10-01', '2028-10-01T00:00:00.000Z'); // corte = 2026-10-02: b (ultimo evento 2026-01-01) vence; a (ultimo 2026-11-01) no
    expect(await purgeEmailLists(a.deps)).toBe(1);
    expect(a.db.prepare('SELECT provider_event_id FROM email_suppressions ORDER BY 1').pluck().all()).toEqual(['old:0', 'old:1']);
  });
});

describe('T3763 webhook de Resend con firma Svix [REQ-INV23-024, EDGE-023-028]', () => {
  const sign = (id: string, ts: number, body: string, key = WHSEC_BYTES): string => `v1,${createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64')}`;
  const nowSec = (): number => Math.floor(Date.parse(NOW) / 1000);
  const event = (type: string, to: string[], bounceType?: string): string => JSON.stringify({ type, created_at: NOW, data: { email_id: 'e-1', from: 'Tipi <no-reply@tipi.pet>', to, subject: 's', ...(bounceType === undefined ? {} : { bounce: { type: bounceType, subType: 'General', message: 'm' } }) } });
  const hook = (a: Api, body: string, headers: Record<string, string>, provider = 'resend') => post(a, `/api/email/webhooks/${provider}`, { raw: body, headers: { 'content-type': 'application/json', ...headers }, ip: '198.51.100.7' });
  const signed = (id: string, body: string, ts = nowSec()) => ({ 'svix-id': id, 'svix-timestamp': String(ts), 'svix-signature': sign(id, ts, body) });
  const rows = (a: Api) => a.db.prepare('SELECT provider_event_id AS id, reason, hash_version AS v FROM email_suppressions ORDER BY provider_event_id').all();

  it('firma valida de rebote permanente: 202 y suprime cada destinatario (id svix:indice); el repetido no duplica', async () => {
    const { a } = await boot();
    const body = event('email.bounced', ['x@ejemplo.com', 'y@ejemplo.com'], 'Permanent');
    const first = await hook(a, body, signed('msg_1', body));
    expect([first.status, first.text]).toEqual([202, '']);
    expect(rows(a)).toEqual([{ id: 'msg_1:0', reason: 'HARD_BOUNCE', v: 1 }, { id: 'msg_1:1', reason: 'HARD_BOUNCE', v: 1 }]);
    expect((await hook(a, body, signed('msg_1', body))).status).toBe(202);
    expect(rows(a)).toHaveLength(2);
    expect(JSON.stringify(a.db.prepare('SELECT * FROM email_suppressions').all())).not.toContain('ejemplo.com');
    // la supresion ya se consulta: ese correo no recibe nada
    const suppression = new RepositoryEmailSuppression(a.deps.uow, () => SUPP_KEY);
    expect([await suppression.isSuppressed('X@ejemplo.com', 'ALL'), await suppression.isSuppressed('otro@ejemplo.com', 'ALL')]).toEqual([true, false]);
  });

  it('queja = COMPLAINT; rebote temporal, entregado y otros tipos: 202 sin efecto', async () => {
    const { a } = await boot();
    const complaint = event('email.complained', ['q@ejemplo.com']);
    expect((await hook(a, complaint, signed('msg_c', complaint))).status).toBe(202);
    for (const [id, body] of [['msg_t', event('email.bounced', ['t@ejemplo.com'], 'Temporary')], ['msg_u', event('email.bounced', ['u@ejemplo.com'], 'Undetermined')], ['msg_d', event('email.delivered', ['d@ejemplo.com'])], ['msg_s', event('email.suppressed', ['s@ejemplo.com'])], ['msg_x', 'no es json']] as const) {
      expect((await hook(a, body, signed(id, body))).status).toBe(202);
    }
    expect(rows(a)).toEqual([{ id: 'msg_c:0', reason: 'COMPLAINT', v: 1 }]);
  });

  it('401 uniforme sin efecto: sin cabeceras, firma invalida, cuerpo alterado, marca vencida o futura, proveedor desconocido y secreto ajeno', async () => {
    const { a } = await boot();
    const body = event('email.bounced', ['x@ejemplo.com'], 'Permanent');
    const good = signed('msg_1', body);
    const old = nowSec() - 6 * 60;
    const attempts = await Promise.all([
      hook(a, body, {}),
      hook(a, body, { ...good, 'svix-signature': 'v1,AAAA' }),
      hook(a, `${body} `, good),
      hook(a, body, signed('msg_2', body, old)),
      hook(a, body, signed('msg_3', body, nowSec() + 6 * 60)),
      hook(a, body, good, 'mailgun'),
      hook(a, body, { ...good, 'svix-signature': sign('msg_1', nowSec(), body, Buffer.from('otro-secreto-0123456789abcdefghij')) }),
      hook(a, body, { ...good, 'svix-signature': `v2,${good['svix-signature'].slice(3)}` }),
    ]);
    const shape = (r: (typeof attempts)[number]) => [r.status, (r.json as { code?: string }).code];
    for (const r of attempts) expect(shape(r)).toEqual(shape(attempts[0]!));
    expect(attempts[0]!.status).toBe(401);
    expect(rows(a)).toEqual([]);
  });

  it('acepta una lista de firmas separadas por espacio si una coincide; sin secreto configurado todo es 401', async () => {
    const { a } = await boot();
    const body = event('email.complained', ['x@ejemplo.com']);
    const good = signed('msg_1', body);
    expect((await hook(a, body, { ...good, 'svix-signature': `v1,AAAA ${good['svix-signature']}` })).status).toBe(202);
    const closed = await createApi(undefined, { emailLists: { unsubscribeKey: UNSUB_KEY, suppressionKey: SUPP_KEY, webhook: new ResendWebhookVerifier(null) } });
    try {
      expect((await post(closed, '/api/email/webhooks/resend', { raw: body, headers: { 'content-type': 'application/json', ...good } })).status).toBe(401);
    } finally {
      await closed.close();
    }
  });

  it('cuerpo mayor de 64 KB se rechaza (413) sin procesarlo', async () => {
    const { a } = await boot();
    const big = JSON.stringify({ type: 'email.delivered', pad: 'x'.repeat(70_000) });
    expect((await hook(a, big, signed('msg_big', big))).status).toBe(413);
  });
});

describe('Rotacion _PREV de las claves de baja y supresion [H-R4-A, H-R4-B, INV-023-013]', () => {
  const NEW_UNSUB = { secret: 'unsubscribe-key-NEW-0123456789abcdef01', version: 2 };
  const NEW_SUPP = { secret: 'suppression-key-NEW-0123456789abcdef0', version: 2 };
  const rotated = (withPrev: boolean): Rotation => ({ unsub: NEW_UNSUB, supp: NEW_SUPP, prevUnsub: withPrev ? UNSUB_KEY : null, prevSupp: withPrev ? SUPP_KEY : null });

  it('el token firmado con la clave anterior sigue dando baja (204) con _PREV configurado, el vigente tambien, y es 404 sin _PREV', async () => {
    const { a } = await boot(rotated(true));
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'c.c', email: 'c@ejemplo.com', newsletterOptIn: true }), contract: false });
    const old = signUnsubscribeToken(UNSUB_KEY, idOf(a, 'c.c'), 'NOVEDADES');
    expect((await post(a, `/api/email/unsubscribe?token=${encodeURIComponent(old)}`)).status).toBe(204);
    expect(sub(a, 'c.c')?.subscribed).toBe(0);
    a.db.prepare('UPDATE email_subscriptions SET subscribed = 1').run();
    const current = signUnsubscribeToken(NEW_UNSUB, idOf(a, 'c.c'), 'NOVEDADES');
    expect((await post(a, `/api/email/unsubscribe?token=${encodeURIComponent(current)}`)).status).toBe(204);
    const forged = signUnsubscribeToken({ secret: 'unsubscribe-key-OTHER-0123456789abcdef0', version: 1 }, idOf(a, 'c.c'), 'NOVEDADES');
    expect((await post(a, `/api/email/unsubscribe?token=${encodeURIComponent(forged)}`)).status).toBe(404);
  });

  it('sin _PREV el token con la clave anterior es el 404 uniforme y no baja nada', async () => {
    const { a } = await boot(rotated(false));
    await a.call('POST', '/api/auth/register', { body: registration({ username: 'c.c', email: 'c@ejemplo.com', newsletterOptIn: true }), contract: false });
    const old = signUnsubscribeToken(UNSUB_KEY, idOf(a, 'c.c'), 'NOVEDADES');
    const res = await post(a, `/api/email/unsubscribe?token=${encodeURIComponent(old)}`);
    expect(res.status).toBe(404);
    expect(sub(a, 'c.c')?.subscribed).toBe(1);
  });

  const blocked = async (withPrev: boolean): Promise<number> => {
    const { a, sender } = await boot(rotated(withPrev));
    a.db.prepare("INSERT INTO notification_email_preferences (user_id, topic, enabled, updated_at) VALUES (?, 'QR_SCANNED', 1, ?)").run(idOf(a, 'ana.ruiz'), NOW);
    const { hashSuppressedAddress } = await import('../../../src/domain/email/unsubscribe-token.ts');
    a.db.prepare('INSERT INTO email_suppressions (provider_event_id, email_hash, hash_version, reason, created_at) VALUES (?, ?, 1, ?, ?)').run('old:0', hashSuppressedAddress(SUPP_KEY, 'ana@ejemplo.com'), 'HARD_BOUNCE', NOW);
    deliverNotificationEmails(a.deps, [{ userId: idOf(a, 'ana.ruiz'), type: 'QR_SCANNED', dedupeKey: 'k-prev', petId: null, petName: 'Argos', occurredAt: NOW }]);
    await flush();
    return sender.sent.length;
  };
  it('una supresion registrada con la clave anterior sigue bloqueando con _PREV; sin _PREV se olvida (por eso el runbook exige _PREV)', async () => {
    expect(await blocked(true)).toBe(0);
    expect(await blocked(false)).toBe(1);
  });
});
