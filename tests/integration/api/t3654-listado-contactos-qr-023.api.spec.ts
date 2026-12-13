import { afterEach, describe, expect, it } from 'vitest';
import type { EmergencyServices } from '../../../src/application/use-cases/use-case-support.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { SequentialEntropy } from '../../fixtures/emergency-012.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3654 (Feature 023, Bloque G, [GH:#141]): `GET /api/pets/{petId}/finder-contacts` y aviso in-app sobre la API real y SQLite. Sesion obligatoria (401), mascota no visible 404, visible sin ser titular 403
 * (`ERR-ACC-FORBIDDEN`), titular 200 con `no-store` y solo los campos firmados; el aviso `QR_CONTACT_LEFT` llega al centro de notificaciones del titular sin texto del lector.
 *
 * @implements REQ-QRC23-002, INV-023-005, SC-023-007
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z';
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
const leave = (token: string, body: unknown) => api.call('POST', `/api/emergency/${token}/finder-contact`, { cookie: null, csrf: false, body, ip: '203.0.113.9', ...NC });
const flush = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('GET /api/pets/{petId}/finder-contacts', () => {
  it('[REQ-QRC23-002][INV-023-005] el titular ve los contactos con no-store y solo los campos firmados; sin sesion 401; ajeno 404; miembro sin ser titular 403', async () => {
    const { token, andres, maria } = await setup();
    expect((await leave(token, { displayName: 'Marta', contact: '3001234567', note: 'En el parque' })).status).toBe(202);
    const res = await api.call('GET', `/api/pets/${PET}/finder-contacts`, { cookie: andres, ...NC });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.json).toEqual({ contacts: [{ id: expect.any(String), displayName: 'Marta', contact: '3001234567', note: 'En el parque', createdAt: NOW, readAt: null }] });
    expect((await api.call('GET', `/api/pets/${PET}/finder-contacts`, { cookie: null, ...NC })).status).toBe(401);
    const forbidden = await api.call('GET', `/api/pets/${PET}/finder-contacts`, { cookie: maria, ...NC });
    expect([forbidden.status, problemOf(forbidden).code]).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    const unknown = await api.call('GET', '/api/pets/00000000-0000-4000-8000-000000000000/finder-contacts', { cookie: andres, ...NC });
    expect([unknown.status, problemOf(unknown).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
  });

  it('[REQ-QRC23-002][SC-023-007] el aviso QR_CONTACT_LEFT llega al centro de notificaciones del titular sin ningun dato del lector', async () => {
    const { token, andres } = await setup();
    await leave(token, { displayName: 'Zoraida Unica', contact: 'zoraida.unica@example.com', note: 'nota-secreta-del-lector' });
    await flush();
    const rows = api.db.prepare("SELECT * FROM notifications WHERE type = 'QR_CONTACT_LEFT'").all() as Array<Record<string, string | null>>;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ category: 'HEALTH_QR', target_kind: 'PET_QR', target_ref: PET, pet_id: PET });
    expect(JSON.stringify(rows)).not.toMatch(/zoraida|nota-secreta/i);
    const inbox = await api.call('GET', '/api/notifications', { cookie: andres, ...NC });
    expect(inbox.status).toBe(200);
    expect(inbox.text).toContain('QR_CONTACT_LEFT');
    expect(inbox.text).not.toMatch(/zoraida|nota-secreta/i);
  });
});
