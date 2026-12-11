import { Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import type { EmergencyServices } from '../../../src/application/use-cases/use-case-support.ts';
import { cloudLoggerOptions } from '../../../src/infrastructure/http/cloud-logging.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { SequentialEntropy } from '../../fixtures/emergency-012.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3653 (Feature 023, Bloque G, [GH:#141]): `POST /api/emergency/{token}/finder-contact` sobre la API real y SQLite (`emergency-finder-contact` 0.1.1). Publico, sin cookie ni CSRF. Orden 404 uniforme -> 422 -> 429;
 * 202 de cuerpo fijo; `Retry-After`; tope de cuerpo 413; solo ese segmento admite POST; ningun registro lleva los datos del lector; la clave del limitador no contiene la IP.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-003, INV-023-005, EDGE-023-008, EDGE-023-009
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z';
const PET = ARGOS.id;
const NOTICE = '0.1.0';
const config: EmergencyServices = {
  phoneHmacKey: 'phone-hmac-key-A-0123456789abcdef0123456789',
  publicBaseUrl: 'https://argos.example',
  noticeVersion: NOTICE,
  noticeEffectiveAt: '2026-11-01T00:00:00.000Z',
  entropy: new SequentialEntropy(),
};
const GOOD = { displayName: 'Marta', contact: '+57 300 123 4567', note: 'Lo encontre cerca del parque.' };

async function activated(extra: { logger?: import('fastify').FastifyServerOptions['logger'] } = {}): Promise<{ token: string; andres: string }> {
  api = await createApi(canonicalState(), { emergency: { ...config, entropy: new SequentialEntropy() }, ...extra });
  api.clock.setClock(NOW.slice(0, 10), NOW);
  const andres = await api.login('andres');
  await api.call('PUT', '/api/account/phone', { cookie: andres, body: { phone: '+573001112233' }, ...NC });
  await api.call('PUT', `/api/pets/${PET}/emergency-card/phone-consent`, { cookie: andres, body: { visible: true, noticeVersion: NOTICE }, ...NC });
  await api.call('PUT', `/api/pets/${PET}/critical-allergies`, { cookie: andres, body: { criticalAllergies: ['Penicilina'] }, ...NC });
  const issued = await api.call('POST', `/api/pets/${PET}/emergency-card/activate`, { cookie: andres, body: { consentAccepted: true, noticeVersion: NOTICE }, ...NC });
  return { token: (issued.json as { token: string }).token, andres };
}
const post = (token: string, body: unknown, ip = '203.0.113.9') => api.call('POST', `/api/emergency/${token}/finder-contact`, { cookie: null, csrf: false, body, ip, ...NC });
const rows = () => api.db.prepare('SELECT * FROM pet_finder_contacts ORDER BY created_at').all() as Array<Record<string, string | null>>;

describe('POST /api/emergency/{token}/finder-contact', () => {
  it('[REQ-QRC23-001][INV-023-005] 202 de cuerpo fijo sin cookie ni CSRF, con cabeceras publicas; guarda la fila saneada y la clave HMAC sin la IP', async () => {
    const { token } = await activated();
    const res = await post(token, { ...GOOD, displayName: '  Marta ' });
    expect([res.status, res.json]).toEqual([202, { received: true }]);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(res.setCookie).toBeNull();
    const [row] = rows();
    expect(row).toMatchObject({ pet_id: PET, display_name: 'Marta', contact: '+57 300 123 4567', note: GOOD.note, created_at: NOW, read_at: null });
    expect(row!['limit_key']).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain('203.0.113.9');
    expect(res.text).not.toMatch(/andres|argos|\+573001112233/i); // ningun dato del dueno
  });

  it('[REQ-QRC23-003] 404 uniforme e identico para token invalido, mal formado o QR apagado; gana al 422; con el cupo agotado y el QR apagado sigue siendo 404 (nunca 429)', async () => {
    const { token, andres } = await activated();
    const reference = await post('x'.repeat(43), GOOD);
    expect([reference.status, JSON.parse(reference.text)]).toMatchObject([404, { code: 'ERR-PET-NOT-FOUND', instance: '/emergency' }]);
    expect((await post('corto', { basura: true })).text).toBe(reference.text);
    for (let i = 0; i < 3; i += 1) expect((await post(token, GOOD)).status).toBe(202);
    expect((await post(token, GOOD)).status).toBe(429);
    await api.call('POST', `/api/pets/${PET}/emergency-card/deactivate`, { cookie: andres, ...NC });
    const off = await post(token, GOOD);
    expect([off.status, off.text]).toEqual([404, reference.text]);
    expect((await post(token, { basura: true })).text).toBe(reference.text);
    expect(rows()).toHaveLength(3);
  });

  it('[EDGE-023-009] 422 sin reflejar valores para esquema, HTML y enlaces; JSON invalido tambien 422 (tras resolver el token); los rechazados no suman al limite', async () => {
    const { token } = await activated();
    for (const body of [{ ...GOOD, note: '<img src=x onerror=alert(1)>' }, { ...GOOD, note: 'https://malo.example/x' }, { ...GOOD, contact: '' }, { ...GOOD, extra: true }, { displayName: 'Ana' }]) {
      const res = await post(token, body);
      expect([res.status, problemOf(res).code]).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
      expect(res.text).not.toContain('malo.example');
      expect(res.text).not.toContain('onerror');
    }
    const broken = await api.call('POST', `/api/emergency/${token}/finder-contact`, { cookie: null, csrf: false, body: '{no es json', ip: '203.0.113.9', ...NC });
    expect([broken.status, problemOf(broken).code]).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    expect(rows()).toHaveLength(0);
    for (let i = 0; i < 3; i += 1) expect((await post(token, GOOD)).status).toBe(202);
  });

  it('[REQ-QRC23-003][EDGE-023-009] el 4.o envio de la misma IP y token en una hora es 429 con Retry-After y problem+json; otra IP no se ve afectada; pasada la hora vuelve a aceptar', async () => {
    const { token } = await activated();
    for (let i = 0; i < 3; i += 1) expect((await post(token, GOOD)).status).toBe(202);
    const limited = await post(token, GOOD);
    expect([limited.status, problemOf(limited).code]).toEqual([429, 'ERR-RATE-LIMITED']);
    expect(limited.headers['retry-after']).toBe('3600');
    expect(limited.headers['cache-control']).toBe('no-store');
    expect(String(limited.headers['content-type'])).toContain('application/problem+json');
    expect((await post(token, GOOD, '198.51.100.4')).status).toBe(202);
    api.clock.setClock('2026-11-26', '2026-11-26T16:00:01.000Z');
    expect((await post(token, GOOD)).status).toBe(202);
  });

  it('[REQ-QRC23-003] cuerpo sobre el tope: 413 sin reflejar valores; y solo `{token}/finder-contact` admite POST (el resto, y GET de ese segmento, el mismo 404 uniforme)', async () => {
    const { token } = await activated();
    const big = await post(token, { ...GOOD, note: 'x'.repeat(9000) });
    expect([big.status, problemOf(big).code]).toEqual([413, 'ERR-SCHEMA-VALIDATION-FAILED']);
    const reference = await api.call('GET', '/api/emergency/nada', { cookie: null, csrf: false, ...NC });
    for (const [method, url] of [['POST', `/api/emergency/${token}`], ['POST', `/api/emergency/${token}/otra`], ['POST', `/api/emergency/${token}/finder-contact/`], ['POST', `/api/emergency/${token}/photo`], ['GET', `/api/emergency/${token}/finder-contact`], ['PUT', `/api/emergency/${token}/finder-contact`], ['POST', `/e/${token}/finder-contact`]] as const) {
      const res = await api.call(method, url, { cookie: null, csrf: false, body: GOOD, ...NC });
      expect([res.status, res.text], `${method} ${url}`).toEqual([404, reference.text]);
    }
    expect(rows()).toHaveLength(0);
  });

  it('[REQ-QRC23-004] ningun registro de la aplicacion contiene el nombre, el medio de contacto ni la nota del lector, ni el token', async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(chunk.toString('utf8'));
        done();
      },
    });
    const { token } = await activated({ logger: { ...cloudLoggerOptions({ databaseUrl: undefined }), stream } });
    await post(token, { displayName: 'Zoraida Unica', contact: 'zoraida.unica@example.com', note: 'nota-secreta-del-lector' });
    await post(token, { displayName: 'Zoraida Unica', contact: '3009998877', note: '<b>nota-secreta-del-lector</b>' });
    const dump = lines.join('\n');
    expect(dump.length).toBeGreaterThan(0);
    for (const secret of ['Zoraida', 'zoraida.unica', '3009998877', 'nota-secreta-del-lector', token]) expect(dump).not.toContain(secret);
  });
});
