import { afterEach, describe, expect, it } from 'vitest';
import { createIdentityApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3962 (024-02, #193; EDGE-024-028, D24-09 = B): doble consumo del ticket «en revisión» entre pestañas. El GET no consume (idempotente); el consumo ocurre solo al iniciar sesión con éxito
 * (la respuesta borra la cookie) y la otra pestaña recibe después el 404 indistinto con `Set-Cookie` de borrado, y degrada al botón «Iniciar sesión».
 * T3960 (EDGE-024-038, riesgo aceptado, D24-09 = B sin tabla): tras la purga de sesiones el ticket emitido antes puede volver a validar una vez más.
 * REQ-ACC24-001, REQ-ACC24-002, REQ-ACC24-003, EDGE-024-028, EDGE-024-038, INV-024-004.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const BODY = { username: 'solicitante.t3962', displayName: 'Solicitante', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'solicitante3962@example.test', adultDeclaration: true, termsAccepted: true };
const URL = '/api/auth/registration-status';
const cookies = (r: ApiResponse): string[] => ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []);
const poll = (a: Api, cookie: string) => a.call('GET', URL, { contract: false, cookie });

describe('T3962 [EDGE-024-028] doble consumo entre pestañas', () => {
  it('dos GET seguidos no consumen; el inicio de sesión sí: borra la cookie y la otra pestaña recibe el 404 indistinto [EDGE-024-028]', async () => {
    api = await createIdentityApi();
    const created = await api.call('POST', '/api/auth/register', { body: BODY, contract: false });
    const ticket = cookies(created).find((c) => c.startsWith('argos_reg_ticket='))!.split(';')[0]!;
    api.db.prepare("UPDATE users SET account_status = 'ACTIVE', decided_at = ? WHERE username = ?").run('2026-12-14T10:00:00.000Z', BODY.username);

    // Pestaña A y pestaña B consultan: el GET es idempotente (ambas ven APPROVED).
    const [tabA, tabB] = [await poll(api, ticket), await poll(api, ticket)];
    expect([tabA.status, tabA.json, tabB.status, tabB.json]).toEqual([200, { accountStatus: 'APPROVED' }, 200, { accountStatus: 'APPROVED' }]);
    expect(api.db.prepare('SELECT COUNT(*) FROM sessions').pluck().get()).toBe(0); // el GET no escribe ni crea sesión

    // La pestaña A inicia sesión con éxito: la respuesta lleva la cookie de sesión Y el borrado del ticket.
    const login = await api.call('POST', '/api/auth/login', { body: { username: BODY.username, password: BODY.password }, contract: false });
    expect(login.status).toBe(200);
    const set = cookies(login);
    expect(set.some((c) => c.startsWith('argos_session='))).toBe(true);
    const cleared = set.find((c) => c.startsWith('argos_reg_ticket='))!;
    expect(cleared).toMatch(/Max-Age=0/);
    expect(cleared).toContain('Path=/api/auth/registration-status');

    // La pestaña B (aun con el valor viejo de la cookie, p. ej. copiado) recibe el 404 indistinto con borrado y degrada a «Iniciar sesión».
    const late = await poll(api, ticket);
    const none = await api.call('GET', URL, { contract: false });
    expect([late.status, late.text, late.headers['cache-control']]).toEqual([404, none.text, none.headers['cache-control']]);
    expect(cookies(late).find((c) => c.startsWith('argos_reg_ticket='))).toMatch(/Max-Age=0/);
  });

  it('un inicio de sesión fallido NO consume el ticket (sigue respondiendo el estado)', async () => {
    api = await createIdentityApi();
    const created = await api.call('POST', '/api/auth/register', { body: BODY, contract: false });
    const ticket = cookies(created).find((c) => c.startsWith('argos_reg_ticket='))!.split(';')[0]!;
    const bad = await api.call('POST', '/api/auth/login', { body: { username: BODY.username, password: 'Incorrecta2026!' }, contract: false });
    expect(bad.status).toBe(401);
    expect(cookies(bad).some((c) => c.startsWith('argos_reg_ticket='))).toBe(false);
    expect((await poll(api, ticket)).json).toEqual({ accountStatus: 'PENDING' });
  });

  it('EDGE-024-038 (riesgo aceptado, T3960): con el ticket emitido antes de la purga, tras iniciar sesión da 404 (consumido); al purgarse la sesión de la persona vuelve a validar «aprobada» una vez más, sin cambiar el estado ni escribir nada', async () => {
    api = await createIdentityApi();
    const created = await api.call('POST', '/api/auth/register', { body: BODY, contract: false });
    const ticket = cookies(created).find((c) => c.startsWith('argos_reg_ticket='))!.split(';')[0]!;
    api.db.prepare("UPDATE users SET account_status = 'ACTIVE', decided_at = ? WHERE username = ?").run('2026-12-14T10:00:00.000Z', BODY.username);
    expect((await api.call('POST', '/api/auth/login', { body: { username: BODY.username, password: BODY.password }, contract: false })).status).toBe(200);
    // Con la sesión viva (actividad >= emisión) el valor viejo de la cookie ya está consumido: 404 indistinto.
    expect((await poll(api, ticket)).status).toBe(404);

    // Purga de sesiones: se borra la sesión de la persona (misma sentencia que la retención de `sessions`) antes de que venza la cookie del ticket.
    api.db.prepare('DELETE FROM sessions').run();
    const again = await poll(api, ticket);
    expect([again.status, again.json]).toEqual([200, { accountStatus: 'APPROVED' }]);
    expect(api.db.prepare('SELECT COUNT(*) FROM sessions').pluck().get()).toBe(0); // solo revela el estado de la propia solicitud; no crea sesión
    expect(cookies(again)).toEqual([]);
  });
});
