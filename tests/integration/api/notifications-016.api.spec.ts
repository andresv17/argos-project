import { Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../../src/application/ports/notification.port.ts';
import { cloudLoggerOptions } from '../../../src/infrastructure/http/cloud-logging.ts';
import { NotificationRateLimiter } from '../../../src/infrastructure/http/notification-rate-limit.ts';
import { ANDRES, ARGOS, LUCIA, LUNA, MARIA } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T2220 (Feature 016, Bloque B, GH #95; PRUEBAS ROJAS hasta T2224; `/keymaker`): rutas de la bandeja sobre la API real y SQLite (`notifications.openapi.yaml` 0.1.1):
 * solo el destinatario; ajeno/inexistente/purgado/acceso perdido/id mal formado -> `404 ERR-NOT16-NOT-FOUND` BYTE-IDÉNTICO; `read` por `UPDATE ... RETURNING` atómico e idempotente; cursor mal formado
 * -> `422 ERR-NOT16-INVALID-CURSOR` y cursor con la posición de una fila ajena -> solo filas propias; `read-all` sin tocar filas ajenas ni pendientes abiertas; orden `403 -> 401 -> 429 -> 404 -> 422`
 * con los `404` contando cuota; `no-store`/`nosniff` también en `4xx`; sin `ETag`/`304`; CSRF; cifras firmadas 120/60/30; cuentas no `ACTIVE` y sesiones sin cookie reciben `401` uniforme; logs sin id ni cursor.
 *
 * @implements REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, REQ-NOT16-010, REQ-NOT16-011, INV-NOT16-002, NFR-016-005, ERR-NOT16-NOT-FOUND, ERR-NOT16-INVALID-CURSOR
 * Cubre SC-016-004, SC-016-005, SC-016-023, SC-016-027; EDGE-016-005, EDGE-016-013, EDGE-016-020, EDGE-016-036, EDGE-016-037
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-30T12:00:00.000Z';
const DAY_MS = 86_400_000;
const at = (daysAgo: number, extraMs = 0): string => new Date(Date.parse(NOW) - daysAgo * DAY_MS + extraMs).toISOString();
const nid = (n: number): string => `d0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const rec = (n: number, over: Partial<NotificationRecord> = {}): NotificationRecord => ({
  id: nid(n),
  recipientUserId: ANDRES,
  category: 'ACTIVITY',
  type: 'RECORD_CREATED',
  targetKind: 'PET_RECORDS',
  targetRef: ARGOS.id,
  petId: ARGOS.id,
  householdId: null,
  sourceId: null,
  params: { petName: 'Argos', actorLabel: 'maria.v' },
  dedupeKey: `RECORD_CREATED:${nid(n)}`,
  createdAt: at(1, n * 1000),
  readAt: null,
  resolvedAt: null,
  actorUserId: null,
  ...over,
});
const pendingRow = (n: number, over: Partial<NotificationRecord> = {}): NotificationRecord =>
  rec(n, { category: 'ACTION_REQUIRED', type: 'CO_OWNER_INVITE_RECEIVED', targetKind: 'SOLICITUDES', targetRef: 'co-propiedad', petId: null, sourceId: `inv-${n}`, params: {}, dedupeKey: `CO_OWNER_INVITE_RECEIVED:inv-${n}`, ...over });

async function boot(logger?: Parameters<typeof createApi>[1] extends infer O ? (O extends { logger?: infer L } ? L : never) : never): Promise<string> {
  api = await createApi(undefined, logger === undefined ? {} : { logger });
  api.clock.setClock(NOW.slice(0, 10), NOW);
  return api.login('andres');
}
const seed = async (...rows: NotificationRecord[]): Promise<void> => {
  for (const row of rows) await api.deps.uow.runInTransaction((r) => r.notifications.insert(row, 500));
};
const get = (cookie: string | null, url: string): Promise<ApiResponse> => api.call('GET', url, { cookie, ...NC });
const post = (cookie: string | null, url: string, extra: { csrf?: boolean; body?: unknown } = {}): Promise<ApiResponse> => api.call('POST', url, { cookie, ...NC, ...extra });
const itemIds = (r: ApiResponse): string[] => (r.json as { items: Array<{ id: string }> }).items.map((i) => i.id);

describe('T2220 GET /api/notifications (REQ-NOT16-003)', () => {
  it('[SC-016-004] responde { items, nextCursor } con solo las claves del contrato; el texto lo compone la SPA (type + params), sin dedupe, source, pet, recipient ni actor', async () => {
    const cookie = await boot();
    await seed(rec(1, { sourceId: 'src-1', actorUserId: MARIA, dedupeKey: 'secreta-clave' }));
    const r = await get(cookie, '/api/notifications');
    expect(r.status).toBe(200);
    expect(Object.keys(r.json as object).sort()).toEqual(['items', 'nextCursor']);
    const [item] = (r.json as { items: Array<Record<string, unknown>> }).items;
    expect(Object.keys(item!).sort()).toEqual(['category', 'createdAt', 'id', 'params', 'readAt', 'target', 'type']);
    expect(item).toEqual({ id: nid(1), category: 'ACTIVITY', type: 'RECORD_CREATED', target: { kind: 'PET_RECORDS', ref: ARGOS.id }, params: { petName: 'Argos', actorLabel: 'maria.v' }, createdAt: at(1, 1000), readAt: null });
    for (const secret of ['secreta-clave', 'src-1', 'recipient', 'dedupe', 'actorUser', 'resolved']) expect(r.text, secret).not.toContain(secret);
    expect((r.json as { nextCursor: unknown }).nextCursor).toBeNull();
  });

  it('[Q16-04 = A] 10 por página por defecto, máximo 30; limit fuera de 1..30 o no entero = 422 ERR-SCHEMA-VALIDATION-FAILED', async () => {
    const cookie = await boot();
    for (let n = 1; n <= 35; n += 1) await seed(rec(n));
    expect(itemIds(await get(cookie, '/api/notifications'))).toHaveLength(10);
    expect(itemIds(await get(cookie, '/api/notifications?limit=30'))).toHaveLength(30);
    expect(itemIds(await get(cookie, '/api/notifications?limit=1'))).toHaveLength(1);
    for (const bad of ['0', '31', '-1', '1.5', 'abc', '']) {
      const r = await get(cookie, `/api/notifications?limit=${bad}`);
      expect(problemOf(r), `limit=${bad}`).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    }
  });

  it('[REQ-NOT16-003] pagina por cursor: todas las filas una vez y de más nueva a más antigua; nextCursor nulo en la última página', async () => {
    const cookie = await boot();
    for (let n = 1; n <= 7; n += 1) await seed(rec(n));
    const seen: string[] = [];
    let url = '/api/notifications?limit=3';
    for (let page = 0; page < 5; page += 1) {
      const r = await get(cookie, url);
      seen.push(...itemIds(r));
      const next = (r.json as { nextCursor: string | null }).nextCursor;
      if (next === null) break;
      expect(next.length).toBeLessThanOrEqual(200);
      url = `/api/notifications?limit=3&cursor=${encodeURIComponent(next)}`;
    }
    expect(seen).toEqual([7, 6, 5, 4, 3, 2, 1].map(nid));
  });

  it('[Q16-05 = C] section=pending lista las ACTION_REQUIRED abiertas (aunque leídas); section=recent el resto; section desconocida = 422', async () => {
    const cookie = await boot();
    await seed(pendingRow(1), pendingRow(2, { readAt: at(0, -5000) }), pendingRow(3, { readAt: at(0, -5000), resolvedAt: at(0, -5000) }), rec(4));
    expect(itemIds(await get(cookie, '/api/notifications?section=pending'))).toEqual([nid(2), nid(1)]);
    expect(itemIds(await get(cookie, '/api/notifications?section=recent'))).toEqual([nid(4), nid(3)]);
    expect(problemOf(await get(cookie, '/api/notifications?section=otra'))).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
  });

  it('[EDGE-016-013] cursor mal formado = 422 ERR-NOT16-INVALID-CURSOR; cursor con la posición de una fila ajena solo produce filas propias (nunca ajenas)', async () => {
    const cookie = await boot();
    await seed(rec(1), rec(2), rec(3, { recipientUserId: MARIA, petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', actorLabel: 'andres' } }));
    for (const bad of ['no-es-base64!', 'e30', 'a'.repeat(201), btoa('{"createdAt":"x","id":"y"}')]) {
      expect(problemOf(await get(cookie, `/api/notifications?cursor=${encodeURIComponent(bad)}`)), bad.slice(0, 20)).toEqual({ status: 422, code: 'ERR-NOT16-INVALID-CURSOR' });
    }
    const foreign = btoa(JSON.stringify({ createdAt: at(1, 3000), id: nid(3) })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const r = await get(cookie, `/api/notifications?cursor=${foreign}`);
    expect(r.status).toBe(200);
    expect(itemIds(r)).toEqual([nid(2), nid(1)]);
  });

  it('[EDGE-016-005] sin acceso vigente no se lista; las vencidas (Q16-01 = A) tampoco aunque la purga no haya corrido; una ACTION_REQUIRED abierta vieja sí', async () => {
    const cookie = await boot();
    await seed(rec(1), rec(2, { createdAt: at(61) }), pendingRow(3, { createdAt: at(200) }), rec(4, { category: 'CAREGIVER', type: 'CARE_DOSE_LOGGED', targetKind: 'PET_CARE', petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', occurredAt: NOW, actorLabel: 'maria.v' } }));
    expect(itemIds(await get(cookie, '/api/notifications')).sort()).toEqual([nid(1), nid(3)]);
  });
});

describe('T2220 GET /api/notifications/summary (REQ-NOT16-004)', () => {
  it('[SC-016-004][Q16-05 = C] unread, pendingAction y attention con los mismos predicados que la lista; sin doble conteo', async () => {
    const cookie = await boot();
    await seed(rec(1), rec(2, { readAt: at(0, -1000) }), pendingRow(3), pendingRow(4, { readAt: at(0, -1000) }), pendingRow(5, { readAt: at(0, -1000), resolvedAt: at(0, -1000) }));
    const r = await get(cookie, '/api/notifications/summary');
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ unread: 2, pendingAction: 2, attention: 3 });
  });

  it('[EDGE-016-036][SC-016-027] la insignia no cuenta avisos de mascotas a las que ya no se accede ni vencidos; coincide con lo que lista el panel', async () => {
    const cookie = await boot();
    await seed(rec(1), rec(2, { category: 'HEALTH_QR', type: 'QR_SCANNED', targetKind: 'PET_QR', petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', occurredAt: NOW } }), rec(3, { createdAt: at(90) }));
    const summary = (await get(cookie, '/api/notifications/summary')).json as { unread: number; attention: number };
    const listed = itemIds(await get(cookie, '/api/notifications?limit=30')).length;
    expect(summary.unread).toBe(1);
    expect(summary.attention).toBe(1);
    expect(listed).toBe(1);
  });
});

describe('T2220 POST /api/notifications/{id}/read (REQ-NOT16-005, REQ-NOT16-011)', () => {
  it('[EDGE-016-005] marca leída y es idempotente: read_at estable aunque pase el tiempo; devuelve la notificación del contrato', async () => {
    const cookie = await boot();
    await seed(rec(1));
    const first = await post(cookie, `/api/notifications/${nid(1)}/read`);
    expect(first.status).toBe(200);
    expect(first.json).toMatchObject({ id: nid(1), readAt: NOW });
    api.clock.setClock('2026-11-30', '2026-11-30T12:10:00.000Z');
    const second = await post(cookie, `/api/notifications/${nid(1)}/read`);
    expect(second.status).toBe(200);
    expect((second.json as { readAt: string }).readAt).toBe(NOW);
    expect((await get(cookie, '/api/notifications/summary')).json).toEqual({ unread: 0, pendingAction: 0, attention: 0 });
  });

  it('[Q16-05 = C][EDGE-016-026] abrir una pendiente abierta la marca leída pero sigue pendiente y en attention', async () => {
    const cookie = await boot();
    await seed(pendingRow(1));
    expect((await post(cookie, `/api/notifications/${nid(1)}/read`)).status).toBe(200);
    expect((await get(cookie, '/api/notifications/summary')).json).toEqual({ unread: 0, pendingAction: 1, attention: 1 });
  });

  it('[SC-016-023][INV-NOT16-002] ajena, inexistente, purgada, con acceso perdido e id mal formado responden el MISMO 404 byte-idéntico, sin id en el cuerpo ni 422', async () => {
    const cookie = await boot();
    await seed(
      rec(1, { recipientUserId: MARIA, petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', actorLabel: 'andres' } }), // ajena
      rec(2, { createdAt: at(61) }), // purgada/vencida
      rec(3, { category: 'HEALTH_QR', type: 'QR_SCANNED', targetKind: 'PET_QR', petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', occurredAt: NOW } }), // acceso perdido
    );
    const probes = [nid(1), nid(2), nid(3), nid(99), 'no-es-uuid', '%00', '..%2f..%2fetc', 'A'.repeat(300), nid(4).toUpperCase()];
    const responses: ApiResponse[] = [];
    for (const id of probes) responses.push(await post(cookie, `/api/notifications/${id}/read`));
    for (const [i, r] of responses.entries()) {
      expect(problemOf(r), probes[i]).toEqual({ status: 404, code: 'ERR-NOT16-NOT-FOUND' });
      expect(r.text, probes[i]).toBe(responses[0]!.text);
      expect(r.headers['content-type'], probes[i]).toBe(responses[0]!.headers['content-type']);
      expect(r.headers['cache-control'], probes[i]).toBe('private, no-store');
      for (const id of probes) if (id.length >= 8) expect(r.text).not.toContain(id);
    }
    // la fila ajena no cambió
    const raw = await api.deps.uow.runInTransaction((r) => r.notifications.listAll());
    expect(raw.every((n) => n.readAt === null)).toBe(true);
  });

  it('[EDGE-016-037] doble lectura concurrente: una gana con 200 y la otra también 200 (idempotente); el 404 uniforme es el de la fila ya purgada', async () => {
    const cookie = await boot();
    await seed(rec(1));
    const [a, b] = await Promise.all([post(cookie, `/api/notifications/${nid(1)}/read`), post(cookie, `/api/notifications/${nid(1)}/read`)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect((a.json as { readAt: string }).readAt).toBe((b.json as { readAt: string }).readAt);
  });
});

describe('T2220 POST /api/notifications/read-all (REQ-NOT16-006)', () => {
  it('[Q16-05 = C][SC-016-004] marca las informativas propias y devuelve solo { marked }; no toca las pendientes abiertas ni las filas ajenas; idempotente', async () => {
    const cookie = await boot();
    await seed(rec(1), rec(2), pendingRow(3), rec(4, { recipientUserId: MARIA, petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', actorLabel: 'andres' } }));
    const first = await post(cookie, '/api/notifications/read-all', { body: { ignorado: true } });
    expect(first.status).toBe(200);
    expect(first.json).toEqual({ marked: 2 });
    expect((await post(cookie, '/api/notifications/read-all')).json).toEqual({ marked: 0 });
    const raw = await api.deps.uow.runInTransaction((r) => r.notifications.listAll());
    expect(raw.find((n) => n.id === nid(3))?.readAt).toBeNull();
    expect(raw.find((n) => n.id === nid(4))?.readAt).toBeNull();
    expect((await get(cookie, '/api/notifications/summary')).json).toEqual({ unread: 1, pendingAction: 1, attention: 1 });
  });
});

describe('T2220 orden de comprobaciones, cabeceras y cuentas (403 -> 401 -> 429 -> 404 -> 422)', () => {
  it('[INV-AUTH-007] las mutaciones sin X-Argos-Request responden 403 ERR-AUTH-CSRF-REJECTED ANTES que el 401 (también sin sesión)', async () => {
    const cookie = await boot();
    for (const url of [`/api/notifications/${nid(1)}/read`, '/api/notifications/read-all']) {
      expect(problemOf(await post(null, url, { csrf: false })), url).toEqual({ status: 403, code: 'ERR-AUTH-CSRF-REJECTED' });
      expect(problemOf(await post(cookie, url, { csrf: false })), url).toEqual({ status: 403, code: 'ERR-AUTH-CSRF-REJECTED' });
    }
  });

  it('[EDGE-016-020] sin sesión, con cookie inválida, con cuenta PENDING o REJECTED, y con la cookie de /admin: 401 ERR-AUTH-UNAUTHENTICATED uniforme', async () => {
    const cookie = await boot();
    const urls: Array<[string, string]> = [['GET', '/api/notifications'], ['GET', '/api/notifications/summary'], ['POST', `/api/notifications/${nid(1)}/read`], ['POST', '/api/notifications/read-all']];
    const call = (cookieValue: string | null, [method, url]: [string, string]): Promise<ApiResponse> => api.call(method, url, { cookie: cookieValue, ...NC });
    const baseline = await call(null, urls[0]!);
    expect(problemOf(baseline)).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
    for (const target of urls) {
      expect(problemOf(await call(null, target)), `${target[1]} sin cookie`).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
      expect(problemOf(await call('argos_session=inventada', target)), `${target[1]} cookie inválida`).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
      expect(problemOf(await call('argos_admin_session=x', target)), `${target[1]} cookie de admin`).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
    }
    for (const status of ['PENDING', 'REJECTED']) {
      api.db.prepare('UPDATE users SET account_status = ?, decided_at = ? WHERE id = ?').run(status, status === 'REJECTED' ? NOW : null, ANDRES);
      for (const target of urls) {
        const r = await call(cookie, target);
        expect(problemOf(r), `${status} ${target[1]}`).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
        expect(r.text.replace(/"instance":"[^"]*"/, ''), `${status}`).toBe(baseline.text.replace(/"instance":"[^"]*"/, ''));
      }
    }
  });

  it('[INV-NOT16-002] toda respuesta (200, 401, 403, 404, 422, 429) lleva Cache-Control private, no-store y nosniff, Content-Type exacto y NUNCA ETag, Last-Modified ni 304', async () => {
    const cookie = await boot();
    await seed(rec(1));
    const responses = [
      await get(cookie, '/api/notifications'),
      await get(cookie, '/api/notifications/summary'),
      await post(cookie, `/api/notifications/${nid(1)}/read`),
      await post(cookie, '/api/notifications/read-all'),
      await get(null, '/api/notifications'),
      await post(cookie, '/api/notifications/read-all', { csrf: false }),
      await post(cookie, `/api/notifications/${nid(99)}/read`),
      await get(cookie, '/api/notifications?cursor=%24%24'),
      await api.call('GET', '/api/notifications', { cookie, headers: { 'if-none-match': '*', 'if-modified-since': 'Wed, 21 Oct 2026 07:28:00 GMT' }, ...NC }),
    ];
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 401, 403, 404, 422, 200]);
    for (const r of responses) {
      expect(r.headers['cache-control']).toBe('private, no-store');
      expect(r.headers['x-content-type-options']).toBe('nosniff');
      expect(r.headers['etag']).toBeUndefined();
      expect(r.headers['last-modified']).toBeUndefined();
      expect(r.headers['content-type']).toMatch(r.status >= 400 ? /^application\/problem\+json(; charset=utf-8)?$/ : /^application\/json(; charset=utf-8)?$/);
      expect(r.headers['access-control-allow-origin']).toBeUndefined();
    }
  });

  it('[REQ-NOT16-011] los errores usan la plantilla de ruta como instance: el id de la notificación no aparece en ningún cuerpo de error', async () => {
    const cookie = await boot();
    const r = await post(cookie, `/api/notifications/${nid(77)}/read`);
    expect(r.status).toBe(404);
    expect(r.text).not.toContain(nid(77));
    expect((r.json as { instance: string }).instance).toBe('/api/notifications/:notificationId/read');
  });
});

describe('T2220 limitador por usuario (NFR-016-005: 120/min lectura, 60/min mutación, 30/min de 404)', () => {
  it('[NFR-016-005] la lectura 121 en el minuto responde 429 ERR-RATE-LIMITED con Retry-After y las mismas cabeceras; otro usuario no se ve afectado', async () => {
    const cookie = await boot();
    const maria = await api.login('maria.v');
    for (let i = 0; i < 120; i += 1) expect((await get(cookie, '/api/notifications/summary')).status).toBe(200);
    const limited = await get(cookie, '/api/notifications/summary');
    expect(problemOf(limited)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(Number(limited.headers['retry-after'])).toBeLessThanOrEqual(60);
    expect(limited.headers['cache-control']).toBe('private, no-store');
    expect(limited.headers['x-content-type-options']).toBe('nosniff');
    expect((await get(maria, '/api/notifications/summary')).status).toBe(200);
    api.clock.setClock('2026-11-30', '2026-11-30T12:01:01.000Z'); // la ventana de un minuto se vació
    expect((await get(cookie, '/api/notifications/summary')).status).toBe(200);
  });

  it('[NFR-016-005] la mutación 61 responde 429; las lecturas tienen cubo propio y no consumen el de mutaciones', async () => {
    const cookie = await boot();
    for (let i = 0; i < 100; i += 1) await get(cookie, '/api/notifications/summary');
    for (let i = 0; i < 60; i += 1) expect((await post(cookie, '/api/notifications/read-all')).status).toBe(200);
    expect(problemOf(await post(cookie, '/api/notifications/read-all'))).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
  });

  it('[REQ-NOT16-011][orden 429 -> 404] los 404 cuentan: el 404 número 31 del minuto responde 429; con el cupo agotado un id inexistente da 429 (la cuota se consume ANTES de resolver el id)', async () => {
    const cookie = await boot();
    for (let i = 0; i < 30; i += 1) expect((await post(cookie, `/api/notifications/${nid(1000 + i)}/read`)).status, `404 #${i + 1}`).toBe(404);
    expect(problemOf(await post(cookie, `/api/notifications/${nid(2000)}/read`))).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(problemOf(await post(cookie, '/api/notifications/no-es-uuid/read'))).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
  });

  it('[NFR-016-005] el limitador es en memoria POR INSTANCIA con ventana móvil de 60 s y expone un cubo de lectura compartido por list, summary y preferences', () => {
    let nowMs = Date.parse(NOW);
    const limiter = new NotificationRateLimiter(() => nowMs);
    for (let i = 0; i < 120; i += 1) limiter.consume('READ', ANDRES);
    expect(() => limiter.consume('READ', ANDRES)).toThrow(/ERR-RATE-LIMITED/);
    expect(limiter.consume('READ', LUCIA)).toBeUndefined(); // otro usuario: cubo propio
    nowMs += 60_001;
    expect(limiter.consume('READ', ANDRES)).toBeUndefined(); // la ventana de 60 s se vació
    expect(NotificationRateLimiter.SCOPES).toEqual({ READ: ['list', 'summary', 'preferences'], MUTATE: ['read', 'read-all', 'put-preferences'], NOTFOUND: ['404'] });
  });
});

