import { afterEach, describe, expect, it } from 'vitest';
import type { FixedClockAdapter } from '../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { adminKit } from '../fixtures/admin-fixtures.ts';
import { bootEnv, DELEGATE_ROOT_EMAIL, envOverUow, loginRoot, onboard, problemCode, type Backend, type Env, type Resp } from '../fixtures/admin-delegates-011.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL } from '../fixtures/concurrent-engines.ts';

/**
 * T3158 (021, Bloque P, [GH:#139]; contrato `admin-notifications` 0.1.0 DRAFT): `GET /api/admin/notifications/read-state` y `PUT /api/admin/notifications/read`.
 * 404 uniforme sin cookie de administracion o con `argos_session`; 403 ERR-AUTH-CSRF-REJECTED sin origen propio o sin `X-Argos-Request`; 422 ERR-SCHEMA-VALIDATION-FAILED
 * (events 1..200, clave REGISTRATION|DISPUTE:<id opaco>, createdAt ISO, sin propiedades extra ni claves repetidas); 200 `{marked:n}` idempotente (la primera lectura gana); el sujeto es la
 * sesion, nunca un `adminId` de la peticion; ventana de 90 dias por `createdAt` del evento; tope 500 del GET; los tres roles leen y escriben solo lo propio; la auditoria solo cuenta.
 * Orden de errores: 404, 403, 422. PostgreSQL real (H-LINK-P-PG-02) solo con TEST_DATABASE_URL (describe.skipIf al final).
 *
 * @implements REQ-ADM21-015, INV-021-014, EDGE-021-030, EDGE-021-034, EDGE-021-035
 */
let env: Env | null = null;
afterEach(async () => {
  await env?.close();
  env = null;
});

const BACKENDS: readonly Backend[] = ['memory', 'sqlite'];
const RECENT = '2026-11-04T10:00:00.000Z';
const OLD = '2026-07-01T00:00:00.000Z'; // mas de 90 dias antes del reloj fijo (2026-11-05)
const ev = (key: string, createdAt = RECENT) => ({ key, createdAt });
const readState = (e: Env, cookie: string | null, extra: Record<string, string> = {}): Promise<Resp> => e.call('GET', '/api/admin/notifications/read-state', { cookie, headers: extra });
const markRead = (e: Env, cookie: string | null, body: unknown, extra: Record<string, string> = {}): Promise<Resp> => e.call('PUT', '/api/admin/notifications/read', { cookie, body, headers: extra });
const keysOf = (r: Resp): string[] => (r.json as { readKeys: string[] }).readKeys;
const many = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ev(`REGISTRATION:r${String(from + i).padStart(4, '0')}`));

