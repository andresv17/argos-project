import { afterEach, describe, expect, it } from 'vitest';
import type { EmergencyServices } from '../../../src/application/use-cases/use-case-support.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { SequentialEntropy } from '../../fixtures/emergency-012.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3656 (Feature 023, Bloque G, [GH:#141]; `emergency-finder-contact` 0.2.0 APPROVED): marcar leido (estado compartido, idempotente), borrar (definitivo, 204, 404 uniforme a no titulares) y tope de 10 contactos
 * aceptados por mascota y dia natural (America/Bogota) con `ERR-RATE-LIMITED` (429 uniforme) y `Retry-After`; borrar NO devuelve cupo.
 *
 * @implements REQ-QRC23-002, REQ-QRC23-005, INV-023-005, EDGE-023-008
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z'; // 10:00 en America/Bogota
const PET = ARGOS.id;
const NOTICE = '0.1.0';
const config: EmergencyServices = { phoneHmacKey: 'phone-hmac-key-A-0123456789abcdef0123456789', publicBaseUrl: 'https://argos.example', noticeVersion: NOTICE, noticeEffectiveAt: '2026-11-01T00:00:00.000Z', entropy: new SequentialEntropy() };

async function setup(): Promise<{ token: string; andres: string; maria: string }> {
  api = await createApi(canonicalState(), { emergency: { ...config, entropy: new SequentialEntropy() } });
  api.clock.setClock(NOW.slice(0, 10), NOW);
  const andres = await api.login('andres');
  await api.call('PUT', '/api/account/phone', { cookie: andres, body: { phone: '+573001112233' }, ...NC });
  await api.call('PUT', `/api/pets/${PET}/emergency-card/phone-consent`, { cookie: andres, body: { visible: true, noticeVersion: NOTICE }, ...NC });
  await api.call('PUT', `/api/pets/${PET}/critical-allergies`, { cookie: andres, body: { criticalAllergies: ['Penicilina'] }, ...NC });
  const issued = await api.call('POST', `/api/pets/${PET}/emergency-card/activate`, { cookie: andres, body: { consentAccepted: true, noticeVersion: NOTICE }, ...NC });
  return { token: (issued.json as { token: string }).token, andres, maria: await api.login('maria.v') };
}
const leave = (token: string, ip: string, name = 'Marta') => api.call('POST', `/api/emergency/${token}/finder-contact`, { cookie: null, csrf: false, body: { displayName: name, contact: '3001234567' }, ip, ...NC });
const list = async (cookie: string): Promise<Array<{ id: string; readAt: string | null }>> => ((await api.call('GET', `/api/pets/${PET}/finder-contacts`, { cookie, ...NC })).json as { contacts: Array<{ id: string; readAt: string | null }> }).contacts;

describe('marcar leido y borrar (0.2.0)', () => {
  it('[REQ-QRC23-002] leer es idempotente, queda compartido y el listado trae id y readAt; solo titulares (404 uniforme al resto)', async () => {
    const { token, andres, maria } = await setup();
    await leave(token, '203.0.113.9');
    const [contact] = await list(andres);
    expect(contact?.readAt).toBeNull();
    const url = `/api/pets/${PET}/finder-contacts/${contact!.id}/read`;
    const first = await api.call('POST', url, { cookie: andres, body: {}, ...NC });
    expect([first.status, first.json]).toEqual([200, { id: contact!.id, readAt: NOW }]);
    api.clock.setClock('2026-11-26', '2026-11-26T15:05:00.000Z');
    const again = await api.call('POST', url, { cookie: andres, body: {}, ...NC });
    expect((again.json as { readAt: string }).readAt).toBe(NOW); // repetir no cambia readAt
    expect((await list(andres))[0]?.readAt).toBe(NOW);
    const denied = await api.call('POST', url, { cookie: maria, body: {}, ...NC });
    expect([denied.status, problemOf(denied).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
    const anon = await api.call('POST', url, { cookie: null, body: {}, ...NC });
    expect(anon.status).toBe(401);
    const missing = await api.call('POST', `/api/pets/${PET}/finder-contacts/nope/read`, { cookie: andres, body: {}, ...NC });
    expect([missing.status, problemOf(missing).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
  });

  it('[REQ-QRC23-005] borrar es definitivo (204), el segundo borrado y el de un no titular dan 404 uniforme', async () => {
    const { token, andres, maria } = await setup();
    await leave(token, '203.0.113.9');
    const [contact] = await list(andres);
    const url = `/api/pets/${PET}/finder-contacts/${contact!.id}`;
    const denied = await api.call('DELETE', url, { cookie: maria, ...NC });
    expect([denied.status, problemOf(denied).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
    expect((await list(andres)).length).toBe(1);
    expect((await api.call('DELETE', url, { cookie: andres, ...NC })).status).toBe(204);
    expect(await list(andres)).toEqual([]);
    const gone = await api.call('DELETE', url, { cookie: andres, ...NC });
    expect([gone.status, problemOf(gone).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
  });
});

describe('tope diario de 10 contactos por mascota (0.2.0)', () => {
  it('[REQ-QRC23-005][EDGE-023-008] el 11.o del dia da 429 ERR-RATE-LIMITED con Retry-After hasta la medianoche de Bogota; borrar no devuelve cupo; al dia siguiente vuelve', async () => {
    const { token, andres } = await setup();
    for (let i = 0; i < 10; i += 1) expect((await leave(token, `203.0.113.${10 + Math.floor(i / 3)}`, `L${i}`)).status).toBe(202);
    const capped = await leave(token, '203.0.113.50');
    expect([capped.status, problemOf(capped).code]).toEqual([429, 'ERR-RATE-LIMITED']);
    expect(capped.headers['retry-after']).toBe(String(14 * 3600)); // 10:00 -> 00:00 de Bogota
    // borrar NO devuelve cupo
    const [first] = await list(andres);
    await api.call('DELETE', `/api/pets/${PET}/finder-contacts/${first!.id}`, { cookie: andres, ...NC });
    expect((await leave(token, '203.0.113.51')).status).toBe(429);
    // dia natural siguiente (Bogota): 2026-11-27T05:00Z
    api.clock.setClock('2026-11-27', '2026-11-27T05:00:00.000Z');
    expect((await leave(token, '203.0.113.52')).status).toBe(202);
  });
});
