/**
 * T3417/T3418 (022, `suggestions` 0.4.0): `publicDescription` opcional (una linea, 1..300 o `null`). PATCH con/sin el campo (independiente del titulo; `null` la retira; 422 sin escribir), ficha admin
 * siempre con `string|null`, ítem publico solo con titulo curado y estado `Planned`/`In Progress` (descripcion sin titulo no publica), omision si `null`, borrado con el grupo y conservacion si el grupo
 * mantiene autores, auditoria con el NOMBRE del campo y sin texto, XSS solo como texto JSON (la web lo escapa).
 *
 * @implements REQ-SUG22-016, REQ-SUG22-013, INV-022-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { reconcileSuggestionGroups } from '../../../src/application/use-cases/suggestion-retention.ts';
import { bootGov, type Gov } from '../../fixtures/admin-governance-015.ts';

let g: Gov;
afterEach(async () => g?.api.close());

const NOW = '2026-11-05T12:00:00.000Z';
const G = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S = (n: number): string => `11111111-0000-4000-8000-${String(n).padStart(12, '0')}`;
const group = (n: number, over: Partial<SuggestionGroupRow> = {}): SuggestionGroupRow => ({
  id: G(n), status: 'Pending Review', priority: null, category: 'Otro', title: `titulo ${n}`, publicTitle: null, publicDescription: null, mergedInto: null, embedding: [0.1, 0.2], classificationStatus: 'UNCLASSIFIED', createdAt: NOW, updatedAt: NOW, ...over,
});
const userId = (name: string): string => (g.api.db.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
const patch = (n: number, body: unknown) => g.call(g.root, 'PATCH', `/api/admin/suggestions/${G(n)}`, body);
const roadmap = async (): Promise<Record<string, unknown>[]> => {
  await g.api.deps.uow.runInTransaction(async (r) => {
    const current = await r.adminParameters.find('suggestions.enabled');
    if (current?.value !== 'true') await r.adminParameters.compareAndSet('suggestions.enabled', 'prueba', { value: 'true', updatedAt: NOW }, current);
  });
  return ((await g.api.call('GET', '/api/suggestions/roadmap', { contract: false })).json as { items: Record<string, unknown>[] }).items;
};
const dbDescription = (n: number): string | null => (g.api.db.prepare('SELECT public_description AS d FROM suggestion_groups WHERE id = ?').get(G(n)) as { d: string | null } | undefined)?.d ?? null;
const seed = async (...groups: SuggestionGroupRow[]): Promise<void> => {
  await g.api.deps.uow.runInTransaction(async (r) => {
    for (const x of groups) await r.suggestionGroups.insert(x);
  });
};

describe('PATCH publicDescription [REQ-SUG22-016]', () => {
  it('guarda, devuelve string|null en la ficha, es independiente del titulo y `null` la retira', async () => {
    g = await bootGov();
    await seed(group(1), group(2, { publicDescription: 'Una frase' }));
    const set = await patch(1, { publicDescription: '  Recordaremos tus vacunas a tiempo.  ' });
    expect(set.status).toBe(200);
    expect(set.json).toMatchObject({ publicDescription: 'Recordaremos tus vacunas a tiempo.', publicTitle: null });
    expect(dbDescription(1)).toBe('Recordaremos tus vacunas a tiempo.');
    // independiente: cambiar el titulo no toca la descripcion y viceversa.
    expect((await patch(1, { publicTitle: 'Recordatorios' })).json).toMatchObject({ publicTitle: 'Recordatorios', publicDescription: 'Recordaremos tus vacunas a tiempo.' });
    expect((await patch(1, { priority: 'P1' })).json).toMatchObject({ publicDescription: 'Recordaremos tus vacunas a tiempo.' });
    const cleared = await patch(1, { publicDescription: null });
    expect(cleared.json).toMatchObject({ publicDescription: null, publicTitle: 'Recordatorios' });
    expect(dbDescription(1)).toBeNull();
    // Las fichas SIEMPRE traen el campo (string|null).
    const list = (await g.call(g.root, 'GET', '/api/admin/suggestions')).json as { items: { id: string; publicDescription: unknown }[] };
    expect(list.items.find((i) => i.id === G(2))!.publicDescription).toBe('Una frase');
    expect(list.items.find((i) => i.id === G(1))!.publicDescription).toBeNull();
  });
  it('422 sin escribir: vacio, >300, salto de linea, tabulador, control, numero, objeto', async () => {
    g = await bootGov();
    await seed(group(1, { publicDescription: 'Original' }));
    for (const bad of ['', '   ', 'x'.repeat(301), 'dos\nlineas', 'con\ttab', 'con\u0000nulo', 'linea separador', 5, { a: 1 }, ['x']]) {
      const r = await patch(1, { publicDescription: bad });
      expect([JSON.stringify(bad), r.status]).toEqual([JSON.stringify(bad), 422]);
    }
    expect(dbDescription(1)).toBe('Original');
    expect((await patch(1, { publicDescription: 'x'.repeat(300) })).status).toBe(200);
  });
});

describe('zona publica [REQ-SUG22-016, INV-022-003]', () => {
  it('descripcion SOLO con titulo curado y estado Planned/In Progress; sin descripcion el campo se omite; sin titulo no publica', async () => {
    g = await bootGov();
    await seed(
      group(1, { status: 'Planned', publicTitle: 'Con descripcion', publicDescription: 'Texto del administrador.' }),
      group(2, { status: 'In Progress', publicTitle: 'Sin descripcion' }),
      group(3, { status: 'Planned', publicTitle: null, publicDescription: 'Huerfana' }),
      group(4, { status: 'Pending Review', publicTitle: 'Pendiente', publicDescription: 'No sale' }),
      group(5, { status: 'Done', publicTitle: 'Hecha', publicDescription: 'No sale' }),
    );
    const items = await roadmap();
    expect(items).toEqual([
      { publicTitle: 'Sin descripcion', category: 'Otro', status: 'In Progress' },
      { publicTitle: 'Con descripcion', publicDescription: 'Texto del administrador.', category: 'Otro', status: 'Planned' },
    ]);
    expect(Object.keys(items[0]!)).not.toContain('publicDescription');
    expect(JSON.stringify(items)).not.toMatch(/Huerfana|No sale/);
  });
  it('XSS: `<script>` y `<img onerror>` viajan solo como texto JSON (sin HTML interpretado) en admin y zona publica', async () => {
    g = await bootGov();
    const evil = '<script>alert(1)</script> <img src=x onerror=alert(1)>';
    await seed(group(1, { status: 'Planned', publicTitle: 'Titulo' }));
    expect((await patch(1, { publicDescription: evil })).json).toMatchObject({ publicDescription: evil });
    const items = await roadmap();
    expect(items[0]!['publicDescription']).toBe(evil);
    const res = await g.api.call('GET', '/api/suggestions/roadmap', { contract: false });
    expect(String(res.headers['content-type'])).toContain('application/json');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('ciclo de vida y auditoria', () => {
  it('se borra con el grupo (reconcile sin autores) y se conserva si el grupo mantiene autores', async () => {
    g = await bootGov();
    await seed(group(1, { publicDescription: 'Se conserva' }), group(2, { publicDescription: 'Se borra' }));
    await g.api.deps.uow.runInTransaction(async (r) => {
      await r.suggestions.insert({ id: S(1), userId: userId('andres'), groupId: G(1), body: 'texto', createdAt: NOW });
      await reconcileSuggestionGroups(r, [G(1), G(2)]);
    });
    expect(dbDescription(1)).toBe('Se conserva');
    expect(g.api.db.prepare('SELECT 1 FROM suggestion_groups WHERE id = ?').get(G(2))).toBeUndefined();
  });
  it('[INV-022-003] la auditoria deja el NOMBRE del campo y jamas el texto', async () => {
    g = await bootGov();
    await seed(group(1));
    const secret = 'Descripcion secreta ZORRO-4417 del admin';
    expect((await patch(1, { publicDescription: secret })).status).toBe(200);
    const rows = g.api.db.prepare("SELECT action, object_ref, metadata FROM admin_audit_entries WHERE action LIKE 'SUGGESTION%'").all();
    const dump = JSON.stringify(rows);
    expect(dump).toContain('publicDescription');
    expect(dump).not.toContain('ZORRO-4417');
  });
});
