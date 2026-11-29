import { afterEach, describe, expect, it } from 'vitest';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';
import { ARGOS_ID } from './api-fixtures.ts';
import { stateWith } from '../../fixtures/identity-engines.ts';
import { purgeOwnershipData } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { SUGGESTED } from '../../fixtures/invitations-sent-015.ts';

/**
 * T2032 (015, Bloque C, GH #88) pruebas ROJAS del tope diario del autocompletado de co-propiedad: ítems (7) EDGE-015-055 y (19) C6/M-3.
 * `INVITEE_SEARCH_DAILY_CAP = 300` por usuario y, de forma independiente, por IP (HMAC con clave, ámbito `INVITEE_SEARCH_DAILY_IP`, columna `subject_ip_hmac`, retención 2 días, IPv6 por /64).
 * El límite por minuto (30) usa el reloj fijo: la prueba avanza el reloj 61 s cada 30 consultas para no chocar con él. Todas parten rojas: la ruta aún no existe (T2034).
 *
 * @implements REQ-INV15-004, EDGE-015-055; SC-015-010
 */
let api: Api;
afterEach(async () => api?.close());

const NC = { contract: false } as const;
const CAP = 300;
const BASE = Date.parse('2026-11-05T12:00:00.000Z');
let ticks = 0;
const tick = (): void => {
  ticks += 1;
  const iso = new Date(BASE + ticks * 61_000).toISOString();
  api.clock.setClock(iso.slice(0, 10), iso);
};
const setClock = (iso: string): void => api.clock.setClock(iso.slice(0, 10), iso);
const search = (cookie: string, ip: string, q = 'sug') => api.call('GET', `/api/pets/${ARGOS_ID}/co-owner-invitees?q=${q}`, { cookie, ip, ...NC });
const body = (r: ApiResponse): Record<string, unknown> => {
  const { instance: _instance, traceId: _traceId, ...rest } = (r.json ?? {}) as Record<string, unknown>;
  return rest;
};
const ipRows = () => api.db.prepare("SELECT * FROM rate_limit_events WHERE scope = 'INVITEE_SEARCH_DAILY_IP'").all() as Array<Record<string, unknown>>;
const userCount = (userId: string): number => (api.db.prepare("SELECT COUNT(*) AS n FROM rate_limit_events WHERE scope = 'INVITEE_SEARCH_DAILY_USER' AND subject_user_id = ?").get(userId) as { n: number }).n;

async function twoOwners() {
  api = await createApi(stateWith(SUGGESTED));
  ticks = 0;
  setClock('2026-11-05T12:00:00.000Z');
  const andres = await api.login('andres');
  const lucia = await api.login('lucia.r');
  await api.call('POST', `/api/pets/${ARGOS_ID}/co-owners`, { cookie: andres, body: { username: 'lucia.r' }, ...NC });
  const id = (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID)))[0]!.id;
  await api.call('POST', `/api/co-owner-invitations/${id}/accept`, { cookie: lucia, ...NC });
  expect((await search(lucia, '203.0.113.1')).status).toBe(200); // control positivo (cuenta 1 en el cupo de lucia, no en el de andres)
  api.db.prepare("DELETE FROM rate_limit_events WHERE scope = 'INVITEE_SEARCH_DAILY_IP'").run(); // la fila por IP del control no cuenta en las pruebas de HMAC y de purga que siguen
  ticks = 0;
  return { andres, lucia };
}