describe.each(BACKENDS)('T3158 estado leido de la campana de /admin (%s)', (backend) => {
  it('[EDGE-021-030] sin cookie de administracion o con argos_session: el 404 uniforme (antes que 403 y 422)', async () => {
    env = await bootEnv(backend);
    for (const cookie of [null, 'argos_session=intruso']) {
      const g = await readState(env, cookie);
      expect([g.status, g.text]).toEqual([404, 'Not Found']);
      for (const [body, extra] of [[{ events: [ev('REGISTRATION:a1')] }, {}], [{ adminId: 'x' }, {}], [{ events: [ev('REGISTRATION:a1')] }, { origin: 'https://evil.example' }]] as const) {
        const p = await markRead(env, cookie, body, extra);
        expect([p.status, p.text]).toEqual([404, 'Not Found']);
      }
    }
  });

  it('[REQ-ADM21-009][INV-021-014] 403 ERR-AUTH-CSRF-REJECTED con origen ajeno o sin X-Argos-Request, antes del 422 y sin escribir', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const foreign = await markRead(env, root, { events: [ev('REGISTRATION:a1')] }, { origin: 'https://evil.example' });
    expect([foreign.status, problemCode(foreign)]).toEqual([403, 'ERR-AUTH-CSRF-REJECTED']);
    const foreignBad = await markRead(env, root, { adminId: 'x' }, { origin: 'https://evil.example' });
    expect([foreignBad.status, problemCode(foreignBad)]).toEqual([403, 'ERR-AUTH-CSRF-REJECTED']);
    const noCsrf = await env.call('PUT', '/api/admin/notifications/read', { cookie: root, body: { events: [ev('REGISTRATION:a1')] }, csrf: false });
    expect(noCsrf.status).toBe(403);
    expect(keysOf(await readState(env, root))).toEqual([]);
  });

  it('[REQ-ADM21-015][INV-021-014] 422 ERR-SCHEMA-VALIDATION-FAILED: cuerpo no objeto o vacio, adminId o propiedad sobrante, claves repetidas, prefijo desconocido, clave mal formada, createdAt no ISO, 0 o mas de 200', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const bad: unknown[] = [
      undefined,
      [],
      'texto',
      {},
      { events: 'no' },
      { events: [] },
      { events: many(201) },
      { adminId: '00000000-0000-4000-8000-000000000001', events: [ev('REGISTRATION:a1')] },
      { events: [ev('REGISTRATION:a1')], extra: true },
      { events: [{ ...ev('REGISTRATION:a1'), adminId: 'x' }] },
      { events: [ev('REGISTRATION:a1'), ev('REGISTRATION:a1', '2026-11-03T10:00:00.000Z')] },
      { events: [ev('PET:a1')] },
      { events: [ev('registration:a1')] },
      { events: [ev('REGISTRATION:')] },
      { events: [ev('REGISTRATION:a b')] },
      { events: [ev('REGISTRATION:a@b.co')] },
      { events: [ev(`DISPUTE:${'x'.repeat(73)}`)] },
      { events: [{ key: 'DISPUTE:a1' }] },
      { events: [ev('DISPUTE:a1', 'ayer')] },
      { events: [ev('DISPUTE:a1', '2026-13-45T00:00:00.000Z')] },
      { events: [{ key: 7, createdAt: RECENT }] },
      { events: [null] },
    ];
    for (const body of bad) {
      const r = await markRead(env, root, body);
      expect([JSON.stringify(body)?.slice(0, 60), r.status, problemCode(r)]).toEqual([JSON.stringify(body)?.slice(0, 60), 422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
    expect(keysOf(await readState(env, root))).toEqual([]);
    const limit = await markRead(env, root, { events: many(200) });
    expect([limit.status, limit.json]).toEqual([200, { marked: 200 }]);
  });

  it('[REQ-ADM21-015][EDGE-021-035] 200 {marked:n} idempotente: la primera lectura gana, el reintento marca 0 y el GET lista una sola vez', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const empty = await readState(env, root);
    expect([empty.status, empty.json]).toEqual([200, { readKeys: [] }]);
    expect(String(empty.headers['cache-control'])).toContain('no-store');
    const first = await markRead(env, root, { events: [ev('REGISTRATION:a1'), ev('DISPUTE:d1')] });
    expect([first.status, first.json]).toEqual([200, { marked: 2 }]);
    expect(String(first.headers['cache-control'])).toContain('no-store');
    const retry = await markRead(env, root, { events: [ev('REGISTRATION:a1'), ev('DISPUTE:d1'), ev('DISPUTE:d2')] });
    expect(retry.json).toEqual({ marked: 1 });
    expect((await markRead(env, root, { events: [ev('DISPUTE:d2')] })).json).toEqual({ marked: 0 });
    const state = await readState(env, root);
    expect(keysOf(state).sort()).toEqual(['DISPUTE:d1', 'DISPUTE:d2', 'REGISTRATION:a1']);
    expect(state.text).not.toMatch(/adminId|readAt|read_at/);
  });

  it('[EDGE-021-034] ventana de 90 dias por createdAt del evento y tope de 500 claves en el GET', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    await markRead(env, root, { events: [ev('REGISTRATION:vieja', OLD), ev('REGISTRATION:reciente')] });
    expect(keysOf(await readState(env, root))).toEqual(['REGISTRATION:reciente']);
    for (const from of [0, 200, 400]) await markRead(env, root, { events: many(200, from) });
    const state = await readState(env, root);
    expect(keysOf(state)).toHaveLength(500);
    expect(new Set(keysOf(state)).size).toBe(500);
  });

  it('[REQ-ADM21-015][BAJA-1] createdAt: acepta hace 1 dia y la holgura de 5 minutos; rechaza 422 uno de dentro de 1 ano o pasada la holgura, sin escribir', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const now = env.clock.nowIsoTimestamp();
    const at = (ms: number) => new Date(Date.parse(now) + ms).toISOString();
    for (const future of [at(365 * 86_400_000), at(300_001)]) {
      const r = await markRead(env, root, { events: [ev('REGISTRATION:f1', future)] });
      expect([future, r.status, problemCode(r)]).toEqual([future, 422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
    expect(keysOf(await readState(env, root))).toEqual([]);
    const ok = await markRead(env, root, { events: [ev('REGISTRATION:ayer', at(-86_400_000)), ev('REGISTRATION:limite', at(300_000))] });
    expect([ok.status, ok.json]).toEqual([200, { marked: 2 }]);
  });

  it('[INV-021-014] los tres roles leen y escriben solo lo propio; dos administradores quedan aislados y un adminId de la peticion no cambia el sujeto', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const operator = await onboard(env, root, 'operador@example.test', 'OPERATOR');
    const support = await onboard(env, root, 'soporte@example.test', 'SUPPORT');
    expect((await markRead(env, root, { events: [ev('REGISTRATION:solo-root')] })).json).toEqual({ marked: 1 });
    expect((await markRead(env, operator.cookie, { events: [ev('REGISTRATION:solo-root'), ev('DISPUTE:solo-operator')] })).json).toEqual({ marked: 2 });
    expect((await markRead(env, support.cookie, { events: [ev('REGISTRATION:solo-support')] })).json).toEqual({ marked: 1 });
    expect(keysOf(await readState(env, root))).toEqual(['REGISTRATION:solo-root']);
    expect(keysOf(await readState(env, operator.cookie)).sort()).toEqual(['DISPUTE:solo-operator', 'REGISTRATION:solo-root']);
    expect(keysOf(await readState(env, support.cookie))).toEqual(['REGISTRATION:solo-support']);
    // un id ajeno por consulta o cuerpo no cambia el sujeto
    const viaQuery = await env.call('GET', `/api/admin/notifications/read-state?adminId=${'0'.repeat(8)}`, { cookie: support.cookie });
    expect(keysOf(viaQuery)).toEqual(['REGISTRATION:solo-support']);
  });

  it('[INV-021-014][NFR-021-010] la auditoria solo cuenta (accion + conteo), nunca claves; el GET no audita', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    await readState(env, root);
    await markRead(env, root, { events: [ev('REGISTRATION:secreta-1'), ev('DISPUTE:secreta-2')] });
    await markRead(env, root, { events: [ev('DISPUTE:secreta-2')] });
    if (env.db !== null) {
      const rows = env.db.prepare("SELECT action, object_ref FROM admin_audit_entries WHERE action = 'ADMIN_NOTIFICATIONS_MARKED_READ' ORDER BY occurred_at").all() as Array<{ action: string; object_ref: string }>;
      expect(rows.map((r) => r.object_ref)).toEqual(['2', '0']);
      expect(JSON.stringify(env.db.prepare('SELECT * FROM admin_audit_entries').all())).not.toContain('secreta');
    }
    expect(env.logs.join('\n')).not.toContain('secreta');
  });
});

