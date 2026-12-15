import { afterEach, describe, expect, it } from 'vitest';
import { addAdmin, bootGov, problem, setNow, type Gov } from '../../fixtures/admin-governance-015.ts';
import { PASSWORDS } from '../../fixtures/application-harness.ts';
import { runNotificationSweep } from '../../../src/application/use-cases/notification-sweep.ts';
import { activeUserIncrements, bogotaDay, parseUsageRange, retentionCutoffDay } from '../../../src/domain/admin/usage-stats.ts';
import { memoryUsageCounterRepository } from '../../../src/infrastructure/persistence/memory/in-memory-usage-counter-024.ts';

/**
 * T4132..T4138 (Feature 024, Bloque M, [GH:#181]; contrato admin-usage-stats 0.1.0 APPROVED): contadores diarios agregados, instrumentacion best-effort, usuarios activos por conteo en la escritura,
 * GET /api/admin/stats/usage (SUPER_ADMIN y OPERATOR; SUPPORT 403), rango maximo de 366 dias, purga de 24 meses y ausencia de identificadores de persona.
 * REQ-EST24-001..005, INV-024-003, EDGE-024-017, EDGE-024-033, EDGE-024-034, EDGE-024-035, EDGE-024-036, ERR-EST24-RANGE-INVALID, SC-024-012.
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

interface Totals {
  from: string;
  to: string;
  totals: { metric: string; total: number }[];
  days: { day: string; totals: { metric: string; total: number }[] }[];
}
const stats = (h: Gov, who: { cookie: string }, query: string) => h.call(who, 'GET', `/api/admin/stats/usage?${query}`);
const totalOf = (body: Totals, metric: string): number => body.totals.find((t) => t.metric === metric)?.total ?? -1;
const rawTotal = (h: Gov, metric: string, day?: string): number =>
  Number(h.api.db.prepare(`SELECT COALESCE(SUM(total), 0) AS t FROM usage_daily_counters WHERE metric = ? ${day === undefined ? '' : 'AND day = ?'}`).pluck().get(...(day === undefined ? [metric] : [metric, day])));
const NEW_PET = { name: 'Lucía', species: 'CANINE', breed: 'Mestiza', birthDate: '2024-03-01', sex: 'FEMALE', avatarUrl: null };

describe('T4138 reglas puras (dia civil de Bogota, rango, retencion, activos) [EDGE-024-034, EDGE-024-035, REQ-EST24-005]', () => {
  it('el dia civil es el de America/Bogota (UTC-5) [EDGE-024-034, EDGE-024-035, REQ-EST24-005]', () => {
    expect(bogotaDay('2026-11-05T04:59:00.000Z')).toBe('2026-11-04');
    expect(bogotaDay('2026-11-05T05:00:00.000Z')).toBe('2026-11-05');
  });
  it('rango: 366 dias se acepta; 367, from > to y fechas no ISO se rechazan', () => {
    expect(parseUsageRange('2026-01-01', '2026-01-01')).toEqual({ ok: true, from: '2026-01-01', to: '2026-01-01', days: 1 });
    expect(parseUsageRange('2025-12-31', '2026-12-31')).toMatchObject({ ok: true, days: 366 });
    expect(parseUsageRange('2025-12-30', '2026-12-31').ok).toBe(false);
    expect(parseUsageRange('2026-02-02', '2026-02-01').ok).toBe(false);
    for (const bad of ['2026-13-01', '2026-02-30', '01/02/2026', '', undefined, 20260101]) expect(parseUsageRange(bad, '2026-12-31').ok, String(bad)).toBe(false);
  });
  it('retencion: se conserva desde hoy menos 24 meses (ajuste a fin de mes)', () => {
    expect(retentionCutoffDay('2026-11-05T12:00:00.000Z')).toBe('2024-11-05');
    expect(retentionCutoffDay('2026-02-28T12:00:00.000Z')).toBe('2024-02-28');
    expect(retentionCutoffDay('2028-02-29T12:00:00.000Z')).toBe('2026-02-28');
  });
  it('usuarios activos: una vez por dia y por mes civil', () => {
    expect(activeUserIncrements(null, '2026-11-05T12:00:00.000Z')).toEqual({ daily: true, monthly: true });
    expect(activeUserIncrements('2026-11-05T13:00:00.000Z', '2026-11-05T18:00:00.000Z')).toEqual({ daily: false, monthly: false });
    expect(activeUserIncrements('2026-11-05T13:00:00.000Z', '2026-11-06T13:00:00.000Z')).toEqual({ daily: true, monthly: false });
    expect(activeUserIncrements('2026-11-30T13:00:00.000Z', '2026-12-01T13:00:00.000Z')).toEqual({ daily: true, monthly: true });
    expect(activeUserIncrements('2026-12-01T03:00:00.000Z', '2026-12-01T12:00:00.000Z')).toEqual({ daily: true, monthly: true }); // 03:00Z = 30 nov en Bogota
  });
  it('el repositorio en memoria suma, filtra por rango y purga como SQLite', async () => {
    const repo = memoryUsageCounterRepository({});
    await repo.increment('2026-01-01', 'LOGINS', 2);
    await repo.increment('2026-01-01', 'LOGINS', 3);
    await repo.increment('2026-01-02', 'PETS_CREATED', 1);
    expect(await repo.readRange('2026-01-01', '2026-01-01')).toEqual([{ day: '2026-01-01', metric: 'LOGINS', total: 5 }]);
    expect(await repo.purgeBefore('2026-01-02')).toBe(1);
    expect((await repo.readRange('2025-01-01', '2026-12-31')).map((r) => r.metric)).toEqual(['PETS_CREATED']);
  });
});

describe('T4133/T4134 conteo e instrumentacion [REQ-EST24-001, REQ-EST24-002, EDGE-024-017, EDGE-024-033]', () => {
  it('inicios de sesion y mascotas creadas suben su contador del dia; el incremento concurrente es exacto [EDGE-024-033, REQ-EST24-001, REQ-EST24-002]', async () => {
    g = await bootGov();
    const day = '2026-11-05';
    const logins = rawTotal(g, 'LOGINS', day);
    const pets = rawTotal(g, 'PETS_CREATED', day);
    expect(logins).toBe(2); // maria y andres (la sesion de admin no cuenta: solo cuentas de la app)
    expect(pets).toBe(2);
    await g.api.login('maria.v');
    expect(rawTotal(g, 'LOGINS', day)).toBe(logins + 1);
    expect((await g.api.call('POST', '/api/pets', { cookie: g.maria, body: { ...NEW_PET, name: 'Mora' }, contract: false })).status).toBe(201);
    expect(rawTotal(g, 'PETS_CREATED', day)).toBe(pets + 1);
    const before = rawTotal(g, 'CARE_ACTIONS', day);
    await Promise.all(Array.from({ length: 25 }, () => g!.api.deps.uow.runInTransaction((r) => r.usageCounters.increment(day, 'CARE_ACTIONS', 1))));
    expect(rawTotal(g, 'CARE_ACTIONS', day)).toBe(before + 25);
  });

  it('EDGE-024-017: con la tabla de contadores rota, el inicio de sesion y la creacion de mascotas terminan bien', async () => {
    g = await bootGov();
    g.api.db.prepare('DROP TABLE usage_daily_counters').run();
    const login = await g.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: PASSWORDS['maria.v'] }, contract: false });
    expect(login.status).toBe(200);
    expect((await g.api.call('POST', '/api/pets', { cookie: g.maria, body: { ...NEW_PET, name: 'Sola' }, contract: false })).status).toBe(201);
  });

  it('INV-024-003: la tabla solo guarda dia, metrica y total (ninguna columna de persona)', async () => {
    g = await bootGov();
    const columns = (g.api.db.prepare("SELECT name FROM pragma_table_info('usage_daily_counters')").all() as { name: string }[]).map((c) => c.name);
    expect(columns).toEqual(['day', 'metric', 'total']);
  });
});

describe('T4135 usuarios activos por conteo en la escritura [REQ-EST24-003, EDGE-024-034, EDGE-024-036]', () => {
  it('dos accesos el mismo dia cuentan 1; el dia civil siguiente cuenta otro; el mes solo cambia con el mes [EDGE-024-036, REQ-EST24-003]', async () => {
    g = await bootGov();
    g.api.db.prepare('UPDATE users SET last_active_at = NULL').run();
    g.api.db.prepare('DELETE FROM usage_daily_counters').run();
    const visit = async (iso: string): Promise<void> => {
      setNow(g!, iso);
      const login = await g!.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: PASSWORDS['maria.v'] }, contract: false });
      const cookie = ([] as string[]).concat(login.headers['set-cookie'] as string | string[])[0]!.split(';')[0]!;
      expect((await g!.api.call('GET', '/api/pets', { cookie, contract: false })).status).toBe(200);
    };
    await visit('2026-11-05T15:00:00.000Z');
    await visit('2026-11-05T18:00:00.000Z');
    expect([rawTotal(g, 'ACTIVE_USERS_DAILY', '2026-11-05'), rawTotal(g, 'ACTIVE_USERS_MONTHLY', '2026-11-05')]).toEqual([1, 1]);
    await visit('2026-11-06T15:00:00.000Z');
    expect([rawTotal(g, 'ACTIVE_USERS_DAILY', '2026-11-06'), rawTotal(g, 'ACTIVE_USERS_MONTHLY', '2026-11-06')]).toEqual([1, 0]);
    await visit('2026-12-01T15:00:00.000Z');
    expect([rawTotal(g, 'ACTIVE_USERS_DAILY', '2026-12-01'), rawTotal(g, 'ACTIVE_USERS_MONTHLY', '2026-12-01')]).toEqual([1, 1]);
  });
});

describe('T4136 GET /api/admin/stats/usage [REQ-EST24-004, INV-024-003, SC-024-012, ERR-EST24-RANGE-INVALID]', () => {
  it('SUPER_ADMIN y OPERATOR leen totales; SUPPORT 403; sin sesion 404; no-store; solo metrica y total [REQ-EST24-004, SC-024-012]', async () => {
    g = await bootGov();
    const operator = await addAdmin(g, 'OPERATOR', 'op');
    const support = await addAdmin(g, 'SUPPORT', 'sp');
    const root = await stats(g, g.root, 'from=2026-11-05&to=2026-11-05');
    expect([root.status, root.headers['cache-control']]).toEqual([200, 'no-store']);
    const body = root.json as Totals;
    expect(body.days).toEqual([]);
    expect(totalOf(body, 'PETS_CREATED')).toBe(2);
    expect(body.totals).toHaveLength(15);
    for (const row of body.totals) expect(Object.keys(row).sort()).toEqual(['metric', 'total']);
    expect((await stats(g, operator, 'from=2026-11-05&to=2026-11-05')).status).toBe(200);
    expect(problem(await stats(g, support, 'from=2026-11-05&to=2026-11-05')).status).toBe(403);
    expect((await stats(g, { cookie: '' }, 'from=2026-11-05&to=2026-11-05')).status).toBe(404);
    expect(root.text).not.toMatch(/maria|andres|@|username/i);
  });

  it('granularity=DAY devuelve los dias con datos; dias sin datos no aparecen y el total cuenta 0', async () => {
    g = await bootGov();
    const res = await stats(g, g.root, 'from=2026-11-01&to=2026-11-30&granularity=DAY');
    const body = res.json as Totals;
    expect(body.days.map((d) => d.day)).toEqual(['2026-11-05']);
    expect(totalOf(body, 'LINKS_QR')).toBe(0);
    const empty = (await stats(g, g.root, 'from=2025-01-01&to=2025-01-31')).json as Totals;
    expect(empty.totals.every((t) => t.total === 0)).toBe(true);
  });

  it('rango: 366 dias ok; 367, from > to y fechas no ISO responden 422 ERR-EST24-RANGE-INVALID', async () => {
    g = await bootGov();
    expect((await stats(g, g.root, 'from=2025-12-31&to=2026-12-31')).status).toBe(200);
    for (const query of ['from=2025-12-30&to=2026-12-31', 'from=2026-11-06&to=2026-11-05', 'from=hoy&to=ayer', 'from=2026-11-05', 'from=2026-02-30&to=2026-03-01', 'from=2026-11-05&to=2026-11-05&granularity=HORA']) {
      expect(problem(await stats(g, g.root, query)), query).toEqual({ status: 422, code: 'ERR-EST24-RANGE-INVALID' });
    }
  });

  it('el usuario normal no tiene ninguna ruta que lea el recurso (INV-024-003)', async () => {
    g = await bootGov();
    expect([200, 401, 403, 404]).toContain((await g.api.call('GET', '/api/admin/stats/usage?from=2026-11-05&to=2026-11-05', { cookie: g.maria, contract: false })).status);
    expect((await g.api.call('GET', '/api/admin/stats/usage?from=2026-11-05&to=2026-11-05', { cookie: g.maria, contract: false })).status).not.toBe(200);
    expect((await g.api.call('GET', '/api/stats/usage?from=2026-11-05&to=2026-11-05', { cookie: g.maria, contract: false })).status).toBe(404);
  });
});

describe('T4137 purga a 24 meses en el barrido [REQ-EST24-005]', () => {
  it('el barrido borra los dias anteriores a hoy menos 24 meses y conserva el resto', async () => {
    g = await bootGov();
    const insert = g.api.db.prepare("INSERT INTO usage_daily_counters (day, metric, total) VALUES (?, 'LOGINS', 7)");
    for (const day of ['2024-11-04', '2024-11-05', '2026-01-01']) insert.run(day);
    await runNotificationSweep(g.api.deps);
    expect(g.api.db.prepare("SELECT day FROM usage_daily_counters WHERE metric = 'LOGINS' AND total = 7 ORDER BY day").pluck().all()).toEqual(['2024-11-05', '2026-01-01']);
  });
});
