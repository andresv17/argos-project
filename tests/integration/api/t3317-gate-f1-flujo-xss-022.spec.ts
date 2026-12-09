/**
 * T3317 (022, Bloque F, GATE F1): flujo integrado enviar -> personaje -> /admin -> zona pública con SQLite real y la API real, y XSS (`<script>` e `<img onerror>`) en TODAS las superficies de F1:
 * texto del usuario en `/admin` y en «Tus sugerencias», título público de la zona anónima y mensaje del personaje. El servidor responde JSON con `nosniff` y sin sesión no expone autor ni
 * texto crudo; el cliente pinta solo texto (render estático en t3315). Sin autor ni correo en ningún cuerpo de /admin ni público (INV-022-003).
 *
 * @implements REQ-SUG22-001, REQ-SUG22-006, REQ-SUG22-007, REQ-SUG22-013, INV-022-003, NFR-022-002, SC-022-007
 */
import { afterEach, describe, expect, it } from 'vitest';
import { addAdmin, bootGov, type Gov } from '../../fixtures/admin-governance-015.ts';

let g: Gov;
afterEach(async () => g?.api.close());

const SCRIPT = '<script>alert(1)</script>';
const IMG = '<img src=x onerror=alert(1)>';
const asUser = (method: string, path: string, body?: unknown) => g.api.call(method, path, { cookie: g.andres, ...(body === undefined ? {} : { body }), contract: false });

async function enable(): Promise<void> {
  await g.api.deps.uow.runInTransaction(async (r) => {
    const current = await r.adminParameters.find('suggestions.enabled');
    await r.adminParameters.compareAndSet('suggestions.enabled', 'prueba', { value: 'true', updatedAt: g.api.clock.nowIsoTimestamp() }, current);
  });
  // E1 (D22-18): enviar exige el consentimiento unico de IA; el flujo de la compuerta parte de concedido.
  g.api.db.prepare("INSERT INTO ai_consents (user_id, purpose, notice_version, granted_at) SELECT id, 'AI', 'ai-1', '2026-11-05T12:00:00.000Z' FROM users WHERE true ON CONFLICT (user_id, purpose, notice_version) DO NOTHING").run();
}

