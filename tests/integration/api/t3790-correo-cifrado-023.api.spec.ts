import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { parse as parseYaml } from 'yaml';
import { afterEach, describe, expect, it } from 'vitest';
import { purgeEmailInvitationRows } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { AesGcmInviteEmailCipher } from '../../../src/infrastructure/adapters/aes-gcm-invite-email-cipher.adapter.ts';
import { ANA, BRUNO, REFERENCE_NOW, REFERENCE_TODAY, USERNAMES, identityState } from '../../fixtures/identity-fixtures.ts';
import { createApi, createIdentityApi, problemOf, type Api } from './api-harness.ts';

/**
 * Correo cifrado de las invitaciones pendientes por HTTP sobre SQLite (023 F, D23-27; email-invitations 0.2.0 APPROVED; veredicto /trinity 2026-12-12, seccion 6, categorias 1, 6, 7, 8, 9, 10, 11 y 12):
 * lista con el correo completo solo para su titular, fallo cerrado sin PII en logs, ciclo de vida, unicidad por HMAC, 202 neutro, contrato y no-store.
 * @implements REQ-INV23-005, REQ-INV23-010, INV-023-003, INV-023-004
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});
const SENTINEL = 'centinela.secreto@ejemplo.com';
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const later = (a: Api, seconds: number): void => a.clock.setClock(REFERENCE_TODAY, new Date(Date.parse(REFERENCE_NOW) + seconds * 1000).toISOString());
const tokenOf = (text: string): string => /invite=([A-Za-z0-9_-]+)/.exec(text)![1]!;
const send = (a: Api, cookie: string, email: string) => a.call('POST', '/api/invitations/email', { cookie, body: { email }, contract: false });
const list = (a: Api, cookie?: string) => a.call('GET', '/api/invitations/email', { ...(cookie === undefined ? {} : { cookie }), contract: false });
type Item = { id: string; email: string; status: string; expiresAt: string };
const itemsOf = (response: { json: unknown }): Item[] => (response.json as { items: Item[] }).items;
const raw = (a: Api, id?: string) => a.db.prepare(`SELECT id, status, email_hash AS hash, email_ciphertext AS c, email_key_version AS v FROM email_invitations ${id === undefined ? '' : 'WHERE id = ?'} ORDER BY created_at, id`).all(...(id === undefined ? [] : [id])) as Array<{ id: string; status: string; hash: string; c: Uint8Array | null; v: number | null }>;

async function setup(): Promise<{ a: Api; sender: MemoryEmailSender; ana: string; bruno: string }> {
  const sender = new MemoryEmailSender();
  api = await createIdentityApi({ email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  return { a: api, sender, ana: await api.login(USERNAMES[ANA]!), bruno: await api.login(USERNAMES[BRUNO]!) };
}

describe('1. y 11. ida y vuelta por HTTP y contrato 0.2.0 + no-store', () => {
  it('la lista devuelve el correo normalizado completo, exacto, y la respuesta valida contra el esquema del YAML 0.2.0 (additionalProperties false, sin token, hash ni codigo)', async () => {
    const { a, ana } = await setup();
    await send(a, ana, 'Lucia@EJEMPLO.com');
    const response = await list(a, ana);
    expect([response.status, itemsOf(response).map((i) => i.email)]).toEqual([200, ['lucia@ejemplo.com']]);
    const yaml = parseYaml(readFileSync('specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/email-invitations-0.2.0.openapi.yaml', 'utf8')) as { paths: Record<string, { get: { responses: Record<string, { content: { 'application/json': { schema: unknown } } }> } }> };
    const schema = yaml.paths['/invitations/email']!.get.responses['200']!.content['application/json'].schema;
    const ajv = new Ajv2020({ strict: false });
    addFormats(ajv);
    const validate = ajv.compile(schema as object);
    expect(validate(response.json), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ items: [{ ...itemsOf(response)[0], code: 'abcd1234' }] })).toBe(false); // el codigo ya no existe
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text).not.toMatch(/token|hash|code/i);
  });
  it('Cache-Control: no-store tambien en el 401 sin sesion y en el error 5xx generico de la ruta', async () => {
    const { a, ana } = await setup();
    const noSession = await list(a);
    expect([noSession.status, noSession.headers['cache-control']]).toEqual([401, 'no-store']);
    delete (a.deps as { inviteEmailCipher?: unknown }).inviteEmailCipher;
    const failed = await list(a, ana);
    expect([failed.status, failed.headers['cache-control']]).toEqual([500, 'no-store']);
  });
});

describe('2. y 3. y 4. por HTTP: filas manipuladas, otra version y rotacion perezosa', () => {
  it('una fila con el blob manipulado o movido a otra fila se OMITE sin hash ni enmascarado y las demas se listan; el evento no lleva correo ni blob', async () => {
    const { a, ana } = await setup();
    const warnings: Array<{ event: string; fields: unknown }> = [];
    (a.deps as { structuredLog?: unknown }).structuredLog = { warn: (event: string, fields: unknown) => warnings.push({ event, fields }) };
    await send(a, ana, SENTINEL);
    later(a, 1);
    await send(a, ana, 'otra@ejemplo.com');
    later(a, 2);
    await send(a, ana, 'tercera@ejemplo.com');
    const [first, second, third] = raw(a);
    a.db.prepare('UPDATE email_invitations SET email_ciphertext = ? WHERE id = ?').run(Buffer.alloc(40, 1), first!.id); // basura
    a.db.prepare('UPDATE email_invitations SET email_ciphertext = ? WHERE id = ?').run(Buffer.from(second!.c!), third!.id); // blob de otra fila (AAD distinto)
    const response = await list(a, ana);
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(itemsOf(response).map((i) => i.email)).toEqual(['otra@ejemplo.com']);
    expect(response.text).not.toContain(SENTINEL);
    expect(response.text).not.toMatch(/hash|\*\*\*|\.\.\./); // sin enmascarado ni hash
    expect(warnings.map((w) => w.event)).toEqual(['invitation.email_decrypt_failed', 'invitation.email_decrypt_failed']);
    expect(warnings.map((w) => w.fields)).toEqual([{ invitationId: third!.id, keyVersion: 1 }, { invitationId: first!.id, keyVersion: 1 }]);
    const logged = JSON.stringify(warnings);
    expect(logged).not.toContain(SENTINEL);
    expect(logged).not.toContain('ejemplo.com');
  });

  it('rotacion perezosa: con la clave nueva (v2) y la anterior (v1) como PREV la lista funciona y re-cifra la fila en v2 con nonce nuevo; sin PREV la fila vieja ya no se lista', async () => {
    const { a, ana } = await setup();
    await send(a, ana, 'lucia@ejemplo.com');
    const before = raw(a)[0]!;
    expect(before.v).toBe(1);
    const keyOld = new Uint8Array(32).fill(0x5a); // la del arnes (v1)
    const keyNew = new Uint8Array(32).fill(0x6b);
    (a.deps as { inviteEmailCipher?: unknown }).inviteEmailCipher = new AesGcmInviteEmailCipher({ key: keyNew, version: 2 }, { key: keyOld, version: 1 });
    expect(itemsOf(await list(a, ana)).map((i) => i.email)).toEqual(['lucia@ejemplo.com']);
    const after = raw(a)[0]!;
    expect(after.v).toBe(2);
    expect(Buffer.from(after.c!).subarray(0, 12).equals(Buffer.from(before.c!).subarray(0, 12))).toBe(false);
    expect(itemsOf(await list(a, ana)).map((i) => i.email)).toEqual(['lucia@ejemplo.com']); // ya en v2
    (a.deps as { inviteEmailCipher?: unknown }).inviteEmailCipher = new AesGcmInviteEmailCipher({ key: keyNew, version: 3 });
    expect(itemsOf(await list(a, ana))).toEqual([]); // sin PREV, la v2 no se abre
  });

  it('un fallo al re-cifrar no rompe la respuesta (sin bloquear)', async () => {
    const { a, ana } = await setup();
    await send(a, ana, 'lucia@ejemplo.com');
    const keyOld = new Uint8Array(32).fill(0x5a);
    const cipher = new AesGcmInviteEmailCipher({ key: new Uint8Array(32).fill(0x6b), version: 2 }, { key: keyOld, version: 1 });
    (a.deps as { inviteEmailCipher?: unknown }).inviteEmailCipher = { open: cipher.open.bind(cipher), seal: () => { throw new Error('boom'); } };
    expect(itemsOf(await list(a, ana)).map((i) => i.email)).toEqual(['lucia@ejemplo.com']);
    expect(raw(a)[0]!.v).toBe(1);
  });
});

describe('6. fallo cerrado global y logs sin PII', () => {
  it('sin cifrador: crear es 500 generico y NO escribe fila; listar es 500 generico; ningun cuerpo ni log contiene el correo, y no se distingue la causa', async () => {
    const lines: string[] = [];
    const sender = new MemoryEmailSender();
    api = await createApi(identityState(), { email: { sender, publicBaseUrl: 'https://tipi.pet' }, logger: { level: 'info', stream: { write: (line: string) => void lines.push(line) } } });
    const a = api;
    a.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
    const ana = await a.login(USERNAMES[ANA]!);
    delete (a.deps as { inviteEmailCipher?: unknown }).inviteEmailCipher;
    const created = await send(a, ana, SENTINEL);
    await flush();
    const listed = await list(a, ana);
    expect([created.status, listed.status]).toEqual([500, 500]);
    expect([problemOf(created).code, problemOf(listed).code]).toEqual(['ERR-INTERNAL-UNEXPECTED', 'ERR-INTERNAL-UNEXPECTED']);
    expect(created.json).toEqual(listed.json);
    expect(lines.length).toBeGreaterThan(0);
    expect(created.text + listed.text + lines.join('\n')).not.toContain(SENTINEL);
    expect(created.text).not.toMatch(/cipher|clave|key/i);
    expect(raw(a)).toEqual([]);
    expect(sender.sent).toEqual([]);
  });

  it('con cifrador: ningun log de la peticion contiene el correo ni el blob (logger espiado con correo centinela)', async () => {
    const lines: string[] = [];
    const sender = new MemoryEmailSender();
    api = await createApi(identityState(), { email: { sender, publicBaseUrl: 'https://tipi.pet' }, logger: { level: 'trace', stream: { write: (line: string) => void lines.push(line) } } });
    const a = api;
    a.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
    const ana = await a.login(USERNAMES[ANA]!);
    const created = await send(a, ana, SENTINEL);
    await flush();
    const response = await list(a, ana);
    expect([created.status, itemsOf(response).map((i) => i.email)]).toEqual([202, [SENTINEL]]);
    const hex = Buffer.from(raw(a)[0]!.c!).toString('hex');
    const base64 = Buffer.from(raw(a)[0]!.c!).toString('base64');
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).not.toContain(SENTINEL);
      expect(line).not.toContain(hex);
      expect(line).not.toContain(base64);
    }
  });
});

describe('7. autorizacion', () => {
  it('otro usuario autenticado nunca ve el correo ajeno (lista vacia); sin sesion es 401; consumida, revocada, vencida por reloj y expirada no se listan', async () => {
    const { a, sender, ana, bruno } = await setup();
    await send(a, ana, 'uno@ejemplo.com');
    later(a, 1);
    await send(a, ana, 'dos@ejemplo.com');
    later(a, 2);
    await send(a, ana, 'tres@ejemplo.com');
    later(a, 3);
    await send(a, ana, 'cuatro@ejemplo.com');
    await flush();
    expect(itemsOf(await list(a, bruno))).toEqual([]);
    expect((await list(a)).status).toBe(401);
    expect(itemsOf(await list(a, ana)).map((i) => i.email).sort()).toEqual(['cuatro@ejemplo.com', 'dos@ejemplo.com', 'tres@ejemplo.com', 'uno@ejemplo.com']);
    const [one, , three, four] = raw(a);
    // revocada por el titular
    expect((await a.call('DELETE', `/api/invitations/email/${one!.id}`, { cookie: ana, contract: false })).status).toBe(204);
    // consumida registrandose con el token enviado
    const token = tokenOf(sender.sent.find((m) => m.to === 'dos@ejemplo.com')!.text);
    const reg = await a.call('POST', '/api/auth/register', { body: { username: 'dos.nuevo', displayName: 'Dos', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'dos@ejemplo.com', adultDeclaration: true, termsAccepted: true, inviteToken: token }, contract: false });
    expect(reg.status).toBe(201);
    // vencida por reloj (todavia PENDING en la fila: la lista la excluye en SQL)
    a.db.prepare("UPDATE email_invitations SET expires_at = '2026-11-11T11:00:00.000Z' WHERE id = ?").run(three!.id);
    expect(itemsOf(await list(a, ana)).map((i) => i.email)).toEqual(['cuatro@ejemplo.com']);
    expect(raw(a, three!.id)[0]).toMatchObject({ status: 'PENDING' });
    // y el barrido por reloj la pasa a EXPIRED con el ciphertext en NULL
    await purgeEmailInvitationRows(a.deps);
    expect(raw(a, three!.id)[0]).toMatchObject({ status: 'EXPIRED', c: null, v: null });
    expect(raw(a, four!.id)[0]).toMatchObject({ status: 'PENDING', v: 1 }); // la vigente conserva su ciphertext
  });
});

describe('8. ciclo de vida por HTTP', () => {
  it('consumir, revocar, expirar por reloj y rotar la clave HMAC dejan ciphertext y version en NULL y conservan email_hash; el CHECK impide otra cosa', async () => {
    const { a, sender, ana } = await setup();
    await send(a, ana, 'consumida@ejemplo.com');
    later(a, 1);
    await send(a, ana, 'revocada@ejemplo.com');
    later(a, 2);
    await send(a, ana, 'vencida@ejemplo.com');
    later(a, 3);
    await send(a, ana, 'rotada@ejemplo.com');
    await flush();
    const [consumed, revoked, expired, rotated] = raw(a);
    for (const row of raw(a)) expect(row).toMatchObject({ v: 1 });
    const token = tokenOf(sender.sent.find((m) => m.to === 'consumida@ejemplo.com')!.text);
    expect((await a.call('POST', '/api/auth/register', { body: { username: 'cons.nueva', displayName: 'C', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'consumida@ejemplo.com', adultDeclaration: true, termsAccepted: true, inviteToken: token }, contract: false })).status).toBe(201);
    expect((await a.call('DELETE', `/api/invitations/email/${revoked!.id}`, { cookie: ana, contract: false })).status).toBe(204);
    a.db.prepare("UPDATE email_invitations SET expires_at = '2026-11-11T11:00:00.000Z' WHERE id = ?").run(expired!.id);
    await purgeEmailInvitationRows(a.deps); // barrido por reloj (M-1): la vencida pasa a EXPIRED y pierde el ciphertext; la vigente sigue PENDING con el suyo
    expect(raw(a).map((r) => [r.status, r.v])).toEqual([['CONSUMED', null], ['REVOKED', null], ['EXPIRED', null], ['PENDING', 1]]);
    (a.deps as { inviteHmac?: { secret: string; version: number } }).inviteHmac = { secret: 'rotada-'.padEnd(40, 'x'), version: 2 };
    await purgeEmailInvitationRows(a.deps); // rotacion de HMAC: el UPDATE masivo revoca la PENDING y anula su ciphertext en la misma sentencia
    const after = raw(a);
    expect(after.map((r) => [r.status, r.c, r.v])).toEqual([['CONSUMED', null, null], ['REVOKED', null, null], ['EXPIRED', null, null], ['REVOKED', null, null]]);
    expect(after.map((r) => r.hash)).toEqual([consumed!.hash, revoked!.hash, expired!.hash, rotated!.hash]); // email_hash se conserva
    expect(() => a.db.prepare("UPDATE email_invitations SET email_ciphertext = x'00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff00' , email_key_version = 1 WHERE id = ?").run(consumed!.id)).toThrow(/CHECK/);
  });
});

describe('9. y 10. unicidad por HMAC, reenvio y 202 neutro', () => {
  it('invitar dos veces el mismo correo (otra capitalizacion) deduplica por email_hash: una fila; el 202 es identico con y sin cuenta existente', async () => {
    const { a, ana } = await setup();
    a.db.prepare('UPDATE users SET email = ? WHERE id = ?').run('bruno@ejemplo.com', BRUNO);
    const first = await send(a, ana, 'Lucia@ejemplo.com');
    const again = await send(a, ana, 'LUCIA@EJEMPLO.COM');
    const existing = await send(a, ana, 'bruno@ejemplo.com');
    expect([first.status, again.status, existing.status]).toEqual([202, 202, 202]);
    expect(first.json).toEqual(again.json);
    expect(first.json).toEqual(existing.json);
    expect(raw(a)).toHaveLength(2); // lucia (deduplicada) y bruno (la fila se escribe SIEMPRE: neutralidad)
    expect(itemsOf(await list(a, ana)).map((i) => i.email).sort()).toEqual(['bruno@ejemplo.com', 'lucia@ejemplo.com']); // la lista no tiene campo que dependa de si hay cuenta
    expect(Object.keys(itemsOf(await list(a, ana))[0]!).sort()).toEqual(['email', 'expiresAt', 'id', 'status']);
  });

  it('resend con otro correo = 404 uniforme; con el correcto vuelve a cifrar con nonce NUEVO y version vigente, y cura una fila legada sin ciphertext (I-3)', async () => {
    const { a, ana } = await setup();
    await send(a, ana, 'lucia@ejemplo.com');
    const id = raw(a)[0]!.id;
    const nonceBefore = Buffer.from(raw(a)[0]!.c!).subarray(0, 12).toString('hex');
    later(a, 61);
    expect(problemOf(await a.call('POST', `/api/invitations/email/${id}/resend`, { cookie: ana, body: { email: 'otro@ejemplo.com' }, contract: false }))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    expect(Buffer.from(raw(a)[0]!.c!).subarray(0, 12).toString('hex')).toBe(nonceBefore);
    expect((await a.call('POST', `/api/invitations/email/${id}/resend`, { cookie: ana, body: { email: 'Lucia@Ejemplo.com' }, contract: false })).status).toBe(202);
    expect(Buffer.from(raw(a)[0]!.c!).subarray(0, 12).toString('hex')).not.toBe(nonceBefore);
    expect(itemsOf(await list(a, ana)).map((i) => i.email)).toEqual(['lucia@ejemplo.com']);
    // fila previa a 0.2.0 (sin ciphertext): no se lista hasta reenviar
    a.db.prepare('UPDATE email_invitations SET email_ciphertext = NULL, email_key_version = NULL').run();
    expect(itemsOf(await list(a, ana))).toEqual([]);
    later(a, 130);
    expect((await a.call('POST', `/api/invitations/email/${id}/resend`, { cookie: ana, body: { email: 'lucia@ejemplo.com' }, contract: false })).status).toBe(202);
    expect(itemsOf(await list(a, ana)).map((i) => i.email)).toEqual(['lucia@ejemplo.com']);
  });
});

describe('12. exportaciones y serializadores', () => {
  it('el volcado de la tabla con SELECT * contiene bytes cifrados pero nunca el correo en claro; las filas leidas por la aplicacion no los exponen', async () => {
    const { a, ana } = await setup();
    await send(a, ana, SENTINEL);
    const dump = JSON.stringify(a.db.prepare('SELECT * FROM email_invitations').all());
    expect(dump).not.toContain(SENTINEL);
    expect(dump).not.toContain('centinela');
    const row = await a.deps.uow.runInTransaction((r) => r.emailInvitations.findById(raw(a)[0]!.id));
    expect(JSON.stringify(row)).not.toMatch(/cipher|centinela/i);
  });
});
