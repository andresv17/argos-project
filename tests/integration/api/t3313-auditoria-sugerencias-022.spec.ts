/**
 * Auditoria de las mutaciones admin de sugerencias (022, suggestions 0.2.0, D5; INV-022-003): cada mutacion escribe UNA fila en `admin_audit_entries` (8 acciones `SUGGESTION_*`) con el administrador
 * como actor, el id del recurso y los campos cambiados por NOMBRE; NUNCA texto de sugerencia, titulo, mensaje, nombre, autor, correo ni userId. Las lecturas y los rechazos no auditan.
 *
 * @implements REQ-SUG22-012, INV-022-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { addAdmin, bootGov, type Gov } from '../../fixtures/admin-governance-015.ts';
import { JPEG } from '../../fixtures/media-harness.ts';

let g: Gov;
afterEach(async () => g?.api.close());

const NOW = '2026-11-05T12:00:00.000Z';
const G = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S = (n: number): string => `11111111-0000-4000-8000-${String(n).padStart(12, '0')}`;
const group = (n: number): SuggestionGroupRow => ({ id: G(n), status: 'Pending Review', priority: null, category: 'Otro', title: `titulo secreto ${n}`, publicTitle: null, mergedInto: null, embedding: [0.1], classificationStatus: 'UNCLASSIFIED', createdAt: NOW, updatedAt: NOW });
interface Audit { admin_id: string; action: string; object_ref: string | null; metadata: string | null }
const audit = (): Audit[] => g.api.db.prepare("SELECT admin_id, action, object_ref, metadata FROM admin_audit_entries WHERE action LIKE 'SUGGESTION%' ORDER BY occurred_at, rowid").all() as Audit[];
const OP = '/api/admin/suggestions/operators';

async function seed(): Promise<void> {
  const uid = (g.api.db.prepare("SELECT id FROM users WHERE username = 'andres'").get() as { id: string }).id;
  await g.api.deps.uow.runInTransaction(async (r) => {
    for (const n of [1, 2]) await r.suggestionGroups.insert(group(n));
    await r.suggestions.insert({ id: S(1), userId: uid, groupId: G(1), body: 'TEXTO PRIVADO DE LA SUGERENCIA', createdAt: NOW });
  });
}

describe('auditoria de sugerencias [D5]', () => {
  it('las 8 acciones escriben una fila cada una con actor y recurso, y ninguna lleva PII', async () => {
    g = await bootGov();
    await seed();
    expect(audit()).toEqual([]);
    await g.call(g.root, 'GET', '/api/admin/suggestions');
    await g.call(g.root, 'GET', OP);
    expect(audit()).toEqual([]);

    expect((await g.call(g.root, 'PATCH', `/api/admin/suggestions/${G(1)}`, { priority: 'P1', publicTitle: 'TITULO PUBLICO SECRETO' })).status).toBe(200);
    expect((await g.call(g.root, 'POST', `/api/admin/suggestions/${G(2)}/merge`, { targetGroupId: G(1) })).status).toBe(200);
    expect((await g.call(g.root, 'POST', `/api/admin/suggestions/items/${S(1)}/move`, { targetGroupId: G(2) })).status).toBe(200);
    const created = await g.call(g.root, 'POST', OP, { name: 'NOMBRE-PERSONAJE', message: 'MENSAJE-PERSONAJE' });
    expect(created.status).toBe(201);
    const id = (created.json as { id: string }).id;
    expect((await g.call(g.root, 'PATCH', `${OP}/${id}`, { name: 'OTRO-NOMBRE', active: true })).status).toBe(200);
    expect((await g.api.call('PUT', `${OP}/${id}/photo`, { cookie: g.root.cookie, raw: JPEG(), headers: { 'content-type': 'image/jpeg' }, contract: false })).status).toBe(200);
    expect((await g.api.call('PUT', '/api/admin/suggestions/header/photo', { cookie: g.root.cookie, raw: JPEG(), headers: { 'content-type': 'image/jpeg' }, contract: false })).status).toBe(200);
    expect((await g.call(g.root, 'DELETE', `${OP}/${id}`)).status).toBe(204);

    const rows = audit();
    expect(rows.map((x) => x.action)).toEqual(['SUGGESTION_GROUP_UPDATED', 'SUGGESTION_GROUP_MERGED', 'SUGGESTION_MOVED', 'SUGGESTION_OPERATOR_CREATED', 'SUGGESTION_OPERATOR_UPDATED', 'SUGGESTION_OPERATOR_PHOTO_SET', 'SUGGESTIONS_HEADER_PHOTO_SET', 'SUGGESTION_OPERATOR_DELETED']);
    expect(rows.every((x) => x.admin_id === g.root.adminId)).toBe(true);
    expect(rows.map((x) => x.object_ref)).toEqual([G(1), G(2), S(1), id, id, id, 'header', id]);
    expect(JSON.parse(rows[0]!.metadata!)).toEqual({ fields: ['priority', 'publicTitle'] });
    expect(JSON.parse(rows[4]!.metadata!)).toEqual({ fields: ['name', 'active'] });
    const dump = JSON.stringify(rows);
    expect(dump).not.toMatch(/SECRETO|PRIVADO|NOMBRE|MENSAJE|andres|@/i);
    expect(dump).not.toContain((g.api.db.prepare("SELECT id FROM users WHERE username = 'andres'").get() as { id: string }).id);
  });
  it('un rechazo (422, 404, 403 de rol) no audita', async () => {
    g = await bootGov();
    await seed();
    expect((await g.call(g.root, 'PATCH', `/api/admin/suggestions/${G(1)}`, { priority: 'P9' })).status).toBe(422);
    expect((await g.call(g.root, 'PATCH', `/api/admin/suggestions/${G(9)}`, { priority: 'P1' })).status).toBe(404);
    expect((await g.call(await addAdmin(g, 'OPERATOR', 'op'), 'PATCH', `/api/admin/suggestions/${G(1)}`, { priority: 'P1' })).status).toBe(403);
    expect(audit()).toEqual([]);
  });
});
