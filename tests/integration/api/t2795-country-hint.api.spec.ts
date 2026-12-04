import { Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { cloudLoggerOptions } from '../../../src/infrastructure/http/cloud-logging.ts';
import { COUNTRY_HEADER, parseCountryHint } from '../../../src/infrastructure/http/country-hint.ts';
import { createApi, type Api } from './api-harness.ts';

/**
 * T2795 (020, Bloque D, [GH:#136]; REQ-LOC20-003, REQ-LOC20-004, INV-020-004, EDGE-020-005, NFR-020-003): `GET /api/account/country-hint`. Lee solo la cabecera `CF-IPCountry` (`^[A-Z]{2}$`, sin
 * `XX` ni `T1`); exige sesion y `X-Argos-Request`; `no-store`; limitador por usuario propio; ni la IP ni el pais en los registros.
 *
 * @implements REQ-LOC20-004, INV-020-004, EDGE-020-005, NFR-020-003
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const hint = (a: Api, cookie: string | null, headers: Record<string, string> = {}, csrf = true) => a.call('GET', '/api/account/country-hint', { cookie, contract: false, csrf, headers });

describe('t2795 parseCountryHint', () => {
  it('acepta solo dos letras mayusculas; descarta XX, T1 y todo lo demas', () => {
    expect([parseCountryHint('CO'), parseCountryHint(' MX '), parseCountryHint('US')]).toEqual(['CO', 'MX', 'US']);
    for (const bad of ['XX', 'T1', 'co', 'COL', 'C', '', '1A', 'C0', '--', undefined, null, 42, ['CO', 'MX']]) expect(parseCountryHint(bad)).toBeNull();
    expect(COUNTRY_HEADER).toBe('cf-ipcountry');
  });
});

describe('t2795 GET /api/account/country-hint', () => {
  it('con cabecera valida: 200 { country }, no-store y sin cookies nuevas', async () => {
    api = await createApi();
    const cookie = await api.login('andres');
    const r = await hint(api, cookie, { 'cf-ipcountry': 'MX' });
    expect([r.status, r.json]).toEqual([200, { country: 'MX' }]);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.setCookie).toBeNull();
  });
  it('[EDGE-020-005] sin cabecera o con valores invalidos: country null', async () => {
    api = await createApi();
    const cookie = await api.login('andres');
    for (const value of [undefined, 'XX', 'T1', 'mx', 'MEX', ' ', '<script>']) {
      const r = await hint(api, cookie, value === undefined ? {} : { 'cf-ipcountry': value });
      expect([r.status, r.json]).toEqual([200, { country: null }]);
    }
  });
  it('INV-020-004: la IP y X-Forwarded-For no influyen; solo manda la cabecera de pais', async () => {
    api = await createApi();
    const cookie = await api.login('andres');
    const r = await hint(api, cookie, { 'x-forwarded-for': '203.0.113.9', 'cf-connecting-ip': '203.0.113.9' });
    expect(r.json).toEqual({ country: null });
  });
  it('sin sesion: 401; sin X-Argos-Request: 403 CSRF antes de la sesion', async () => {
    api = await createApi();
    expect((await hint(api, null)).status).toBe(401);
    const cookie = await api.login('andres');
    const r = await hint(api, cookie, { 'cf-ipcountry': 'CO' }, false);
    expect([r.status, (r.json as { code: string }).code]).toEqual([403, 'ERR-AUTH-CSRF-REJECTED']);
  });
  it('limitador por usuario: la 31.a peticion en la hora da 429 ERR-RATE-LIMITED con Retry-After; otro usuario no se afecta', async () => {
    api = await createApi();
    const andres = await api.login('andres');
    for (let i = 0; i < 30; i += 1) expect((await hint(api, andres, { 'cf-ipcountry': 'CO' })).status).toBe(200);
    const limited = await hint(api, andres, { 'cf-ipcountry': 'CO' });
    expect([limited.status, (limited.json as { code: string }).code]).toEqual([429, 'ERR-RATE-LIMITED']);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    const maria = await api.login('maria.v');
    expect((await hint(api, maria)).status).toBe(200);
  });
  it('no deja rastro del pais ni de la IP en los registros ni en la base', async () => {
    const lines: string[] = [];
    const stream = new Writable({ write(chunk: Buffer, _enc, done) { lines.push(chunk.toString('utf8')); done(); } });
    api = await createApi(undefined, { logger: { ...cloudLoggerOptions({ databaseUrl: undefined }), stream } });
    const cookie = await api.login('andres');
    await api.call('GET', '/api/account/country-hint', { cookie, contract: false, headers: { 'cf-ipcountry': 'ZW', 'x-forwarded-for': '198.51.100.77' }, ip: '198.51.100.77' });
    const dump = lines.join('\n');
    expect(dump.length).toBeGreaterThan(0);
    expect(dump).not.toContain('198.51.100.77');
    expect(dump).not.toMatch(/"ZW"|cf-ipcountry|\bZW\b/i);
    expect(api.dump()).not.toContain('ZW');
    expect(api.dump()).not.toContain('198.51.100.77');
  });
});
