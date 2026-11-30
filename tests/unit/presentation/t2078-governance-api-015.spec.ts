/**
 * T2078 (Feature 015, Bloque F, [GH:#91]): clientes de /admin de la gobernanza (`governance-api.ts`) y de la edición del parámetro de ausencia (`parameters-api.ts`), con `fetch` simulado.
 * Un clic = grant de la acción + la acción; cancelar sin step-up; el valor completo del person_id solo en la respuesta de la asignación; nunca texto libre del servidor.
 * @implements REQ-ADM15-001, REQ-ADM15-002, REQ-ADM15-003, INV-ADM15-004, INV-ADM15-005, INV-ADM15-006
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cancelSoloArbitration,
  enableSoloArbitration,
  executeSoloArbitration,
  generatePersonId,
  getSoloArbitration,
  listAdministratorPersons,
  parseAssignment,
  parseSoloView,
  setAdministratorPersonId,
} from '../../../src/presentation/admin/governance-api.ts';
import { updateAbsenceParameter } from '../../../src/presentation/admin/parameters-api.ts';

interface Call {
  readonly url: string;
  readonly init: RequestInit;
}
interface Reply {
  readonly status: number;
  readonly body?: unknown;
  readonly problem?: boolean;
}
function stubFetch(replies: readonly Reply[], calls: Call[]): void {
  let index = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const next = replies[Math.min(index, replies.length - 1)]!;
      index += 1;
      const type = next.problem === true ? 'application/problem+json' : next.body === undefined ? 'text/plain' : 'application/json';
      return new Response(next.status === 204 || next.body === undefined ? null : JSON.stringify(next.body), { status: next.status, headers: { 'content-type': type } });
    }),
  );
}
afterEach(() => vi.unstubAllGlobals());

const DISPUTE = '11111111-1111-4111-8111-111111111111';
const ADMIN = '22222222-2222-4222-8222-222222222222';
const VIEW = { disputeId: DISPUTE, state: 'SOLO_ENABLED', activeAdminsWithPersonId: 1, dualControlRequired: false, outcome: 'REJECT', enabledAt: '2026-11-29T18:00:00.000Z', executesAfter: '2026-12-04T18:00:00.000Z', enableCount: 1, version: 3 };
const GRANT = { grantId: 'grant-abcdefgh', expiresAt: '2026-11-29T18:05:00.000Z' };
const headers = (call: Call): Record<string, string> => call.init.headers as Record<string, string>;

describe('T2078 lecturas de gobernanza', () => {
  it('[REQ-ADM15-003] getSoloArbitration es un GET sin cabecera de escritura y devuelve la vista tipada', async () => {
    const calls: Call[] = [];
    stubFetch([{ status: 200, body: VIEW }], calls);
    const result = await getSoloArbitration(DISPUTE);
    expect(result).toEqual({ kind: 'OK', value: VIEW });
    expect(calls[0]!.url).toBe(`/api/admin/disputes/${DISPUTE}/solo-arbitration`);
    expect(calls[0]!.init.method).toBe('GET');
    expect(calls[0]!.init.credentials).toBe('same-origin');
    expect(Object.keys(headers(calls[0]!))).toEqual(['Accept']);
  });

  it('[INV-ADM15-006] listAdministratorPersons conserva solo id, bandera y máscara; un elemento mal formado falla cerrado', async () => {
    const calls: Call[] = [];
    stubFetch([{ status: 200, body: [{ adminId: ADMIN, hasPersonId: true, personIdMasked: 'abc…xyz', email: 'x@example.com' }, { adminId: DISPUTE, hasPersonId: false, personIdMasked: null }] }], calls);
    const result = await listAdministratorPersons();
    expect(result).toEqual({ kind: 'OK', value: [{ delegateId: ADMIN, hasPersonId: true, personIdMasked: 'abc…xyz' }, { delegateId: DISPUTE, hasPersonId: false, personIdMasked: null }] });
    stubFetch([{ status: 200, body: [{ adminId: 'no-uuid', hasPersonId: true, personIdMasked: null }] }], []);
    expect(await listAdministratorPersons()).toEqual({ kind: 'FAILED' });
  });

  it('[REQ-ADM15-003] la vista rechaza estados, desenlaces y números fuera del contrato', () => {
    expect(parseSoloView(VIEW)?.state).toBe('SOLO_ENABLED');
    for (const bad of [{ ...VIEW, state: 'OTHER' }, { ...VIEW, outcome: 'END_CO_OWNERSHIP' }, { ...VIEW, version: -1 }, { ...VIEW, enableCount: 1.5 }, { ...VIEW, disputeId: 'x' }, { ...VIEW, dualControlRequired: 'no' }, null, 7]) {
      expect(parseSoloView(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe('T2078 acciones con step-up (un clic = grant + acción)', () => {
  it('[INV-ADM15-004][INV-ADM15-005] habilitar pide primero el grant de enable_solo ligado a la disputa y luego envía el desenlace sellado con la versión', async () => {
    const calls: Call[] = [];
    stubFetch([{ status: 200, body: GRANT }, { status: 200, body: VIEW }], calls);
    const result = await enableSoloArbitration(DISPUTE, { outcome: 'ADD_CO_OWNER', reason: 'Evidencia revisada', expectedVersion: 2 });
    expect(result.kind).toBe('OK');
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual(['POST /api/admin/governance/step-up', `POST /api/admin/disputes/${DISPUTE}/solo-arbitration`]);
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ action: 'enable_solo', targetId: DISPUTE });
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ reason: 'Evidencia revisada', outcome: 'ADD_CO_OWNER', stepUpGrantId: GRANT.grantId, expectedVersion: 2 });
    expect(headers(calls[1]!)['X-Argos-Request']).toBe('1');
  });

  it('[INV-ADM15-004] ejecutar usa su propio grant (execute_solo), no lleva desenlace y se detiene si el grant falla', async () => {
    const calls: Call[] = [];
    stubFetch([{ status: 200, body: GRANT }, { status: 200, body: { ...VIEW, state: 'EXECUTED' } }], calls);
    expect((await executeSoloArbitration(DISPUTE, 3)).kind).toBe('OK');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ action: 'execute_solo', targetId: DISPUTE });
    expect(calls[1]!.url).toBe(`/api/admin/disputes/${DISPUTE}/solo-arbitration/execute`);
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ stepUpGrantId: GRANT.grantId, expectedVersion: 3 });

    const denied: Call[] = [];
    stubFetch([{ status: 403, problem: true, body: { title: 'Forbidden' } }], denied);
    expect(await executeSoloArbitration(DISPUTE, 3)).toEqual({ kind: 'FORBIDDEN' });
    expect(denied).toHaveLength(1);
  });

  it('[INV-ADM15-004] un 429 al pedir el grant llega como RATE_LIMITED y no se envía la acción', async () => {
    const calls: Call[] = [];
    stubFetch([{ status: 429, problem: true, body: { code: 'ERR-RATE-LIMITED' } }], calls);
    expect(await enableSoloArbitration(DISPUTE, { outcome: 'REJECT', reason: 'x', expectedVersion: 0 })).toEqual({ kind: 'RATE_LIMITED' });
    expect(calls).toHaveLength(1);
  });

  it('[H-12] cancelar es un DELETE sin step-up (una sola llamada) y acepta el 204', async () => {
    const calls: Call[] = [];
    stubFetch([{ status: 204 }], calls);
    expect(await cancelSoloArbitration(DISPUTE)).toEqual({ kind: 'OK', value: true });
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([`DELETE /api/admin/disputes/${DISPUTE}/solo-arbitration`]);
    expect(headers(calls[0]!)['X-Argos-Request']).toBe('1');
    expect(calls[0]!.init.body).toBeUndefined();
  });

  it('[INV-ADM15-006] asignar el person_id pide el grant de set_person_id ligado a la fila y entrega el valor completo solo en esa respuesta; el motivo viaja solo si existe', async () => {
    const calls: Call[] = [];
    stubFetch([{ status: 200, body: GRANT }, { status: 200, body: { adminId: ADMIN, hasPersonId: true, personIdMasked: 'abc…xyz', personId: 'abcdefghijklmnopqrstuvwx' } }], calls);
    const result = await setAdministratorPersonId(ADMIN, 'abcdefghijklmnopqrstuvwx', null);
    expect(result).toEqual({ kind: 'OK', value: { delegateId: ADMIN, hasPersonId: true, personIdMasked: 'abc…xyz', personId: 'abcdefghijklmnopqrstuvwx' } });
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ action: 'set_person_id', targetId: ADMIN });
    expect(calls[1]!.url).toBe(`/api/admin/administrators/${ADMIN}/person-id`);
    expect(calls[1]!.init.method).toBe('PUT');
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ personId: 'abcdefghijklmnopqrstuvwx', stepUpGrantId: GRANT.grantId });
    const again: Call[] = [];
    stubFetch([{ status: 200, body: GRANT }, { status: 200, body: { adminId: ADMIN, hasPersonId: true, personIdMasked: null, personId: 'otro-valor-1234' } }], again);
    await setAdministratorPersonId(ADMIN, 'otro-valor-1234', 'Cambio de persona');
    expect(JSON.parse(String(again[1]!.init.body))).toEqual({ personId: 'otro-valor-1234', stepUpGrantId: GRANT.grantId, reason: 'Cambio de persona' });
    expect(parseAssignment({ adminId: ADMIN, hasPersonId: true, personIdMasked: null })).toBeNull();
  });
});

describe('T2078 mapeo de estados HTTP', () => {
  const cases: ReadonlyArray<readonly [string, Reply, unknown]> = [
    ['401', { status: 401, problem: true, body: { code: 'ERR-AUTH-UNAUTHENTICATED' } }, { kind: 'SESSION_LOST' }],
    ['404 de texto plano = sesión perdida', { status: 404 }, { kind: 'SESSION_LOST' }],
    ['404 problem+json = no existe', { status: 404, problem: true, body: { title: 'Not Found' } }, { kind: 'NOT_FOUND' }],
    ['403 genérico', { status: 403, problem: true, body: { title: 'Forbidden' } }, { kind: 'FORBIDDEN' }],
    ['409 de versión', { status: 409, problem: true, body: { code: 'ERR-OWN12-STALE' } }, { kind: 'STALE' }],
    ['409 sin código', { status: 409, problem: true, body: {} }, { kind: 'STALE' }],
    ['409 control dual', { status: 409, problem: true, body: { code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' } }, { kind: 'CONFLICT', code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' }],
    ['409 límite', { status: 409, problem: true, body: { code: 'ERR-ADM15-SOLO-LIMIT' } }, { kind: 'CONFLICT', code: 'ERR-ADM15-SOLO-LIMIT' }],
    ['409 ventana abierta', { status: 409, problem: true, body: { code: 'ERR-ADM15-SOLO-WINDOW-OPEN' } }, { kind: 'CONFLICT', code: 'ERR-ADM15-SOLO-WINDOW-OPEN' }],
    ['409 identificador tomado', { status: 409, problem: true, body: { code: 'ERR-ADM15-PERSON-ID-TAKEN' } }, { kind: 'CONFLICT', code: 'ERR-ADM15-PERSON-ID-TAKEN' }],
    ['422', { status: 422, problem: true, body: { code: 'ERR-SCHEMA-VALIDATION-FAILED' } }, { kind: 'INVALID' }],
    ['429', { status: 429, problem: true, body: { code: 'ERR-RATE-LIMITED' } }, { kind: 'RATE_LIMITED' }],
    ['500', { status: 500 }, { kind: 'FAILED' }],
  ];
  it.each(cases)('[REQ-ADM15-003] %s', async (_name, reply, expected) => {
    stubFetch([reply], []);
    expect(await getSoloArbitration(DISPUTE)).toEqual(expected);
  });

  it('[REQ-ADM15-003] un fallo de red es FAILED y nunca lanza', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('red caída'))));
    expect(await getSoloArbitration(DISPUTE)).toEqual({ kind: 'FAILED' });
  });
});

describe('T2078 «Generar» identificador de persona', () => {
  it('[INV-ADM15-006] produce 24 caracteres base64url y no repite valor', () => {
    const first = generatePersonId();
    expect(first).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(generatePersonId()).not.toBe(first);
  });
});

describe('T2078 parámetro care.absence_min_inactive_days', () => {
  const PARAM = { key: 'care.absence_min_inactive_days', valueType: 'INTEGER', value: '45', default: '30', source: 'DATABASE', constraints: { min: 14, max: 180 }, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"etag-abcdefgh"' };
  it('[REQ-ADM15-001] el valor viaja como entero JSON con If-Match; el motivo solo si existe', async () => {
    const calls: Call[] = [];
    stubFetch([{ status: 200, body: PARAM }, { status: 200, body: PARAM }], calls);
    expect((await updateAbsenceParameter(45, null, '"etag-abcdefgh"')).kind).toBe('OK');
    expect((await updateAbsenceParameter(20, 'Ajuste de política', '"etag-abcdefgh"')).kind).toBe('OK');
    expect(calls[0]!.url).toBe('/api/admin/parameters/care.absence_min_inactive_days');
    expect(calls[0]!.init.method).toBe('PUT');
    expect(headers(calls[0]!)['If-Match']).toBe('"etag-abcdefgh"');
    expect(headers(calls[0]!)['X-Argos-Request']).toBe('1');
    expect(String(calls[0]!.init.body)).toBe('{"value":45}');
    expect(String(calls[1]!.init.body)).toBe('{"value":20,"reason":"Ajuste de política"}');
  });

  it.each([
    [{ status: 412, problem: true, body: {} }, 'PRECONDITION'],
    [{ status: 403, problem: true, body: {} }, 'FORBIDDEN'],
    [{ status: 429, problem: true, body: {} }, 'RATE_LIMITED'],
    [{ status: 422, problem: true, body: { code: 'ERR-ADM15-PARAM-OUT-OF-RANGE' } }, 'OUT_OF_RANGE'],
    [{ status: 422, problem: true, body: { code: 'ERR-SCHEMA-VALIDATION-FAILED' } }, 'INVALID'],
    [{ status: 404 }, 'SESSION_LOST'],
    [{ status: 500 }, 'FAILED'],
  ] as const)('[REQ-ADM15-001] %j -> %s', async (reply, kind) => {
    stubFetch([reply], []);
    expect((await updateAbsenceParameter(20, 'x', '"etag-abcdefgh"')).kind).toBe(kind);
  });
});
