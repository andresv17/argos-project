/**
 * T3313 (022, Bloque F, #34): gestion de sugerencias en `/api/admin/suggestions*` (contrato `suggestions` 0.1.0, superficie de administracion): bandeja por grupo con filtros y demanda, detalle con
 * textos SIN autor ni correo, edicion de estado/prioridad/categoria/titulo publico, fusion con destino, mover una sugerencia (clasificacion manual de las UNCLASSIFIED) y cupo de pendientes
 * derivado que se libera al cambiar el estado. Orden: 403 CSRF ANTES de la sesion -> 404 uniforme sin sesion de administracion -> 404 del grupo inexistente -> 422. No depende de `suggestions.enabled`.
 *
 * @implements REQ-SUG22-006, REQ-SUG22-009, REQ-SUG22-012, REQ-SUG22-013, EDGE-022-007, INV-022-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { addAdmin, bootGov, type Gov } from '../../fixtures/admin-governance-015.ts';

let g: Gov;
afterEach(async () => g?.api.close());

const NOW = '2026-11-05T12:00:00.000Z';
const G = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S = (n: number): string => `11111111-0000-4000-8000-${String(n).padStart(12, '0')}`;
const group = (n: number, over: Partial<SuggestionGroupRow> = {}): SuggestionGroupRow => ({
  id: G(n), status: 'Pending Review', priority: null, category: 'Otro', title: `titulo ${n}`, publicTitle: null, mergedInto: null, embedding: [0.1, 0.2], classificationStatus: 'UNCLASSIFIED', createdAt: NOW, updatedAt: NOW, ...over,
});
const userId = (name: string): string => (g.api.db.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
async function seed(groups: SuggestionGroupRow[], rows: { n: number; user: string; group: number; body: string; at?: string }[]): Promise<void> {
  await g.api.deps.uow.runInTransaction(async (r) => {
    for (const x of groups) await r.suggestionGroups.insert(x);
    for (const x of rows) await r.suggestions.insert({ id: S(x.n), userId: userId(x.user), groupId: G(x.group), body: x.body, createdAt: x.at ?? NOW });
  });
}
const get = (path: string, who: { cookie: string } | null = g.root) => g.call(who, 'GET', `/api/admin/suggestions${path}`);
const patch = (id: number, body: unknown, who: { cookie: string } | null = g.root, csrf = true) => g.call(who, 'PATCH', `/api/admin/suggestions/${G(id)}`, body, { csrf });
const merge = (id: number, target: string, who: { cookie: string } | null = g.root) => g.call(who, 'POST', `/api/admin/suggestions/${G(id)}/merge`, { targetGroupId: target });
const move = (sid: number, target: string) => g.call(g.root, 'POST', `/api/admin/suggestions/items/${S(sid)}/move`, { targetGroupId: target });
const code = (r: { json: unknown }): string | undefined => (r.json as { code?: string } | undefined)?.code;
const stored = (n: number): SuggestionGroupRow | undefined => g.api.db.prepare('SELECT status, priority, category, title, public_title AS publicTitle, merged_into AS mergedInto, embedding, classification_status AS classificationStatus FROM suggestion_groups WHERE id = ?').get(G(n)) as never;

describe('T3313 acceso [REQ-SUG22-006]', () => {
  it('sin sesion de administracion: 404 uniforme; la cookie de usuario tampoco abre; el CSRF (403) se resuelve ANTES de la sesion; no depende de suggestions.enabled', async () => {
    g = await bootGov();
    expect((await get('', null)).status).toBe(404);
    expect((await get('', { cookie: g.andres })).status).toBe(404);
    expect((await patch(1, { priority: 'P1' }, null, false)).status).toBe(403);
    expect((await patch(1, { priority: 'P1' }, null)).status).toBe(404);
    expect((await get('')).status).toBe(200);
  });
  it('solo PLATFORM_ADMIN (= SUPER_ADMIN, suggestions 0.2.0): OPERATOR y SUPPORT reciben 403 ERR-SUG-ADMIN-FORBIDDEN en lecturas y mutaciones; el orden CSRF 403 -> sesion 404 -> rol 403 -> 404 grupo -> 422 se conserva', async () => {
    g = await bootGov();
    for (const kind of ['OPERATOR', 'SUPPORT'] as const) {
      const who = await addAdmin(g, kind, kind.toLowerCase());
      for (const r of [await get('', who), await get(`/${G(1)}`, who), await get('/operators', who), await get('/header', who), await patch(1, { priority: 'P1' }, who), await merge(1, G(2), who), await g.call(who, 'POST', `/api/admin/suggestions/items/${S(1)}/move`, { targetGroupId: G(2) }), await g.call(who, 'POST', '/api/admin/suggestions/operators', { name: 'x' }), await g.call(who, 'DELETE', `/api/admin/suggestions/operators/${G(1)}`)]) {
        expect(r.status, kind).toBe(403);
        expect(code(r), kind).toBe('ERR-SUG-ADMIN-FORBIDDEN');
        expect(r.text).not.toMatch(/SUPER_ADMIN|PLATFORM_ADMIN/);
      }
      // CSRF antes que el rol; con rol prohibido el recurso inexistente tampoco se distingue (403 antes del 404 del grupo).
      expect((await patch(1, { priority: 'P1' }, who, false)).status, kind).toBe(403);
      expect(code(await patch(1, { priority: 'P1' }, who, false))).not.toBe('ERR-SUG-ADMIN-FORBIDDEN');
    }
    expect((await get('/operators')).status).toBe(200);
  });
});

describe('T3313 bandeja [REQ-SUG22-006, REQ-SUG22-012]', () => {
  it('lista grupos con demanda (usuarios DISTINTOS del grupo y de los fusionados en el), conteo, sin autor ni correo; mas recientes primero; no-store', async () => {
    g = await bootGov();
    await seed([group(1, { createdAt: '2026-11-01T00:00:00.000Z' }), group(2, { mergedInto: G(1), status: 'Duplicate / Grouped', createdAt: '2026-11-02T00:00:00.000Z' }), group(3, { createdAt: '2026-11-03T00:00:00.000Z' })], [
      { n: 1, user: 'andres', group: 1, body: 'uno' }, { n: 2, user: 'andres', group: 2, body: 'dos' }, { n: 3, user: 'maria.v', group: 2, body: 'tres' }, { n: 4, user: 'maria.v', group: 3, body: '<img src=x onerror=alert(1)>' },
    ]);
    const r = await get('');
    expect(r.status).toBe(200);
    const page = r.json as { items: Record<string, unknown>[]; nextCursor: string | null };
    expect(page.items.map((i) => i['id'])).toEqual([G(3), G(2), G(1)]);
    expect(page.items.find((i) => i['id'] === G(1))).toMatchObject({ demand: 2, suggestionCount: 3, classificationStatus: 'UNCLASSIFIED', mergedInto: null, publicTitle: null });
    expect(page.items.find((i) => i['id'] === G(3))).toMatchObject({ demand: 1, suggestionCount: 1 });
    expect(r.text).not.toMatch(/andres|maria|@|userId|user_id/i);
    expect(r.headers['cache-control']).toBe('no-store');
  });
  it('filtros: estado, categoria, prioridad, clasificacion y antiguedad; valor fuera de catalogo = 422', async () => {
    g = await bootGov();
    await seed([group(1, { status: 'Planned', category: 'Mejora UX/UI', priority: 'P1', classificationStatus: 'DONE', createdAt: '2026-10-01T00:00:00.000Z' }), group(2, { createdAt: '2026-11-04T00:00:00.000Z' })], [{ n: 1, user: 'andres', group: 1, body: 'a' }, { n: 2, user: 'andres', group: 2, body: 'b' }]);
    const ids = async (q: string): Promise<string[]> => ((await get(q)).json as { items: { id: string }[] }).items.map((i) => i.id);
    expect(await ids('?status=Planned')).toEqual([G(1)]);
    expect(await ids('?category=Otro')).toEqual([G(2)]);
    expect(await ids('?priority=P1')).toEqual([G(1)]);
    expect(await ids('?classification=UNCLASSIFIED')).toEqual([G(2)]);
    expect(await ids('?olderThanDays=10')).toEqual([G(1)]);
    expect(await ids('?newerThanDays=10')).toEqual([G(2)]);
    for (const q of ['?status=Nope', '?category=x', '?priority=P9', '?classification=Z', '?olderThanDays=0', '?newerThanDays=400', '?limit=0', '?limit=101']) expect((await get(q)).status, q).toBe(422);
  });
  it('pagina por cursor con limit', async () => {
    g = await bootGov();
    await seed([1, 2, 3].map((n) => group(n, { createdAt: `2026-11-0${n}T00:00:00.000Z` })), [1, 2, 3].map((n) => ({ n, user: 'andres', group: n, body: `t${n}` })));
    const p1 = (await get('?limit=2')).json as { items: { id: string }[]; nextCursor: string | null };
    expect(p1.items.map((i) => i.id)).toEqual([G(3), G(2)]);
    expect(typeof p1.nextCursor).toBe('string');
    const p2 = (await get(`?limit=2&cursor=${encodeURIComponent(p1.nextCursor!)}`)).json as { items: { id: string }[]; nextCursor: string | null };
    expect([p2.items.map((i) => i.id), p2.nextCursor]).toEqual([[G(1)], null]);
    expect((await get('?cursor=%%%')).status).toBe(422);
  });
});

describe('T3313 detalle [REQ-SUG22-006, REQ-SUG22-012, REQ-SUG22-013]', () => {
  it('textos originales del grupo y de los fusionados, SIN autor ni correo; el texto con HTML viaja como texto JSON', async () => {
    g = await bootGov();
    await seed([group(1), group(2, { mergedInto: G(1), status: 'Duplicate / Grouped' })], [{ n: 1, user: 'andres', group: 1, body: '<script>alert(1)</script>' }, { n: 2, user: 'maria.v', group: 2, body: 'otra' }]);
    const r = await get(`/${G(1)}`);
    expect(r.status).toBe(200);
    const body = r.json as { items: { id: string; text: string; createdAt: string }[]; demand: number };
    expect(body.demand).toBe(2);
    expect(body.items.map((i) => i.text).sort()).toEqual(['<script>alert(1)</script>', 'otra']);
    expect(Object.keys(body.items[0]!).sort()).toEqual(['createdAt', 'id', 'text']);
    expect(r.text).not.toMatch(/andres|maria|@|userId|user_id/i);
    expect(String(r.headers['content-type'])).toContain('application/json');
  });
  it('grupo inexistente o id mal formado: 404 uniforme', async () => {
    g = await bootGov();
    expect((await get(`/${G(9)}`)).status).toBe(404);
    expect((await get('/no-es-uuid')).status).toBe(404);
  });
});

describe('T3313 edicion [REQ-SUG22-006, REQ-SUG22-007, REQ-SUG22-009, REQ-SUG22-013]', () => {
  it('estado, prioridad, categoria y titulo publico; cambiar la categoria de un UNCLASSIFIED lo marca DONE (clasificacion manual)', async () => {
    g = await bootGov();
    await seed([group(1)], [{ n: 1, user: 'andres', group: 1, body: 'a' }]);
    const r = await patch(1, { status: 'Planned', priority: 'P2', category: 'Nueva funcionalidad', publicTitle: '  Recordatorios  ' });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ id: G(1), status: 'Planned', priority: 'P2', category: 'Nueva funcionalidad', publicTitle: 'Recordatorios', classificationStatus: 'DONE' });
    expect((await patch(1, { priority: null, publicTitle: null })).json).toMatchObject({ priority: null, publicTitle: null });
  });
  it('invalidos: Duplicate / Grouped sin destino, titulo publico largo o con control = 422 ERR-SUG-INVALID; cuerpo vacio, propiedad ajena o enum fuera de catalogo = 422 ERR-SCHEMA-VALIDATION-FAILED; sin escribir', async () => {
    g = await bootGov();
    await seed([group(1)], [{ n: 1, user: 'andres', group: 1, body: 'a' }]);
    for (const body of [{ status: 'Duplicate / Grouped' }, { publicTitle: 'x'.repeat(121) }, { publicTitle: 'a\u0000b' }, { publicTitle: '   ' }]) {
      const r = await patch(1, body);
      expect([r.status, code(r)], JSON.stringify(body)).toEqual([422, 'ERR-SUG-INVALID']);
    }
    for (const body of [{}, { extra: 1 }, { status: 'Nope' }, { priority: 'P9' }, { category: 'x' }, { publicTitle: 5 }, []]) {
      const r = await patch(1, body);
      expect([r.status, code(r)], JSON.stringify(body)).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
    expect(stored(1)).toMatchObject({ status: 'Pending Review', priority: null, category: 'Otro', publicTitle: null });
  });
  it('cambiar a Planned libera el cupo de pendientes del usuario (derivado) en /api/suggestions/config', async () => {
    g = await bootGov();
    await g.api.deps.uow.runInTransaction(async (r) => {
      const cur = await r.adminParameters.find('suggestions.enabled');
      await r.adminParameters.compareAndSet('suggestions.enabled', 'prueba', { value: 'true', updatedAt: NOW }, cur);
    });
    await seed([group(1)], [{ n: 1, user: 'andres', group: 1, body: 'a' }]);
    const remaining = async (): Promise<unknown> => ((await g.api.call('GET', '/api/suggestions/config', { cookie: g.andres, contract: false })).json as Record<string, unknown>)['pendingRemaining'];
    expect(await remaining()).toBe(4);
    await patch(1, { status: 'Planned' });
    expect(await remaining()).toBe(5);
  });
  it('404 si el grupo no existe; 403 sin X-Argos-Request', async () => {
    g = await bootGov();
    expect((await patch(9, { priority: 'P1' })).status).toBe(404);
    expect((await patch(9, { priority: 'P1' }, g.root, false)).status).toBe(403);
  });
});

describe('T3313 fusion [REQ-SUG22-006, REQ-SUG22-009, EDGE-022-007]', () => {
  it('fusiona el origen en el destino: Duplicate / Grouped con merged_into; el cupo se resuelve por el destino final', async () => {
    g = await bootGov();
    await seed([group(1), group(2, { status: 'Planned' })], [{ n: 1, user: 'andres', group: 1, body: 'a' }]);
    const r = await merge(1, G(2));
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ id: G(1), status: 'Duplicate / Grouped', mergedInto: G(2) });
    expect(stored(1)).toMatchObject({ status: 'Duplicate / Grouped', mergedInto: G(2) });
  });
  it('a si mismo o a un descendiente (ciclo) = 422 ERR-SUG-INVALID; destino inexistente = 404; forma incorrecta = 422 schema', async () => {
    g = await bootGov();
    await seed([group(1), group(2, { mergedInto: G(1), status: 'Duplicate / Grouped' })], [{ n: 1, user: 'andres', group: 1, body: 'a' }]);
    for (const target of [G(1), G(2)]) {
      const r = await merge(1, target);
      expect([r.status, code(r)], target).toEqual([422, 'ERR-SUG-INVALID']);
    }
    expect((await merge(1, G(9))).status).toBe(404);
    expect((await g.call(g.root, 'POST', `/api/admin/suggestions/${G(1)}/merge`, { targetGroupId: 'x' })).status).toBe(422);
    expect((await g.call(g.root, 'POST', `/api/admin/suggestions/${G(1)}/merge`, {})).status).toBe(422);
    expect((await merge(9, G(1))).status).toBe(404);
    expect(stored(1)).toMatchObject({ mergedInto: null });
  });
});

describe('T3313 mover una sugerencia [REQ-SUG22-006, REQ-SUG22-012, EDGE-022-007]', () => {
  it('si el origen se queda sin sugerencias se borra con su embedding y titulos; el destino queda como respuesta', async () => {
    g = await bootGov();
    await seed([group(1), group(2, { classificationStatus: 'DONE' })], [{ n: 1, user: 'andres', group: 1, body: 'a' }, { n: 2, user: 'maria.v', group: 2, body: 'b' }]);
    const r = await move(1, G(2));
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ id: G(2), suggestionCount: 2, demand: 2 });
    expect(stored(1)).toBeUndefined();
    expect(g.api.db.prepare('SELECT group_id FROM suggestions WHERE id = ?').get(S(1))).toEqual({ group_id: G(2) });
  });
  it('si el origen conserva otras sugerencias, su embedding y titulo derivado se anulan', async () => {
    g = await bootGov();
    await seed([group(1), group(2)], [{ n: 1, user: 'andres', group: 1, body: 'a' }, { n: 2, user: 'maria.v', group: 1, body: 'b' }]);
    expect((await move(1, G(2))).status).toBe(200);
    expect(stored(1)).toMatchObject({ embedding: null, title: null });
  });
  it('mismo grupo = 422 ERR-SUG-INVALID; sugerencia o destino inexistente = 404', async () => {
    g = await bootGov();
    await seed([group(1)], [{ n: 1, user: 'andres', group: 1, body: 'a' }]);
    const same = await move(1, G(1));
    expect([same.status, code(same)]).toEqual([422, 'ERR-SUG-INVALID']);
    expect((await move(1, G(9))).status).toBe(404);
    expect((await move(9, G(1))).status).toBe(404);
  });
});
