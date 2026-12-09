/**
 * T3314 (022, Bloque F, #34): personajes de presentacion («operadores») y cabecera en `/api/admin/suggestions/operators*` y `/header*` (contrato `suggestions` 0.1.0): alta/edicion/orden/activo/borrado
 * (solo nombre de presentacion, mensaje, orden y activo; SIN identidad), minimo 1 activo, foto con saneo existente (lista blanca MIME por firma, <= 512 KiB, sin EXIF, prefijo `suggestions/`),
 * cabecera (texto = parametro `suggestions.header_text`, foto aparte) y semilla de los 4 mensajes del inbox sin binarios. El texto se guarda y se devuelve como TEXTO.
 *
 * @implements REQ-SUG22-003, REQ-SUG22-006, REQ-SUG22-011, REQ-SUG22-013, REQ-SUG22-014, EDGE-022-008
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FORBIDDEN_MARKS, jpegWithExif, pngWithMetadata } from '../../fixtures/about-fixtures.ts';
import { addAdmin, bootGov, type Gov } from '../../fixtures/admin-governance-015.ts';
import { JPEG, PDF } from '../../fixtures/media-harness.ts';

let g: Gov;
afterEach(async () => g?.api.close());

const OP = '/api/admin/suggestions/operators';
const code = (r: { json: unknown }): string | undefined => (r.json as { code?: string } | undefined)?.code;
const list = async (): Promise<{ id: string; name: string; message: string; photoUrl: string | null; position: number; active: boolean }[]> => ((await g.call(g.root, 'GET', OP)).json as { items: never[] }).items;
const create = (body: unknown, csrf = true) => g.call(g.root, 'POST', OP, body, { csrf });
const photo = (id: string, bytes: Uint8Array, type = 'image/jpeg', who: { cookie: string } | null = g.root) =>
  g.api.call('PUT', `${OP}/${id}/photo`, { cookie: who?.cookie ?? null, raw: bytes, headers: { 'content-type': type }, contract: false });
const storedKey = (id: string): string | null => (g.api.db.prepare('SELECT photo_object_id AS k FROM suggestion_operators WHERE id = ?').get(id) as { k: string | null } | undefined)?.k ?? null;
const allFour = ['Mara', 'Munchies', 'Pancho', 'Mota'];

describe('T3314 semilla [REQ-SUG22-003]', () => {
  it('la base nueva trae los 4 personajes del inbox (Mara, Munchies, Pancho, Mota), activos y SIN foto ni identidad', async () => {
    g = await bootGov();
    const items = await list();
    expect(items.map((i) => i.name)).toEqual(allFour);
    expect(items.every((i) => i.active && i.photoUrl === null && i.message.length > 20)).toBe(true);
    expect(items.map((i) => i.position)).toEqual([1, 2, 3, 4]);
    expect(JSON.stringify(items)).not.toMatch(/@|userId|email/i);
  });
});

describe('T3314 acceso [REQ-SUG22-006]', () => {
  it('sin sesion de administracion 404 uniforme; CSRF 403 antes de la sesion; solo SUPER_ADMIN (PLATFORM_ADMIN) lista; OPERATOR y SUPPORT = 403 ERR-SUG-ADMIN-FORBIDDEN', async () => {
    g = await bootGov();
    expect((await g.call(null, 'GET', OP)).status).toBe(404);
    expect((await g.call(null, 'POST', OP, { name: 'a', message: 'b' }, { csrf: false })).status).toBe(403);
    expect((await g.call(null, 'POST', OP, { name: 'a', message: 'b' })).status).toBe(404);
    expect((await g.call({ cookie: g.andres }, 'GET', OP)).status).toBe(404);
    expect((await g.call(g.root, 'GET', OP)).status).toBe(200);
    for (const kind of ['OPERATOR', 'SUPPORT'] as const) {
      const r = await g.call(await addAdmin(g, kind, kind.toLowerCase()), 'GET', OP);
      expect([r.status, code(r)], kind).toEqual([403, 'ERR-SUG-ADMIN-FORBIDDEN']);
    }
  });
});

describe('T3314 alta, edicion y borrado [REQ-SUG22-003, REQ-SUG22-013]', () => {
  it('crea con orden y activo por defecto; el texto con HTML se guarda y devuelve como TEXTO', async () => {
    g = await bootGov();
    const r = await create({ name: '<b>Lola</b>', message: '<script>alert(1)</script> Hola' });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ name: '<b>Lola</b>', message: '<script>alert(1)</script> Hola', photoUrl: null, position: 0, active: true });
    expect(String(r.headers['content-type'])).toContain('application/json');
    expect(r.headers['cache-control']).toBe('no-store');
  });
  it('invalidos: nombre vacio/largo, mensaje largo, control, orden fuera de rango = 422 ERR-SUG-INVALID; campos de identidad o ajenos = 422 ERR-SCHEMA-VALIDATION-FAILED', async () => {
    g = await bootGov();
    for (const body of [{ name: '', message: 'm' }, { name: 'x'.repeat(81), message: 'm' }, { name: 'n', message: 'x'.repeat(601) }, { name: 'a\u0000b', message: 'm' }, { name: 'n', message: 'm', position: 1001 }, { name: 'n', message: 'm', position: -1 }]) {
      const r = await create(body);
      expect([r.status, code(r)], JSON.stringify(body).slice(0, 40)).toEqual([422, 'ERR-SUG-INVALID']);
    }
    for (const body of [{ name: 'n', message: 'm', email: 'a@b.c' }, { name: 'n', message: 'm', userId: 'u' }, { name: 'n' }, { message: 'm' }, [], { name: 5, message: 'm' }, { name: 'n', message: 'm', active: 'si' }]) {
      const r = await create(body);
      expect([r.status, code(r)], JSON.stringify(body).slice(0, 40)).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
    expect(await list()).toHaveLength(4);
  });
  it('edita nombre, mensaje, orden y activo; PATCH vacio o ajeno = 422; inexistente = 404', async () => {
    g = await bootGov();
    const [first] = await list();
    const r = await g.call(g.root, 'PATCH', `${OP}/${first!.id}`, { name: 'Maraton', message: 'Nuevo', position: 9, active: true });
    expect([r.status, r.json]).toEqual([200, { id: first!.id, name: 'Maraton', message: 'Nuevo', photoUrl: null, position: 9, active: true }]);
    expect((await g.call(g.root, 'PATCH', `${OP}/${first!.id}`, {})).status).toBe(422);
    expect((await g.call(g.root, 'PATCH', `${OP}/${first!.id}`, { role: 'x' })).status).toBe(422);
    expect((await g.call(g.root, 'PATCH', `${OP}/00000000-0000-4000-8000-000000000009`, { name: 'x' })).status).toBe(404);
    expect((await g.call(g.root, 'PATCH', `${OP}/no-uuid`, { name: 'x' })).status).toBe(404);
  });
  it('[EDGE-022-008] minimo 1 activo: desactivar o borrar el ultimo activo = 422 ERR-SUG-INVALID; borrar uno inactivo o uno activo con otro activo si se puede', async () => {
    g = await bootGov();
    const items = await list();
    for (const op of items.slice(0, 3)) expect((await g.call(g.root, 'PATCH', `${OP}/${op.id}`, { active: false })).status).toBe(200);
    const last = items[3]!;
    const off = await g.call(g.root, 'PATCH', `${OP}/${last.id}`, { active: false });
    expect([off.status, code(off)]).toEqual([422, 'ERR-SUG-INVALID']);
    const del = await g.call(g.root, 'DELETE', `${OP}/${last.id}`);
    expect([del.status, code(del)]).toEqual([422, 'ERR-SUG-INVALID']);
    expect((await g.call(g.root, 'DELETE', `${OP}/${items[0]!.id}`)).status).toBe(204);
    expect((await list()).map((i) => i.name)).toEqual(['Munchies', 'Pancho', 'Mota']);
    expect((await g.call(g.root, 'PATCH', `${OP}/${items[1]!.id}`, { active: true })).status).toBe(200);
    expect((await g.call(g.root, 'DELETE', `${OP}/${last.id}`)).status).toBe(204);
    expect((await g.call(g.root, 'DELETE', `${OP}/${last.id}`)).status).toBe(404);
  });
});

describe('T3314 foto [REQ-SUG22-011, REQ-SUG22-014]', () => {
  it('[REQ-SUG22-011][REQ-SUG22-014] JPEG y PNG con EXIF/XMP/comentarios: se guardan SIN metadatos, con prefijo suggestions/operators/ y la respuesta trae photoUrl', async () => {
    g = await bootGov();
    const [op] = await list();
    for (const [bytes, type] of [[jpegWithExif(), 'image/jpeg'], [pngWithMetadata(), 'image/png']] as const) {
      const r = await photo(op!.id, bytes, type);
      expect(r.status, type).toBe(200);
      const key = storedKey(op!.id)!;
      expect(key).toMatch(/^suggestions\/operators\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/);
      const stored = await g.api.deps.media!.storage.get(key);
      const text = Buffer.from(stored!.bytes).toString('latin1');
      for (const mark of FORBIDDEN_MARKS) expect(text, `${type} ${mark}`).not.toContain(mark);
      expect((r.json as { photoUrl: string | null }).photoUrl).toEqual(expect.stringContaining('suggestions/operators/'));
    }
  });
  it('reemplazar la foto borra el objeto anterior del almacen', async () => {
    g = await bootGov();
    const [op] = await list();
    await photo(op!.id, JPEG());
    const first = storedKey(op!.id)!;
    await photo(op!.id, jpegWithExif());
    expect(storedKey(op!.id)).not.toBe(first);
    expect(await g.api.deps.media!.storage.get(first)).toBeNull();
  });
  it('borrar el personaje borra su foto', async () => {
    g = await bootGov();
    const [op] = await list();
    await photo(op!.id, JPEG());
    const key = storedKey(op!.id)!;
    expect((await g.call(g.root, 'DELETE', `${OP}/${op!.id}`)).status).toBe(204);
    expect(await g.api.deps.media!.storage.get(key)).toBeNull();
  });
  it('fuera de politica: PDF, tipo no imagen y bytes vacios = 422 ERR-SCHEMA-VALIDATION-FAILED sin guardar; mas de 512 KiB = 413; el MIME lo decide la firma, no la cabecera', async () => {
    g = await bootGov();
    const [op] = await list();
    for (const [bytes, type] of [[PDF(), 'image/jpeg'], [new Uint8Array(), 'image/jpeg'], [PDF(), 'application/pdf']] as const) {
      const r = await photo(op!.id, bytes, type);
      expect([r.status, code(r)], type).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
    const big = await photo(op!.id, JPEG(524_289));
    expect(big.status).toBe(413);
    expect(storedKey(op!.id)).toBeNull();
    expect((await photo(op!.id, JPEG(524_288))).status).toBe(200);
    // El tipo lo decide la firma: un JPEG valido con cabecera application/pdf se acepta como JPEG.
    expect((await photo(op!.id, JPEG(), 'application/pdf')).status).toBe(200);
  });
  it('sin sesion de administracion 404 y sin X-Argos-Request 403, antes de leer el cuerpo; personaje inexistente 404', async () => {
    g = await bootGov();
    const [op] = await list();
    expect((await photo(op!.id, JPEG(), 'image/jpeg', null)).status).toBe(404);
    expect((await g.api.call('PUT', `${OP}/${op!.id}/photo`, { cookie: g.root.cookie, raw: JPEG(), csrf: false, headers: { 'content-type': 'image/jpeg' }, contract: false })).status).toBe(403);
    expect((await photo('00000000-0000-4000-8000-000000000009', JPEG())).status).toBe(404);
  });
});

describe('T3314 cabecera [REQ-SUG22-002, REQ-SUG22-011]', () => {
  it('GET devuelve el texto vigente (el del codigo si el parametro esta vacio) y headerPhotoUrl null sin foto; PUT de foto la guarda y la expone', async () => {
    g = await bootGov();
    const h0 = await g.call(g.root, 'GET', '/api/admin/suggestions/header');
    expect(h0.status).toBe(200);
    expect(h0.json).toMatchObject({ headerPhotoUrl: null });
    expect((h0.json as { headerText: string }).headerText.length).toBeGreaterThan(0);
    const put = await g.api.call('PUT', '/api/admin/suggestions/header/photo', { cookie: g.root.cookie, raw: jpegWithExif(), headers: { 'content-type': 'image/jpeg' }, contract: false });
    expect(put.status).toBe(200);
    expect((put.json as { headerPhotoUrl: string }).headerPhotoUrl).toEqual(expect.stringContaining('suggestions/header/'));
    const stored = await g.api.deps.media!.storage.list('suggestions/header/');
    expect(stored).toHaveLength(1);
    const bytes = (await g.api.deps.media!.storage.get(stored[0]!.key))!.bytes;
    for (const mark of FORBIDDEN_MARKS) expect(Buffer.from(bytes).toString('latin1')).not.toContain(mark);
    const again = await g.api.call('PUT', '/api/admin/suggestions/header/photo', { cookie: g.root.cookie, raw: JPEG(), headers: { 'content-type': 'image/jpeg' }, contract: false });
    expect(again.status).toBe(200);
    expect(await g.api.deps.media!.storage.list('suggestions/header/')).toHaveLength(1);
  });
  it('foto de cabecera fuera de politica = 422; sin sesion 404', async () => {
    g = await bootGov();
    const bad = await g.api.call('PUT', '/api/admin/suggestions/header/photo', { cookie: g.root.cookie, raw: PDF(), headers: { 'content-type': 'image/jpeg' }, contract: false });
    expect(bad.status).toBe(422);
    const anon = await g.api.call('PUT', '/api/admin/suggestions/header/photo', { cookie: null, raw: JPEG(), headers: { 'content-type': 'image/jpeg' }, contract: false });
    expect(anon.status).toBe(404);
  });
});

describe('T3314 el portal usa los personajes [REQ-SUG22-003]', () => {
  it('el envio devuelve el nombre, el mensaje y la URL de la foto de un personaje activo; /config devuelve la URL de la foto de cabecera', async () => {
    g = await bootGov();
    await g.api.deps.uow.runInTransaction(async (r) => {
      const cur = await r.adminParameters.find('suggestions.enabled');
      await r.adminParameters.compareAndSet('suggestions.enabled', 'prueba', { value: 'true', updatedAt: '2026-11-05T12:00:00.000Z' }, cur);
    });
    g.api.db.prepare("INSERT INTO ai_consents (user_id, purpose, notice_version, granted_at) SELECT id, 'AI', 'ai-1', '2026-11-05T12:00:00.000Z' FROM users WHERE true ON CONFLICT (user_id, purpose, notice_version) DO NOTHING").run(); // E1: enviar exige consentimiento unico de IA
    for (const op of await list()) if (op.name !== 'Mara') await g.call(g.root, 'DELETE', `${OP}/${op.id}`);
    const [mara] = await list();
    await photo(mara!.id, JPEG());
    await g.api.call('PUT', '/api/admin/suggestions/header/photo', { cookie: g.root.cookie, raw: JPEG(), headers: { 'content-type': 'image/jpeg' }, contract: false });
    const sent = await g.api.call('POST', '/api/suggestions', { cookie: g.andres, body: { text: 'hola' }, contract: false });
    expect(sent.status).toBe(201);
    const operator = (sent.json as { operator: { name: string; photoUrl: string | null; message: string } }).operator;
    expect(operator.name).toBe('Mara');
    expect(operator.photoUrl).toEqual(expect.stringContaining('suggestions/operators/'));
    const cfg = (await g.api.call('GET', '/api/suggestions/config', { cookie: g.andres, contract: false })).json as { headerPhotoUrl: string | null };
    expect(cfg.headerPhotoUrl).toEqual(expect.stringContaining('suggestions/header/'));
  });
});
