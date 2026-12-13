import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_EMAIL } from '../../fixtures/admin-fixtures.ts';
import { addAdmin, bootGov, problem, type Gov } from '../../fixtures/admin-governance-015.ts';

/**
 * T3617 (023, Bloque D, #165; admin-parameters 1.15.0 APPROVED, D23-25 c): el reinicio de cuota de administradores es SOLO de `SUPER_ADMIN`, reinicia a TODOS los `SUPER_ADMIN` a la vez (raiz y delegados
 * `ACTIVE`) y nunca a usuarios u operadores; pide `{ confirm: true }` y deja una auditoria sin datos personales. El reinicio de Escena es el existente (no se toca).
 *
 * @implements REQ-ADM23-010, REQ-ADM23-001, REQ-ADM23-002, INV-023-007
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const idOf = (h: Gov, username: string): string => (h.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
const link = (h: Gov, username: string, email: string): void => void h.api.db.prepare("UPDATE users SET email = ?, email_verified_at = '2026-11-01T00:00:00.000Z' WHERE username = ?").run(email, username);
const used = (h: Gov, subject: string): number => (h.api.db.prepare("SELECT COALESCE(SUM(count), 0) AS n FROM ai_usage WHERE scope = 'OWNER' AND subject_key = ?").get(subject) as { n: number }).n;

async function setup(): Promise<{ h: Gov; sup2: Awaited<ReturnType<typeof addAdmin>>; op: Awaited<ReturnType<typeof addAdmin>> }> {
  g = await bootGov();
  const sup2 = await addAdmin(g, 'SUPER_NONROOT', 'dos');
  const op = await addAdmin(g, 'OPERATOR', 'oper');
  link(g, 'andres', ADMIN_EMAIL); // raiz
  link(g, 'carlos_88', sup2.email); // SUPER_ADMIN delegado
  link(g, 'lucia.r', op.email); // OPERATOR: no es SUPER_ADMIN
  const day = g.api.clock.todayIsoDate();
  const put = g.api.db.prepare("INSERT INTO ai_usage (scope, subject_key, day, kind, count, cost_micros) VALUES ('OWNER', ?, ?, 'CALL', 3, 0)");
  for (const name of ['andres', 'carlos_88', 'lucia.r', 'maria.v']) {
    put.run(idOf(g, name), day);
    put.run(`sug:${idOf(g, name)}`, day);
  }
  return { h: g, sup2, op };
}

describe('T3617 reinicio de cuota de administradores [REQ-ADM23-010]', () => {
  it('INV-023-007, REQ-ADM23-001, REQ-ADM23-002: Asistente: un SUPER_ADMIN reinicia a TODOS los SUPER_ADMIN (raiz y delegados) y no a operadores ni usuarios', async () => {
    const { h, sup2 } = await setup();
    const r = await h.call(sup2, 'POST', '/api/admin/ai/quota/reset', { confirm: true });
    expect([r.status, r.json]).toEqual([200, { affected: 2, scope: 'SUPER_ADMIN_ACCOUNTS' }]);
    expect([used(h, idOf(h, 'andres')), used(h, idOf(h, 'carlos_88')), used(h, idOf(h, 'lucia.r')), used(h, idOf(h, 'maria.v'))]).toEqual([0, 0, 3, 3]);
    expect(used(h, `sug:${idOf(h, 'andres')}`)).toBe(3); // las sugerencias no se tocan con el reinicio del asistente
  });

  it('Sugerencias: reinicia solo el contador de cuota de los SUPER_ADMIN; no borra sugerencias ni toca a otros', async () => {
    const { h } = await setup();
    const r = await h.call(h.root, 'POST', '/api/admin/suggestions/quota/reset', { confirm: true });
    expect([r.status, (r.json as { scope: string }).scope]).toEqual([200, 'SUPER_ADMIN_ACCOUNTS']);
    expect([used(h, `sug:${idOf(h, 'andres')}`), used(h, `sug:${idOf(h, 'carlos_88')}`), used(h, `sug:${idOf(h, 'lucia.r')}`), used(h, `sug:${idOf(h, 'maria.v')}`)]).toEqual([0, 0, 3, 3]);
    expect(used(h, idOf(h, 'andres'))).toBe(3);
  });

  it('un OPERATOR recibe 403 sin efecto; sin sesion es el 404 uniforme', async () => {
    const { h, op } = await setup();
    for (const path of ['/api/admin/ai/quota/reset', '/api/admin/suggestions/quota/reset']) {
      expect((await h.call(op, 'POST', path, { confirm: true })).status).toBe(403);
      expect((await h.call(null, 'POST', path, { confirm: true })).status).toBe(404);
    }
    expect(used(h, idOf(h, 'andres'))).toBe(3);
  });

  it('sin confirm: 400 ERR-ADM23-CONFIRM-REQUIRED; cuerpo con propiedades ajenas o no objeto: 422; sin efecto ni auditoria', async () => {
    const { h } = await setup();
    const path = '/api/admin/ai/quota/reset';
    expect(problem(await h.call(h.root, 'POST', path, {}))).toEqual({ status: 400, code: 'ERR-ADM23-CONFIRM-REQUIRED' });
    expect(problem(await h.call(h.root, 'POST', path, { confirm: false }))).toEqual({ status: 400, code: 'ERR-ADM23-CONFIRM-REQUIRED' });
    expect(problem(await h.call(h.root, 'POST', path, { confirm: true, userRef: 'x' })).status).toBe(422);
    expect(problem(await h.call(h.root, 'POST', path, [true])).status).toBe(422);
    expect(used(h, idOf(h, 'andres'))).toBe(3);
    expect((h.api.db.prepare("SELECT COUNT(*) AS n FROM admin_audit_entries WHERE action = 'ADMIN_AI_QUOTA_RESET'").get() as { n: number }).n).toBe(0);
  });

  it('deja UNA auditoria sin ids de cuentas, correos ni contadores', async () => {
    const { h } = await setup();
    expect((await h.call(h.root, 'POST', '/api/admin/ai/quota/reset', { confirm: true })).status).toBe(200);
    const rows = h.api.db.prepare("SELECT * FROM admin_audit_entries WHERE action = 'ADMIN_AI_QUOTA_RESET'").all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    const dump = JSON.stringify(rows);
    for (const secret of [ADMIN_EMAIL, idOf(h, 'andres'), idOf(h, 'carlos_88'), 'andres', 'carlos_88']) expect(dump).not.toContain(secret);
    expect(rows[0]!['object_ref']).toBeNull();
  });
});