describe('T2220 registros sin identificadores (REQ-NOT16-011)', () => {
  it('[INV-NOT16-002] el registro de peticiones lleva la plantilla de ruta: nunca el id de la notificación ni el valor de ?cursor=', async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(chunk.toString('utf8'));
        done();
      },
    });
    const cookie = await boot({ ...cloudLoggerOptions({ databaseUrl: undefined }), stream });
    await seed(rec(1));
    const cursor = btoa(JSON.stringify({ createdAt: at(1, 1000), id: nid(1) })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await get(cookie, `/api/notifications?cursor=${cursor}`);
    await post(cookie, `/api/notifications/${nid(1)}/read`);
    await post(cookie, `/api/notifications/${nid(50)}/read`);
    const dump = lines.join('\n');
    expect(dump).toContain('/api/notifications/:notificationId/read');
    expect(dump).not.toContain(nid(1));
    expect(dump).not.toContain(nid(50));
    expect(dump).not.toContain(cursor);
    expect(dump).not.toContain('cursor=');
  });
});

describe('T2220 ids de CSPRNG (REQ-NOT16-001)', () => {
  it('[REQ-NOT16-001] el id del contrato es un UUID de 36 caracteres', async () => {
    const cookie = await boot();
    await seed(rec(1));
    const r = await get(cookie, '/api/notifications');
    const item = (r.json as { items: Array<{ id: string }> }).items[0];
    expect(item?.id).toMatch(UUID);
  });
});
