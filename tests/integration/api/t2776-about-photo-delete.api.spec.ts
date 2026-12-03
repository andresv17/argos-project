import { afterEach, describe, expect, it } from 'vitest';
import { adminKit, adminLogin, staticRootWithAdmin, OWN_ORIGIN } from '../../fixtures/admin-fixtures.ts';
import { jpegWithExif } from '../../fixtures/about-fixtures.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../../fixtures/media-harness.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T2776 (020, Bloque C, [GH:#135]; REQ-MED20-004, EDGE-020-008, NFR-020-004): `DELETE /api/admin/about/photo`. Mismas comprobaciones y orden que el PUT de la foto
 * (X-Argos-Request 403 -> sesion 404 uniforme -> origen 403 -> If-Match 422 -> obsoleto 412), borrado logico inmediato, fisico por cola, auditoria sin valores e idempotencia.
 *
 * @implements REQ-MED20-004, EDGE-020-008, NFR-020-004
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});
const NOW = '2026-12-03T12:00:00.000Z';
const problem = (r: ApiResponse): { status: number; code: string } => ({ status: r.status, code: (r.json as { code: string }).code });

async function boot() {
  const kit = adminKit();
  const storage = new ControlledStorage(() => new Date(NOW));
  const a = await createApi(undefined, { admin: kit.admin, staticRoot: staticRootWithAdmin(), media: { storage, limits: DEFAULT_LIMITS } });
  api = a;
  a.clock.setClock(NOW.slice(0, 10), NOW);
  const { cookie } = await adminLogin(a);
  const adminId = (a.db.prepare('SELECT admin_id AS id FROM admin_identities').get() as { id: string }).id;
  return { a, storage, cookie: cookie!, adminId };
}
const putPhoto = (a: Api, cookie: string, ifMatch: string) => a.call('PUT', '/api/admin/about/photo', { cookie, raw: jpegWithExif(), contract: false, headers: { origin: OWN_ORIGIN, 'content-type': 'image/jpeg', 'if-match': ifMatch } });
const putText = (a: Api, cookie: string, ifMatch: string) => a.call('PUT', '/api/admin/about', { cookie, body: { bodyMarkdown: 'Texto', photoAlt: 'Pie de la foto' }, contract: false, headers: { origin: OWN_ORIGIN, 'if-match': ifMatch } });
const del = (a: Api, cookie: string | null, ifMatch?: string, extra: Record<string, string> = {}) =>
  a.call('DELETE', '/api/admin/about/photo', { cookie, contract: false, headers: { origin: OWN_ORIGIN, ...(ifMatch === undefined ? {} : { 'if-match': ifMatch }), ...extra } });
const rowOf = (a: Api) => a.db.prepare('SELECT body_markdown, photo_object_key, photo_alt, version FROM about_content').get() as { body_markdown: string; photo_object_key: string | null; photo_alt: string; version: number };
const audit = (a: Api) => a.db.prepare('SELECT admin_id, action, object_ref FROM admin_audit_entries WHERE action = ?').all('ABOUT_PHOTO_DELETE') as Array<{ admin_id: string; action: string; object_ref: string | null }>;

describe('T2776 DELETE /api/admin/about/photo [REQ-MED20-004]', () => {
  it('con foto: 200 con la vista sin foto, etag nuevo, texto y pie conservados, objeto purgado y auditoria sin valores', async () => {
    const { a, storage, cookie, adminId } = await boot();
    expect((await putText(a, cookie, '"0"')).status).toBe(200);
    expect((await putPhoto(a, cookie, '"1"')).status).toBe(200);
    const key = rowOf(a).photo_object_key!;
    expect(await storage.keys('about/')).toEqual([key]);
    const r = await del(a, cookie, '"2"');
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ bodyMarkdown: 'Texto', photoUrl: null, photoAlt: 'Pie de la foto', version: 3, etag: '"3"' });
    expect(r.headers['etag']).toBe('"3"');
    expect(String(r.headers['cache-control'])).toBe('no-store');
    expect(rowOf(a)).toMatchObject({ photo_object_key: null, photo_alt: 'Pie de la foto', body_markdown: 'Texto', version: 3 });
    expect(await storage.keys('about/')).toEqual([]);
    expect(audit(a)).toEqual([{ admin_id: adminId, action: 'ABOUT_PHOTO_DELETE', object_ref: 'about' }]);
    expect(JSON.stringify(a.db.prepare('SELECT * FROM admin_audit_entries').all())).not.toContain(key);
    expect((await a.call('GET', '/api/about', { csrf: false, contract: false })).json).toMatchObject({ photoUrl: null });
    expect(problem(await a.call('GET', '/api/about/photo', { csrf: false, contract: false })).status).toBe(404);
  });

  it('If-Match obsoleto: 412 y no cambia nada; ausente o mal formado: 422', async () => {
    const { a, storage, cookie } = await boot();
    await putPhoto(a, cookie, '"0"');
    const before = rowOf(a);
    expect(problem(await del(a, cookie, '"0"'))).toEqual({ status: 412, code: 'ERR-ACE10-PRECONDITION-FAILED' });
    expect(problem(await del(a, cookie))).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect(problem(await del(a, cookie, 'W/"1"'))).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect(rowOf(a)).toEqual(before);
    expect((await storage.keys('about/')).length).toBe(1);
    expect(audit(a)).toEqual([]);
  });

  it('[EDGE-020-008] sin foto: idempotente (200, sin auditoria duplicada); con If-Match obsoleto sigue siendo 412', async () => {
    const { a, cookie } = await boot();
    expect((await putText(a, cookie, '"0"')).status).toBe(200);
    expect(problem(await del(a, cookie, '"0"')).status).toBe(412);
    const r = await del(a, cookie, '"1"');
    expect([r.status, (r.json as { photoUrl: unknown }).photoUrl]).toEqual([200, null]);
    expect(audit(a)).toEqual([]);
    expect((await del(a, cookie, (r.json as { etag: string }).etag)).status).toBe(200);
    expect(audit(a)).toEqual([]);
  });

  it('sin sesion de administracion: el MISMO 404 uniforme; sin X-Argos-Request: 403 antes de la sesion', async () => {
    const { a, cookie } = await boot();
    await putPhoto(a, cookie, '"0"');
    const anonymous = await del(a, null, '"1"');
    const inventada = await del(a, 'argos_admin_session=' + 'y'.repeat(43), '"1"');
    expect([anonymous.status, inventada.status]).toEqual([404, 404]);
    expect(inventada.json).toEqual(anonymous.json);
    expect((await a.call('DELETE', '/api/admin/about/photo', { cookie, csrf: false, contract: false, headers: { origin: OWN_ORIGIN, 'if-match': '"1"' } })).status).toBe(403);
    expect(rowOf(a).photo_object_key).toMatch(/^about\/photo\//);
  });

  it('origen ajeno: 403 y no borra', async () => {
    const { a, cookie } = await boot();
    await putPhoto(a, cookie, '"0"');
    const r = await del(a, cookie, '"1"', { origin: 'https://evil.example' });
    expect(problem(r)).toEqual({ status: 403, code: 'ERR-AUTH-CSRF-REJECTED' });
    expect(rowOf(a).photo_object_key).toMatch(/^about\/photo\//);
  });
});
