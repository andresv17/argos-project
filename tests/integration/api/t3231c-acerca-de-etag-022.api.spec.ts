import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_EMAIL, adminKit, adminLogin, staticRootWithAdmin, OWN_ORIGIN } from '../../fixtures/admin-fixtures.ts';
import { createApi, type Api } from './api-harness.ts';

/**
 * T3231 [TEST] (GH:#155; REQ-PUL22-004, EDGE-022-002): `GET /api/about` público con `ETag` y `Cache-Control` que obliga a revalidar; 304 con `If-None-Match`;
 * tras editar en /admin el ETag cambia y la revalidación devuelve el texto nuevo. Sin cookies.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});
const NOW = '2026-11-23T12:00:00.000Z';
void ADMIN_EMAIL;

async function boot() {
  const kit = adminKit();
  const a = await createApi(undefined, { admin: kit.admin, staticRoot: staticRootWithAdmin() });
  api = a;
  a.clock.setClock(NOW.slice(0, 10), NOW);
  const { cookie } = await adminLogin(a);
  return { a, cookie: cookie! };
}
const readPublic = (a: Api, headers: Record<string, string> = {}) => a.call('GET', '/api/about', { csrf: false, contract: false, headers });

describe('t3231c GET /api/about con ETag [REQ-PUL22-004] [EDGE-022-002]', () => {
  it('[REQ-PUL22-004] 200 con ETag y Cache-Control que obliga a revalidar (no-cache), sin cookies', async () => {
    const { a } = await boot();
    const r = await readPublic(a);
    expect(r.status).toBe(200);
    expect(String(r.headers['etag'])).toMatch(/^"[A-Za-z0-9_-]+"$|^W\/"[A-Za-z0-9_-]+"$/);
    expect(String(r.headers['cache-control'])).toMatch(/no-cache/);
    expect(r.headers['set-cookie']).toBeUndefined();
  });
  it('If-None-Match con el ETag vigente: 304 sin cuerpo y con el mismo ETag', async () => {
    const { a } = await boot();
    const first = await readPublic(a);
    const second = await readPublic(a, { 'if-none-match': String(first.headers['etag']) });
    expect(second.status).toBe(304);
    expect(second.text).toBe('');
    expect(second.headers['etag']).toBe(first.headers['etag']);
  });
  it('tras editar el texto en /admin el ETag cambia y la revalidación devuelve 200 con el texto nuevo', async () => {
    const { a, cookie } = await boot();
    const first = await readPublic(a);
    const put = await a.call('PUT', '/api/admin/about', { cookie, contract: false, body: { bodyMarkdown: 'Texto nuevo', photoAlt: '' }, headers: { origin: OWN_ORIGIN, 'if-match': '"0"' } });
    expect(put.status).toBe(200);
    const second = await readPublic(a, { 'if-none-match': String(first.headers['etag']) });
    expect(second.status).toBe(200);
    expect(second.headers['etag']).not.toBe(first.headers['etag']);
    expect((second.json as { bodyMarkdown: string }).bodyMarkdown).toBe('Texto nuevo');
  });
});
