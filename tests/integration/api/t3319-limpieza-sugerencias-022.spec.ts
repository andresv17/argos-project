/**
 * T3319 (022, suggestions 0.3.0): `POST /api/admin/suggestions/cleanup`. Orden 403 CSRF -> 404 sin sesion -> 403 rol (solo SUPER_ADMIN) -> 422 (forma, y `ALL` sin la frase exacta = ERR-SUG-CLEANUP-NOT-CONFIRMED).
 * `GROUPS` y `ALL` sin residuos (derivados anulados o grupo borrado completo), el cupo diario y el de pendientes se liberan en el mismo commit, no se toca personajes ni cabecera, y la auditoria
 * (SUGGESTION_CLEANUP) lleva solo scope y cifras: sin texto, titulo, autor, correo ni userId.
 *
 * @implements REQ-SUG22-009, REQ-SUG22-012, INV-022-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { addAdmin, bootGov, type Gov } from '../../fixtures/admin-governance-015.ts';

let g: Gov;
afterEach(async () => g?.api.close());

const NOW = '2026-11-05T12:00:00.000Z';
const G = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S = (n: number): string => `11111111-0000-4000-8000-${String(n).padStart(12, '0')}`;
const group = (n: number, over: Partial<SuggestionGroupRow> = {}): SuggestionGroupRow => ({ id: G(n), status: 'Pending Review', priority: null, category: 'Otro', title: `titulo secreto ${n}`, publicTitle: `publico ${n}`, mergedInto: null, embedding: [0.1, 0.2], classificationStatus: 'DONE', createdAt: NOW, updatedAt: NOW, ...over });
const URL = '/api/admin/suggestions/cleanup';
const code = (r: { json: unknown }): string => ((r.json ?? {}) as { code?: string }).code ?? '';
const count = (table: string): number => (g.api.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
const uidOf = (name: string): string => (g.api.db.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;

async function seed(): Promise<void> {
  const a = uidOf('andres');
  const m = uidOf('maria.v');
  await g.api.deps.uow.runInTransaction(async (r) => {
    for (const n of [1, 2, 3]) await r.suggestionGroups.insert(group(n));
    await r.suggestionGroups.update(group(3, { mergedInto: G(2), status: 'Duplicate / Grouped' }));
    await r.suggestions.insert({ id: S(1), userId: a, groupId: G(1), body: 'TEXTO PRIVADO UNO', createdAt: NOW });
    await r.suggestions.insert({ id: S(2), userId: a, groupId: G(2), body: 'TEXTO PRIVADO DOS', createdAt: NOW });
    await r.suggestions.insert({ id: S(3), userId: m, groupId: G(2), body: 'TEXTO PRIVADO TRES', createdAt: NOW });
    await r.suggestions.insert({ id: S(4), userId: m, groupId: G(3), body: 'TEXTO PRIVADO CUATRO', createdAt: NOW });
  });
}
const audit = (): { admin_id: string; action: string; object_ref: string | null; metadata: string | null }[] =>
  g.api.db.prepare("SELECT admin_id, action, object_ref, metadata FROM admin_audit_entries WHERE action = 'SUGGESTION_CLEANUP'").all() as never;

describe('limpieza de sugerencias (suggestions 0.3.0)', () => {
  it('orden: 403 CSRF antes de la sesion, 404 sin sesion, 403 ERR-SUG-ADMIN-FORBIDDEN para OPERATOR y SUPPORT, 422 de forma', async () => {
    g = await bootGov();
    await seed();
    const body = { confirm: true, scope: 'GROUPS', groupIds: [G(1)] };
    expect((await g.call(null, 'POST', URL, body, { csrf: false })).status).toBe(403);
    expect((await g.call(null, 'POST', URL, body)).status).toBe(404);
    for (const kind of ['OPERATOR', 'SUPPORT'] as const) {
      const r = await g.call(await addAdmin(g, kind, kind.toLowerCase()), 'POST', URL, body);
      expect([r.status, code(r)]).toEqual([403, 'ERR-SUG-ADMIN-FORBIDDEN']);
    }
    for (const bad of [{}, { confirm: false, scope: 'ALL', confirmPhrase: 'VACIAR SUGERENCIAS' }, { confirm: true, scope: 'X' }, { confirm: true, scope: 'GROUPS' }, { confirm: true, scope: 'GROUPS', groupIds: [] }, { confirm: true, scope: 'GROUPS', groupIds: ['no'] }, { confirm: true, scope: 'ALL', groupIds: [G(1)], confirmPhrase: 'VACIAR SUGERENCIAS' }, { confirm: true, scope: 'GROUPS', groupIds: [G(1)], extra: 1 }, { confirm: true, scope: 'GROUPS', groupIds: [G(1)], confirmPhrase: 'VACIAR SUGERENCIAS' }]) {
      const r = await g.call(g.root, 'POST', URL, bad);
      expect([r.status, code(r)], JSON.stringify(bad)).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
    expect(count('suggestions')).toBe(4);
    expect(audit()).toEqual([]);
  });

  it('ALL sin la frase exacta es 422 ERR-SUG-CLEANUP-NOT-CONFIRMED y no borra ni audita', async () => {
    g = await bootGov();
    await seed();
    for (const confirmPhrase of [undefined, '', 'vaciar sugerencias', 'VACIAR SUGERENCIAS ']) {
      const r = await g.call(g.root, 'POST', URL, { confirm: true, scope: 'ALL', ...(confirmPhrase === undefined ? {} : { confirmPhrase }) });
      expect([r.status, code(r)]).toEqual([422, 'ERR-SUG-CLEANUP-NOT-CONFIRMED']);
    }
    expect(count('suggestions')).toBe(4);
    expect(audit()).toEqual([]);
  });

  it('GROUPS borra solo lo propio de esos grupos: G1 sin autores se borra completo; G2 conserva a otro autor (via G3 fusionado) y pierde derivados; inexistentes se ignoran', async () => {
    g = await bootGov();
    await seed();
    const r = await g.call(g.root, 'POST', URL, { confirm: true, scope: 'GROUPS', groupIds: [G(1), G(2), G(9)] });
    expect([r.status, r.json]).toEqual([200, { scope: 'GROUPS', deletedSuggestions: 3, deletedGroups: 1 }]);
    expect((g.api.db.prepare('SELECT id FROM suggestions').all() as { id: string }[]).map((x) => x.id)).toEqual([S(4)]);
    const rows = g.api.db.prepare('SELECT id, title, public_title, embedding FROM suggestion_groups ORDER BY id').all() as { id: string; title: string | null; public_title: string | null; embedding: unknown }[];
    expect(rows.map((x) => x.id)).toEqual([G(2), G(3)]);
    expect(rows[0]).toMatchObject({ title: null, embedding: null });
  });

  it('ALL deja 0 filas en suggestions y suggestion_groups, libera el cupo diario y de pendientes, y no toca personajes ni cabecera', async () => {
    g = await bootGov();
    await seed();
    await g.api.deps.uow.runInTransaction(async (r) => {
      await r.suggestionOperators.insert({ id: 'op-1', name: 'Mara', message: 'hola', photoObjectId: null, position: 0, active: true, createdAt: NOW });
    });
    const a = uidOf('andres');
    await g.api.deps.uow.runInTransaction(async (r) => {
      expect(await r.suggestions.countCreatedBetween(a, '2026-11-05T00:00:00.000Z', '2026-11-06T00:00:00.000Z')).toBe(2);
    });
    const r = await g.call(g.root, 'POST', URL, { confirm: true, scope: 'ALL', confirmPhrase: 'VACIAR SUGERENCIAS' });
    expect([r.status, r.json]).toEqual([200, { scope: 'ALL', deletedSuggestions: 4, deletedGroups: 3 }]);
    expect(count('suggestions')).toBe(0);
    expect(count('suggestion_groups')).toBe(0);
    expect(count('suggestion_operators')).toBe(1);
    await g.api.deps.uow.runInTransaction(async (rep) => {
      expect(await rep.suggestions.countCreatedBetween(a, '2026-11-05T00:00:00.000Z', '2026-11-06T00:00:00.000Z')).toBe(0);
      expect(await rep.suggestions.groupIdsOfUser(a)).toEqual([]);
    });
  });

  it('auditoria SUGGESTION_CLEANUP: una fila con actor, scope y cifras; sin texto, titulo, autor, correo ni userId', async () => {
    g = await bootGov();
    await seed();
    await g.call(g.root, 'POST', URL, { confirm: true, scope: 'ALL', confirmPhrase: 'VACIAR SUGERENCIAS' });
    const rows = audit();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ admin_id: g.root.adminId, action: 'SUGGESTION_CLEANUP', object_ref: 'ALL' });
    expect(JSON.parse(rows[0]!.metadata!)).toEqual({ scope: 'ALL', deletedSuggestions: 4, deletedGroups: 3 });
    const dump = JSON.stringify(rows);
    expect(dump).not.toMatch(/PRIVADO|secreto|andres|maria|@/i);
    expect(dump).not.toContain(uidOf('andres'));
    expect(dump).not.toContain(G(1));
  });

  it('eliminar UN grupo (botón de la bandeja): GROUPS con un id borra solo lo suyo sin residuos y audita sin PII; un grupo inexistente cuenta 0', async () => {
    g = await bootGov();
    await seed();
    const one = await g.call(g.root, 'POST', URL, { confirm: true, scope: 'GROUPS', groupIds: [G(1)] });
    expect([one.status, one.json]).toEqual([200, { scope: 'GROUPS', deletedSuggestions: 1, deletedGroups: 1 }]);
    expect(count('suggestions')).toBe(3);
    expect((g.api.db.prepare('SELECT id FROM suggestion_groups ORDER BY id').all() as { id: string }[]).map((x) => x.id)).toEqual([G(2), G(3)]);
    const none = await g.call(g.root, 'POST', URL, { confirm: true, scope: 'GROUPS', groupIds: [G(1)] });
    expect([none.status, none.json]).toEqual([200, { scope: 'GROUPS', deletedSuggestions: 0, deletedGroups: 0 }]);
    const rows = audit();
    expect(rows.map((x) => JSON.parse(x.metadata!))).toEqual([{ scope: 'GROUPS', deletedSuggestions: 1, deletedGroups: 1 }, { scope: 'GROUPS', deletedSuggestions: 0, deletedGroups: 0 }]);
    expect(JSON.stringify(rows)).not.toMatch(/PRIVADO|secreto|andres|maria|@/i);
    expect(JSON.stringify(rows)).not.toContain(G(1));
  });
});

