import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../../src/application/ports/notification.port.ts';
import { ANDRES, ARGOS } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T2272 (8b) (Feature 016, Bloque F, GH #87; PRUEBAS ROJAS hasta su implementación; `/keymaker`): lado SERVIDOR de la Decisión 7 (Caso B 2026-11-30; `notifications.openapi.yaml` 0.1.2 APPROVED;
 * `INV-AUTH2-002`; misma convención que `getMediaAccess` de la 004 en `t591-renovacion-pasiva.api.spec.ts`). `GET /api/notifications/summary` con `X-Argos-Renewal` valiendo EXACTAMENTE `1` valida la sesión
 * igual (revocada, 30 min de inactividad, 24 h absolutas, `401` uniforme) pero NO desplaza `last_activity_at`; con otro valor, repetido o ausente RENUEVA (fail-safe); las demás rutas de 016
 * (`list`, `read`, `read-all`, `preferences`) IGNORAN la cabecera y renuevan siempre.
 *
 * @implements INV-AUTH2-002, REQ-NOT16-004
 * Cubre SC-016-006, EDGE-016-031
 */
let api: Api;
afterEach(async () => api?.close());

const NC = { contract: false } as const;
const MINUTE = 60_000;
const START = Date.parse('2026-11-30T12:00:00.000Z');
const at = (offsetMs: number): string => new Date(START + offsetMs).toISOString();
const advance = (offsetMs: number): void => api.clock.setClock('2026-11-30', at(offsetMs));
const SUMMARY = '/api/notifications/summary';
const NID = 'd0000000-0000-4000-8000-000000000001';
const lastActivity = (): string => (api.db.prepare('SELECT last_activity_at AS a FROM sessions').get() as { a: string }).a;

const row: NotificationRecord = {
  id: NID,
  recipientUserId: ANDRES,
  category: 'ACTIVITY',
  type: 'RECORD_CREATED',
  targetKind: 'PET_RECORDS',
  targetRef: ARGOS.id,
  petId: ARGOS.id,
  householdId: null,
  sourceId: null,
  params: { petName: 'Argos', actorLabel: 'maria.v' },
  dedupeKey: `RECORD_CREATED:${NID}`,
  createdAt: at(-60_000),
  readAt: null,
  resolvedAt: null,
  actorUserId: null,
};

async function boot(): Promise<string> {
  api = await createApi();
  api.clock.setClock('2026-11-30', at(0));
  const cookie = await api.login('andres');
  await api.deps.uow.runInTransaction((r) => r.notifications.insert(row, 500));
  return cookie;
}

describe('T2272 (8b) servidor: renovación pasiva de GET /api/notifications/summary (INV-AUTH2-002, Decisión 7)', () => {
  it('[INV-AUTH2-002] con X-Argos-Renewal: 1 responde 200 con el resumen y lastActivityAt NO cambia', async () => {
    const cookie = await boot();
    const before = lastActivity();
    advance(10 * MINUTE);
    const r = await api.call('GET', SUMMARY, { cookie, headers: { 'x-argos-renewal': '1' }, ...NC });
    expect([r.status, r.json, lastActivity()]).toEqual([200, { unread: 1, pendingAction: 0, attention: 1 }, before]);
  });

  it('[INV-AUTH2-002] sin la cabecera, o con 0, vacío, true, " 2", "1,1", uno, la petición renueva lastActivityAt (fail-safe)', async () => {
    const cookie = await boot();
    const seen: string[] = [];
    let offset = 0;
    for (const value of [undefined, '0', '', 'true', ' 2', '1,1', 'uno']) {
      offset += MINUTE;
      advance(offset);
      const r = await api.call('GET', SUMMARY, { cookie, ...NC, ...(value === undefined ? {} : { headers: { 'x-argos-renewal': value } }) });
      expect(r.status).toBe(200);
      seen.push(lastActivity());
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => at(n * MINUTE)));
  });

  it('[INV-AUTH2-002] una cabecera duplicada (dos X-Argos-Renewal) o en forma de array renueva', async () => {
    const cookie = await boot();
    advance(5 * MINUTE);
    const r = await api.app.inject({ method: 'GET', url: SUMMARY, headers: { 'x-argos-request': '1', cookie, 'x-argos-renewal': ['1', '1'] as unknown as string } });
    expect([r.statusCode, lastActivity()]).toEqual([200, at(5 * MINUTE)]);
  });

  it('[INV-AUTH2-002] con la cabecera, 29 min 59 s sigue vigente sin renovar y 30 min exactos dan el 401 uniforme sin escribir', async () => {
    const cookie = await boot();
    const before = lastActivity();
    advance(30 * MINUTE - 1000);
    const alive = await api.call('GET', SUMMARY, { cookie, headers: { 'x-argos-renewal': '1' }, ...NC });
    advance(30 * MINUTE);
    const idle = await api.call('GET', SUMMARY, { cookie, headers: { 'x-argos-renewal': '1' }, ...NC });
    expect([alive.status, problemOf(idle), lastActivity()]).toEqual([200, { status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' }, before]);
  });

  it('[INV-AUTH2-002] los sondeos pasivos repetidos no estiran la sesión: tras 31 min desde la última actividad real, 401', async () => {
    const cookie = await boot();
    for (const minute of [10, 20, 28]) {
      advance(minute * MINUTE);
      expect((await api.call('GET', SUMMARY, { cookie, headers: { 'x-argos-renewal': '1' }, ...NC })).status).toBe(200);
    }
    advance(31 * MINUTE);
    const r = await api.call('GET', SUMMARY, { cookie, headers: { 'x-argos-renewal': '1' }, ...NC });
    expect(problemOf(r)).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
  });

  it('[INV-AUTH2-002][contrato 0.1.2] list, read, read-all y preferences IGNORAN la cabecera y renuevan siempre, incluso con valor 1', async () => {
    const cookie = await boot();
    const calls: Array<[string, string]> = [
      ['GET', '/api/notifications'],
      ['POST', `/api/notifications/${NID}/read`],
      ['POST', '/api/notifications/read-all'],
      ['GET', '/api/notifications/preferences'],
    ];
    let offset = 0;
    for (const [method, url] of calls) {
      offset += MINUTE;
      advance(offset);
      const r = await api.call(method, url, { cookie, headers: { 'x-argos-renewal': '1' }, ...NC });
      expect(r.status, `${method} ${url}`).toBe(200);
      expect(lastActivity(), `${method} ${url}`).toBe(at(offset));
    }
  });
});