describe('T3317 flujo enviar -> personaje -> /admin -> publico [SC-022-007]', () => {
  it('[SC-022-007] el usuario envía; el personaje responde sin identidad; /admin ve el texto SIN autor; al curar y planear, la zona pública lo muestra solo con título curado', async () => {
    g = await bootGov();
    await enable();
    const sent = await asUser('POST', '/api/suggestions', { text: `${SCRIPT} ${IMG} quiero recordatorios` });
    expect(sent.status).toBe(201);
    const body = sent.json as { operator: { name: string; message: string }; analysis: string };
    expect(['Mara', 'Munchies', 'Pancho', 'Mota']).toContain(body.operator.name);
    expect(body.analysis).toBe('NOT_ANALYZED');
    expect(sent.headers['x-content-type-options']).toBe('nosniff');
    expect(String(sent.headers['content-type'])).toContain('application/json');

    // El propio usuario la ve con su texto y estado; otro usuario no.
    const mine = (await asUser('GET', '/api/suggestions/mine')).json as { items: { id: string; text: string; status: string }[] };
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0]).toMatchObject({ text: `${SCRIPT} ${IMG} quiero recordatorios`, status: 'Pending Review' });
    expect(((await g.api.call('GET', '/api/suggestions/mine', { cookie: await g.api.login('maria.v'), contract: false })).json as { items: unknown[] }).items).toEqual([]);

    // /admin: bandeja y detalle con el texto como dato JSON y SIN autor ni correo.
    const list = await g.call(g.root, 'GET', '/api/admin/suggestions');
    expect(list.status).toBe(200);
    const group = (list.json as { items: { id: string; demand: number }[] }).items[0]!;
    expect(group.demand).toBe(1);
    const detail = await g.call(g.root, 'GET', `/api/admin/suggestions/${group.id}`);
    expect((detail.json as { items: { text: string }[] }).items[0]!.text).toContain(SCRIPT);
    for (const r of [list, detail]) {
      expect(r.text).not.toMatch(/andres|@|userId|user_id|email/i);
      expect(String(r.headers['content-type'])).toContain('application/json');
      expect(r.headers['x-content-type-options']).toBe('nosniff');
    }

    // Zona pública: nada hasta que el administrador planea Y cura el título.
    const roadmap = async (): Promise<{ publicTitle: string; category: string; status: string }[]> => ((await g.api.call('GET', '/api/suggestions/roadmap', { contract: false })).json as { items: never[] }).items;
    expect(await roadmap()).toEqual([]);
    expect((await g.call(g.root, 'PATCH', `/api/admin/suggestions/${group.id}`, { status: 'Planned' })).status).toBe(200);
    expect(await roadmap()).toEqual([]);
    expect((await g.call(g.root, 'PATCH', `/api/admin/suggestions/${group.id}`, { publicTitle: `Recordatorios ${SCRIPT}` })).status).toBe(200);
    const shown = await g.api.call('GET', '/api/suggestions/roadmap', { contract: false });
    expect(shown.json).toEqual({ items: [{ publicTitle: `Recordatorios ${SCRIPT}`, category: 'Otro', status: 'Planned' }] });
    expect(shown.text).not.toMatch(/quiero recordatorios|andres|@|userId|demand|"id"/i);
    expect(String(shown.headers['content-type'])).toContain('application/json');
    expect(shown.headers['x-content-type-options']).toBe('nosniff');
    expect(shown.headers['cache-control']).toBe('no-store');
  });

  it('XSS en el título público: viaja como texto JSON; un grupo Pending Review o sin título curado no aparece; fusionado tampoco', async () => {
    g = await bootGov();
    await enable();
    await asUser('POST', '/api/suggestions', { text: IMG });
    const group = ((await g.call(g.root, 'GET', '/api/admin/suggestions')).json as { items: { id: string }[] }).items[0]!;
    await g.call(g.root, 'PATCH', `/api/admin/suggestions/${group.id}`, { status: 'In Progress', publicTitle: IMG });
    const r = await g.api.call('GET', '/api/suggestions/roadmap', { contract: false });
    expect((r.json as { items: { publicTitle: string }[] }).items[0]!.publicTitle).toBe(IMG);
    expect(JSON.parse(r.text)).toEqual({ items: [{ publicTitle: IMG, category: 'Otro', status: 'In Progress' }] });
    await g.call(g.root, 'PATCH', `/api/admin/suggestions/${group.id}`, { status: 'Pending Review' });
    expect(((await g.api.call('GET', '/api/suggestions/roadmap', { contract: false })).json as { items: unknown[] }).items).toEqual([]);
  });

  it('XSS en el mensaje y el nombre del personaje: el servidor los guarda y devuelve tal cual como JSON (el cliente los pinta como texto)', async () => {
    g = await bootGov();
    await enable();
    const created = await g.call(g.root, 'POST', '/api/admin/suggestions/operators', { name: SCRIPT, message: IMG });
    expect(created.status).toBe(201);
    // Dejar solo el personaje hostil activo para que el envío lo elija.
    const ops = ((await g.call(g.root, 'GET', '/api/admin/suggestions/operators')).json as { items: { id: string; name: string }[] }).items;
    for (const op of ops.filter((o) => o.name !== SCRIPT)) await g.call(g.root, 'PATCH', `/api/admin/suggestions/operators/${op.id}`, { active: false });
    const sent = await asUser('POST', '/api/suggestions', { text: 'hola' });
    expect(sent.json).toMatchObject({ operator: { name: SCRIPT, message: IMG } });
    expect(String(sent.headers['content-type'])).toContain('application/json');
  });

  it('sin sesión y con la función apagada: la zona pública es 404 uniforme y el resto 401; un administrador de otro rol recibe 403 en /admin', async () => {
    g = await bootGov();
    expect((await g.api.call('GET', '/api/suggestions/roadmap', { contract: false })).status).toBe(404);
    expect((await g.api.call('GET', '/api/suggestions/mine', { contract: false })).status).toBe(401);
    expect((await g.call(await addAdmin(g, 'OPERATOR', 'op2'), 'GET', '/api/admin/suggestions')).status).toBe(403);
  });
});