/** H-LINK-P-PG-02: la misma superficie sobre PostgreSQL 17 real (esquema efimero por prueba); se omite sin TEST_DATABASE_URL. */
async function bootPostgres(): Promise<Env> {
  const engine = await createPostgresConcurrentEngine();
  const deps = engine.depsA();
  return envOverUow('postgres', engine.uowA, adminKit([DELEGATE_ROOT_EMAIL]), deps.clock as FixedClockAdapter, deps, () => engine.dispose());
}

describe.skipIf(TEST_DATABASE_URL === undefined || TEST_DATABASE_URL === '')('T3158 estado leido de la campana de /admin (PostgreSQL)', { timeout: 60_000 }, () => {
  it('[REQ-ADM21-015][EDGE-021-035] 200 con lectura de lo marcado; PUT idempotente: la segunda vez marca 0', async () => {
    env = await bootPostgres();
    const root = await loginRoot(env);
    const empty = await readState(env, root);
    expect([empty.status, empty.json]).toEqual([200, { readKeys: [] }]);
    const first = await markRead(env, root, { events: [ev('REGISTRATION:a1'), ev('DISPUTE:d1')] });
    expect([first.status, first.json]).toEqual([200, { marked: 2 }]);
    const again = await markRead(env, root, { events: [ev('REGISTRATION:a1'), ev('DISPUTE:d1')] });
    expect([again.status, again.json]).toEqual([200, { marked: 0 }]);
    const state = await readState(env, root);
    expect(state.status).toBe(200);
    expect(keysOf(state).sort()).toEqual(['DISPUTE:d1', 'REGISTRATION:a1']);
  });

  it('[EDGE-021-034] ventana de 90 dias por createdAt del evento', async () => {
    env = await bootPostgres();
    const root = await loginRoot(env);
    await markRead(env, root, { events: [ev('REGISTRATION:vieja', OLD), ev('REGISTRATION:reciente')] });
    expect(keysOf(await readState(env, root))).toEqual(['REGISTRATION:reciente']);
  });

  it('[INV-021-014] dos administradores quedan aislados', async () => {
    env = await bootPostgres();
    const root = await loginRoot(env);
    const operator = await onboard(env, root, 'operador@example.test', 'OPERATOR');
    expect((await markRead(env, root, { events: [ev('REGISTRATION:solo-root')] })).json).toEqual({ marked: 1 });
    expect((await markRead(env, operator.cookie, { events: [ev('REGISTRATION:solo-root'), ev('DISPUTE:solo-operator')] })).json).toEqual({ marked: 2 });
    expect(keysOf(await readState(env, root))).toEqual(['REGISTRATION:solo-root']);
    expect(keysOf(await readState(env, operator.cookie)).sort()).toEqual(['DISPUTE:solo-operator', 'REGISTRATION:solo-root']);
  });

  it('[EDGE-021-030] sin cookie: el 404 uniforme en GET y PUT', async () => {
    env = await bootPostgres();
    const g = await readState(env, null);
    expect([g.status, g.text]).toEqual([404, 'Not Found']);
    const p = await markRead(env, null, { events: [ev('REGISTRATION:a1')] });
    expect([p.status, p.text]).toEqual([404, 'Not Found']);
  });
});