describe('T2032 (7) EDGE-015-055 tope diario por usuario y por IP, contadores independientes', { timeout: 120_000 }, () => {
  it('[EDGE-015-055][SC-015-010] el usuario que agota los 300 del día desde 300 IPs distintas recibe 429 con Retry-After hasta el día siguiente; otro titular desde una IP nueva sigue pudiendo buscar', async () => {
    const { andres, lucia } = await twoOwners();
    for (let i = 0; i < CAP; i += 1) {
      if (i % 30 === 0) tick();
      expect((await search(andres, `198.51.${Math.floor(i / 200)}.${(i % 200) + 1}`)).status).toBe(200);
    }
    tick();
    const limited = await search(andres, '192.0.2.250');
    expect(problemOf(limited)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    const retry = Number(limited.headers['retry-after']);
    expect(retry).toBeGreaterThan(60); // más que el minuto: es el tope diario
    expect(retry).toBeLessThanOrEqual(24 * 3600);
    expect((await search(lucia, '192.0.2.250')).status).toBe(200); // contadores independientes por usuario
  });

  it('[EDGE-015-055] el tope por IP (300 entre dos titulares desde la misma IP, 150 cada uno) da 429 al siguiente intento de cualquiera, con el MISMO cuerpo que el tope por usuario', async () => {
    const { andres, lucia } = await twoOwners();
    for (let i = 0; i < CAP; i += 1) {
      if (i % 30 === 0) tick();
      expect((await search(i % 2 === 0 ? andres : lucia, '203.0.113.77')).status).toBe(200);
    }
    tick();
    const byIpAndres = await search(andres, '203.0.113.77');
    const byIpLucia = await search(lucia, '203.0.113.77');
    expect([problemOf(byIpAndres), problemOf(byIpLucia)]).toEqual(Array(2).fill({ status: 429, code: 'ERR-RATE-LIMITED' }));
    expect(userCount(await userIdOf('andres'))).toBe(150);
    expect((await search(andres, '203.0.113.78')).status).toBe(200); // otra IP: el tope por IP no es del usuario
    // El cuerpo no revela cuál contador se agotó: se compara con el del tope por minuto.
    const minuteLimited = await minuteLimitBody(lucia);
    expect(body(byIpAndres)).toEqual(minuteLimited);
  });
});

async function userIdOf(username: string): Promise<string> {
  return (api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
}
async function minuteLimitBody(cookie: string): Promise<Record<string, unknown>> {
  let last: ApiResponse | null = null;
  for (let i = 0; i < 32; i += 1) last = await search(cookie, '203.0.113.90');
  return body(last!);
}

describe('T2032 (19) C6/M-3 el tope por IP se guarda solo como HMAC con clave', { timeout: 120_000 }, () => {
  it('[C6][M-3] la tabla guarda subject_ip_hmac de 64 hex con subject_user_id nulo y nunca la IP en claro (ni en rate_limit_events ni en el volcado de la base)', async () => {
    const { andres } = await twoOwners();
    for (let i = 0; i < 5; i += 1) await search(andres, '203.0.113.5');
    await search(andres, '2001:db8:1:2::a');
    const rows = ipRows();
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const row of rows) {
      expect(String(row['subject_ip_hmac'])).toMatch(/^[0-9a-f]{64}$/);
      expect(row['subject_user_id']).toBeNull();
    }
    const dump = api.dump();
    expect(dump).not.toMatch(/203\.0\.113\.5|2001:db8|2001:0db8/);
  });

  it('[C6][T-C5] el HMAC cambia por día civil de America/Bogota y la misma IP el mismo día produce el mismo HMAC', async () => {
    const { andres } = await twoOwners();
    await search(andres, '203.0.113.5');
    const day0 = new Set(ipRows().map((r) => r['subject_ip_hmac']));
    expect(day0.size).toBe(1);
    setClock('2026-11-06T12:00:00.000Z');
    await search(await api.login('andres'), '203.0.113.5'); // la sesión de antes caducó con el salto de reloj
    const all = new Set(ipRows().map((r) => r['subject_ip_hmac']));
    expect(all.size).toBe(2); // el día siguiente es otro HMAC: no se puede correlacionar entre días
  });

  it('[C6][T-C5] IPv6 se agrupa por /64: dos direcciones del mismo /64 comparten HMAC y otra /64 tiene otro', async () => {
    const { andres, lucia } = await twoOwners();
    await search(andres, '2001:db8:1:2::a');
    await search(lucia, '2001:db8:1:2:ffff::b');
    expect(new Set(ipRows().map((r) => r['subject_ip_hmac'])).size).toBe(1);
    await search(andres, '2001:db8:1:3::a');
    expect(new Set(ipRows().map((r) => r['subject_ip_hmac'])).size).toBe(2);
  });

  it('[C6] las filas por IP se purgan a los 2 días dentro de la purga diaria (purgeOwnershipData) y las recientes sobreviven', async () => {
    const { andres } = await twoOwners();
    await search(andres, '203.0.113.5'); // día 0
    setClock('2026-11-07T12:00:00.000Z');
    await search(await api.login('andres'), '203.0.113.5'); // día 2 (la sesión de antes caducó con el salto de reloj)
    expect(ipRows()).toHaveLength(2);
    setClock('2026-11-08T12:00:00.000Z');
    await purgeOwnershipData(api.deps);
    expect(ipRows()).toHaveLength(1);
    setClock('2026-11-12T12:00:00.000Z');
    await purgeOwnershipData(api.deps);
    expect(ipRows()).toHaveLength(0);
  });
});
