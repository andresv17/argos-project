import { afterEach, describe, expect, it } from 'vitest';
import { bootGov, problem, setNow, type Gov } from '../../fixtures/admin-governance-015.ts';
import { PASSWORDS } from '../../fixtures/application-harness.ts';
import { activityWriteWindow } from '../../../src/domain/admin/user-activity.ts';
import { sqliteUserActivityRepository } from '../../../src/infrastructure/persistence/sqlite/sqlite-admin-users-024.ts';
import { postgresUserActivityRepository } from '../../../src/infrastructure/persistence/postgres/postgres-admin-users-024.ts';
import { purgeUserExistenceTrace } from '../../../src/application/use-cases/user-existence-trace-maintenance.ts';
import { sceneQuotaKeyInput } from '../../../src/domain/scene/scene-quota-key.ts';

/**
 * Correcciones del Bloque B (Feature 024, [GH:#179]) tras las actas /lock y /trinity (2026-12-14): aislamiento de `touch` en la transaccion de autenticacion (SAVEPOINT en PostgreSQL, orden usuario -> sesion),
 * concurrencia en SQLite, purga a 36 meses, cursor ajeno y `limit=050`, SCENES en EDGE-024-003. REQ-USR24-001, REQ-USR24-003, REQ-USR24-007, EDGE-024-003, EDGE-024-022, EDGE-024-023, EDGE-024-027.
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const idOf = (h: Gov, username: string): string => (h.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
const cookieOf = (login: { headers: Record<string, unknown> }): string => ([] as string[]).concat(login.headers['set-cookie'] as string | string[])[0]!.split(';')[0]!;
const history = (h: Gov, userRef: string, query = '') => h.call(h.root, 'GET', `/api/admin/users/${userRef}/quota-resets${query}`);
const resetQuota = (h: Gov, userRef: string, feature = 'ASSISTANT') => h.call(h.root, 'POST', `/api/admin/users/${userRef}/quota/reset`, { feature, confirm: true });
const sessionData = (h: Gov, userId: string): string[] => (h.api.db.prepare('SELECT data FROM sessions WHERE user_id = ? ORDER BY token_hash').all(userId) as Array<{ data: string }>).map((r) => r.data);

describe('lock MEDIA-2/MEDIA-3: fallo de la escritura de actividad en la transaccion de autenticacion', () => {
  it('con `touch` fallando (trigger que aborta el UPDATE de last_active_at) la renovacion de la sesion sigue OK y se persiste', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    g.api.db.prepare('UPDATE users SET last_active_at = NULL').run();
    const login = await g.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: PASSWORDS['maria.v'] }, contract: false });
    const cookie = cookieOf(login);
    g.api.db.exec("CREATE TRIGGER fallo_touch BEFORE UPDATE OF last_active_at ON users BEGIN SELECT RAISE(ABORT, 'fallo inyectado'); END");
    const before = sessionData(g, maria);
    setNow(g, '2026-11-05T12:20:00.000Z');
    const res = await g.api.call('GET', '/api/pets', { cookie, contract: false });
    expect(res.status).toBe(200);
    expect(g.api.db.prepare('SELECT last_active_at FROM users WHERE id = ?').pluck().get(maria)).toBeNull();
    expect(sessionData(g, maria)).not.toEqual(before); // la renovacion (lastActivityAt) si se guardo pese al fallo de touch
    expect((await g.api.call('GET', '/api/pets', { cookie, contract: false })).status).toBe(200);
  });

  it('PostgreSQL (cliente simulado): `touch` va en SAVEPOINT; si el UPDATE falla se revierte al punto, se libera y el error se propaga (la transaccion no queda abortada)', async () => {
    const queries: string[] = [];
    const client = {
      release() {},
      async query(text: string) {
        queries.push(text.split(' ').slice(0, 3).join(' '));
        if (text.startsWith('WITH prev')) throw new Error('statement timeout');
        return { rows: [], rowCount: 0 };
      },
    };
    const repo = postgresUserActivityRepository(client as never);
    await expect(repo.touch('u1', activityWriteWindow('2026-11-05T12:00:00.000Z'))).rejects.toThrow('statement timeout');
    expect(queries).toEqual(['SAVEPOINT user_activity_touch', 'WITH prev AS', 'ROLLBACK TO SAVEPOINT', 'RELEASE SAVEPOINT user_activity_touch']);
    queries.length = 0;
    const ok = { release() {}, async query(text: string) { queries.push(text.split(' ').slice(0, 2).join(' ')); return { rows: text.startsWith('WITH prev') ? [{ previous: null }] : [], rowCount: 1 }; } };
    expect(await postgresUserActivityRepository(ok as never).touch('u1', activityWriteWindow('2026-11-05T12:00:00.000Z'))).toEqual({ written: true, previous: null });
    expect(queries).toEqual(['SAVEPOINT user_activity_touch', 'WITH prev', 'RELEASE SAVEPOINT']);
  });
});

describe('lock H-4: escritura de last_active_at (SQLite, repositorio directo)', () => {
  it('dos `touch` en la misma hora (secuencial y con Promise.all) escriben una sola vez y el valor no retrocede', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    g.api.db.prepare('UPDATE users SET last_active_at = NULL').run();
    const repo = sqliteUserActivityRepository(g.api.db);
    expect((await repo.touch(maria, activityWriteWindow('2026-11-05T12:05:00.000Z'))).written).toBe(true);
    expect((await repo.touch(maria, activityWriteWindow('2026-11-05T12:40:00.000Z'))).written).toBe(false);
    const both = await Promise.all([repo.touch(maria, activityWriteWindow('2026-11-05T12:50:00.000Z')), repo.touch(maria, activityWriteWindow('2026-11-05T12:55:00.000Z'))]);
    expect(both.map((r) => r.written)).toEqual([false, false]);
    expect(g.api.db.prepare('SELECT last_active_at FROM users WHERE id = ?').pluck().get(maria)).toBe('2026-11-05T12:05:00.000Z');
    // Una escritura mas antigua que la guardada nunca la sobrescribe (monotonia).
    expect((await repo.touch(maria, activityWriteWindow('2026-11-05T11:00:00.000Z'))).written).toBe(false);
    expect(g.api.db.prepare('SELECT last_active_at FROM users WHERE id = ?').pluck().get(maria)).toBe('2026-11-05T12:05:00.000Z');
  });

  it('cambio de dia civil de Bogota con secuencia 04:59:59.9 -> 05:00:00.1 (misma hora, dias distintos): dos escrituras en orden; en paralelo el valor final es el mas reciente', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    const repo = sqliteUserActivityRepository(g.api.db);
    g.api.db.prepare('UPDATE users SET last_active_at = NULL').run();
    expect((await repo.touch(maria, activityWriteWindow('2026-11-06T04:59:59.900Z'))).written).toBe(true);
    expect((await repo.touch(maria, activityWriteWindow('2026-11-06T05:00:00.100Z'))).written).toBe(true);
    expect(g.api.db.prepare('SELECT last_active_at FROM users WHERE id = ?').pluck().get(maria)).toBe('2026-11-06T05:00:00.000Z');
    expect((await repo.touch(maria, activityWriteWindow('2026-11-06T05:30:00.000Z'))).written).toBe(false);
    g.api.db.prepare('UPDATE users SET last_active_at = NULL').run();
    await Promise.all([repo.touch(maria, activityWriteWindow('2026-11-06T04:59:59.900Z')), repo.touch(maria, activityWriteWindow('2026-11-06T05:00:00.100Z'))]);
    expect(g.api.db.prepare('SELECT last_active_at FROM users WHERE id = ?').pluck().get(maria)).toBe('2026-11-06T05:00:00.000Z');
  });
});

describe('lock H-6: baja y reinicio simultaneos (SQLite, BEGIN IMMEDIATE)', () => {
  it('Promise.all de la baja y el reinicio del mismo usuario termina coherente: ninguna fila del historial conserva users.id y la cuenta desaparece', async () => {
    g = await bootGov();
    const reg = await g.api.call('POST', '/api/auth/register', { body: { username: 'baja.carrera', displayName: 'baja.carrera', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'baja.carrera@outlook.com', adultDeclaration: true, termsAccepted: true }, contract: false });
    expect(reg.status).toBe(201);
    const id = idOf(g, 'baja.carrera');
    expect((await g.call(g.root, 'POST', `/api/admin/registrations/${id}/approve`)).status).toBe(200);
    const grant = await g.call(g.root, 'POST', '/api/admin/governance/step-up', { action: 'deactivate_user', targetId: id });
    const stepUpGrantId = (grant.json as { grantId: string }).grantId;
    const [baja, reinicio] = await Promise.all([
      g.call(g.root, 'POST', `/api/admin/users/${id}/deactivate`, { stepUpGrantId, confirm: true, confirmUsername: 'baja.carrera', reason: 'OWNER_REQUEST' }),
      resetQuota(g, id),
    ]);
    expect(baja.status).toBe(200);
    expect([200, 404]).toContain(reinicio.status); // reinicio antes de la baja (200, queda anonimizado) o despues (404)
    expect(g.api.db.prepare('SELECT count(*) FROM users WHERE id = ?').pluck().get(id)).toBe(0);
    expect(g.api.db.prepare('SELECT count(*) FROM admin_quota_reset_log WHERE target_ref = ?').pluck().get(id)).toBe(0);
    expect(g.api.db.prepare('SELECT count(*) FROM admin_quota_reset_log').pluck().get()).toBe(reinicio.status === 200 ? 1 : 0);
  });
});

describe('lock H-10: purga a 36 meses del historial de reinicios', () => {
  it('purgeUserExistenceTrace borra solo las filas con purge_after vencida (aun anonimizadas) y conserva las vigentes', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    expect((await resetQuota(g, maria)).status).toBe(200);
    expect((await resetQuota(g, maria, 'SUGGESTIONS')).status).toBe(200);
    expect(await purgeUserExistenceTrace(g.api.deps)).toBe(0);
    expect(g.api.db.prepare('SELECT purge_after FROM admin_quota_reset_log').pluck().get()).toBe('2029-11-05T12:00:00.000Z');
    g.api.db.prepare("UPDATE admin_quota_reset_log SET target_ref = NULL, purge_after = '2026-11-05T11:59:59.000Z' WHERE feature = 'ASSISTANT'").run();
    expect(await purgeUserExistenceTrace(g.api.deps)).toBe(1);
    expect(g.api.db.prepare('SELECT feature FROM admin_quota_reset_log').pluck().all()).toEqual(['SUGGESTIONS']);
    // Justo en el limite (purge_after = ahora) tambien vence.
    g.api.db.prepare("UPDATE admin_quota_reset_log SET purge_after = '2026-11-05T12:00:00.000Z'").run();
    expect(await purgeUserExistenceTrace(g.api.deps)).toBe(1);
  });
});

describe('lock H-7: limit con ceros y cursor de otro usuario (aceptados, sin fuga)', () => {
  it('`limit=050` se acepta como 50 (regex de 1 a 3 digitos) y un cursor valido de OTRO usuario solo devuelve filas del usuario consultado', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    const andres = idOf(g, 'andres');
    for (const [i, who] of [maria, andres, maria].entries()) {
      setNow(g, `2026-11-05T12:0${1 + i}:00.000Z`);
      expect((await resetQuota(g, who)).status).toBe(200);
    }
    expect((await history(g, maria, '?limit=050')).status).toBe(200);
    expect(problem(await history(g, maria, '?limit=0050')), '4 digitos no cumple la regex').toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    const page = (await history(g, andres, '?limit=1')).json as { items: Array<{ resetAt: string }>; nextCursor: string | null };
    expect(page.nextCursor).toBeNull();
    const foreign = Buffer.from(`2026-11-05T12:09:00.000Z|zzz`).toString('base64url');
    const res = await history(g, maria, `?cursor=${foreign}`);
    expect(res.status).toBe(200);
    const items = (res.json as { items: Array<{ resetAt: string }> }).items;
    expect(items.map((i) => i.resetAt)).toEqual(['2026-11-05T12:03:00.000Z', '2026-11-05T12:01:00.000Z']);
    expect(res.text).not.toContain(andres);
    expect(res.text).not.toContain('2026-11-05T12:02:00.000Z'); // la fila del otro usuario no aparece
  });
});

describe('lock H-5: EDGE-024-003 tambien con SCENES', () => {
  it('si falla el registro del historial, el reinicio de SCENES se revierte: la clave de la cuota sigue y no hay auditoria', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    const row = g.api.db.prepare('SELECT id, email FROM users WHERE username = ?').get('maria.v') as { id: string; email: string | null };
    const key = g.api.deps.sceneQuotaKey!.derive(sceneQuotaKeyInput({ userId: row.id, email: row.email }));
    g.api.db.prepare("INSERT INTO scene_email_quota_usage (email_key, window_key, consumed_generations, updated_at) VALUES (?, '2026-11', 3, '2026-11-01T00:00:00.000Z')").run(key);
    g.api.db.exec('DROP TABLE admin_quota_reset_log');
    expect((await resetQuota(g, maria, 'SCENES')).status).toBe(500);
    expect(g.api.db.prepare('SELECT count(*) FROM scene_email_quota_usage WHERE email_key = ?').pluck().get(key)).toBe(1);
    expect(g.api.db.prepare("SELECT count(*) FROM admin_audit_entries WHERE action LIKE '%QUOTA%'").pluck().get()).toBe(0);
  });
});
