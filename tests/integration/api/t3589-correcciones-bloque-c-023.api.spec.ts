import { afterEach, describe, expect, it } from 'vitest';
import { bootGov, problem, type Gov } from '../../fixtures/admin-governance-015.ts';
import { sceneQuotaKeyInput } from '../../../src/domain/scene/scene-quota-key.ts';

/**
 * Correcciones locales del Bloque C (Feature 023, [GH:#164]; hallazgos trinity MEDIA-1 y B-1, oracle MEDIA-4): limite 429 en las cuatro acciones mutantes de /admin/users y reinicio de cuota con filas vivas
 * (SCENES con borrado real de la clave; SUGGESTIONS con linea base). Sin cambio de contrato.
 * REQ-USR23-007, REQ-USR23-009, REQ-USR23-010, REQ-USR23-011, INV-023-001.
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const ref = (h: Gov, username: string): string => (h.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;

describe('limite 429 en las acciones mutantes de gestion de usuarios [REQ-USR23-009, REQ-USR23-010, REQ-USR23-011]', () => {
  it.each([
    ['sessions/revoke', undefined],
    ['unlock', undefined],
    ['password-reset', undefined],
    ['quota/reset', { feature: 'ASSISTANT', confirm: true }],
  ])('%s: el intento 11 del mismo administrador responde 429 con Retry-After, contando tambien los fallidos', async (action, body) => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    let last = await g.call(g.root, 'POST', `/api/admin/users/${maria}/${action}`, body);
    for (let n = 1; n < 10; n += 1) last = await g.call(g.root, 'POST', `/api/admin/users/${maria}/${action}`, body);
    expect(last.status).not.toBe(429);
    const eleventh = await g.call(g.root, 'POST', `/api/admin/users/${maria}/${action}`, body);
    expect(problem(eleventh)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(eleventh.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('el cupo es por accion: agotar un cubo no bloquea otro', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    for (let n = 0; n < 11; n += 1) await g.call(g.root, 'POST', `/api/admin/users/${maria}/unlock`);
    expect(problem(await g.call(g.root, 'POST', `/api/admin/users/${maria}/unlock`)).status).toBe(429);
    expect((await g.call(g.root, 'POST', `/api/admin/users/${maria}/sessions/revoke`)).status).toBe(200);
  });
});

describe('reinicio de cuota con filas vivas [REQ-USR23-007]', () => {
  it('SCENES borra la clave de la persona (todas sus ventanas) y no toca la de otra', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const andres = ref(g, 'andres');
    const keyOf = (username: string): string => {
      const row = g!.api.db.prepare('SELECT id, email FROM users WHERE username = ?').get(username) as { id: string; email: string | null };
      return g!.api.deps.sceneQuotaKey!.derive(sceneQuotaKeyInput({ userId: row.id, email: row.email }));
    };
    const put = g.api.db.prepare("INSERT INTO scene_email_quota_usage (email_key, window_key, consumed_generations, updated_at) VALUES (?, ?, ?, '2026-12-10T00:00:00.000Z')");
    put.run(keyOf('maria.v'), '2026-12', 3);
    put.run(keyOf('maria.v'), '2026-11', 2);
    put.run(keyOf('andres'), '2026-12', 4);
    const rows = (key: string): number => (g!.api.db.prepare('SELECT COUNT(*) AS n FROM scene_email_quota_usage WHERE email_key = ?').get(key) as { n: number }).n;
    expect(rows(keyOf('maria.v'))).toBe(2);
    expect((await g.call(g.root, 'POST', `/api/admin/users/${maria}/quota/reset`, { feature: 'SCENES', confirm: true })).status).toBe(200);
    expect(rows(keyOf('maria.v'))).toBe(0);
    expect(rows(keyOf('andres'))).toBe(1);
    expect(andres).not.toBe(maria);
  });

  it('SCENES sin la clave dedicada de la cuota NO responde 200 falso ni audita un reinicio inexistente', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    (g.api.deps as unknown as { sceneQuotaKey?: unknown }).sceneQuotaKey = undefined;
    const response = await g.call(g.root, 'POST', `/api/admin/users/${maria}/quota/reset`, { feature: 'SCENES', confirm: true });
    expect(response.status).toBe(500);
    expect((g.api.db.prepare("SELECT COUNT(*) AS n FROM admin_audit_entries WHERE action = 'ADMIN_USER_QUOTA_RESET'").get() as { n: number }).n).toBe(0);
  });

  it('SUGGESTIONS con filas vivas deja linea base: las ya enviadas no cuentan y solo suman las posteriores', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const now = g.api.clock.nowIsoTimestamp();
    g.api.db.prepare("INSERT INTO suggestion_groups (id, status, category, classification_status, created_at, updated_at) VALUES ('grp-1', 'Pending Review', 'Otro', 'UNCLASSIFIED', ?, ?)").run(now, now);
    const insert = g.api.db.prepare('INSERT INTO suggestions (id, user_id, group_id, body, created_at) VALUES (?, ?, ?, ?, ?)');
    insert.run('sg-1', maria, 'grp-1', 'uno', now);
    insert.run('sg-2', maria, 'grp-1', 'dos', now);
    const used = async (): Promise<number> => (((await g!.call(g!.root, 'GET', `/api/admin/users/${maria}`)).json as { quota: { suggestions: { used: number } } }).quota.suggestions.used);
    expect(await used()).toBe(2);
    expect((await g.call(g.root, 'POST', `/api/admin/users/${maria}/quota/reset`, { feature: 'SUGGESTIONS', confirm: true })).status).toBe(200);
    expect(await used()).toBe(0);
    insert.run('sg-3', maria, 'grp-1', 'tres', now);
    expect(await used()).toBe(1);
  });
});
