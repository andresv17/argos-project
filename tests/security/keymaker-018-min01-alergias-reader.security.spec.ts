/**
 * Keymaker 018 MIN-01 / H-INV-01 (/rama, ALTA): `GET /api/pets/:petId/dashboard` no entrega `profile.criticalAllergies` a quien no tiene `READ_ALERTS`
 * (solo `READER`): recibe `[]`. OWNER, ADMIN y CAREGIVER siguen recibiendo la lista. El resto de la forma de respuesta no cambia.
 *
 * @implements REQ-SEC18-002, REQ-RBAC-001
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ARGOS, MARIA, canonicalState } from '../fixtures/application-harness.ts';
import { SequentialEntropy } from '../fixtures/emergency-012.ts';
import { createApi, type Api } from '../integration/api/api-harness.ts';

let api: Api;
afterEach(async () => api.close());
const NC = { contract: false } as const;
const PET = ARGOS.id;
const ALLERGIES = ['Penicilina', 'Pollo'];

async function setup(role: 'ADMIN' | 'CAREGIVER' | 'READER'): Promise<{ andres: string; maria: string }> {
  const state = canonicalState();
  state.memberships = state.memberships.map((m) => (m.userId === MARIA ? { ...m, role, status: 'ACTIVE' as const } : m));
  api = await createApi(state, { emergency: { phoneHmacKey: 'phone-hmac-key-A-0123456789abcdef0123456789', publicBaseUrl: 'https://argos.example', noticeVersion: '0.1.0', noticeEffectiveAt: '2026-11-01T00:00:00.000Z', entropy: new SequentialEntropy() } });
  api.clock.setClock('2026-11-26', '2026-11-26T15:00:00.000Z');
  const andres = await api.login('andres');
  const put = await api.call('PUT', `/api/pets/${PET}/critical-allergies`, { cookie: andres, body: { criticalAllergies: ALLERGIES }, ...NC });
  expect(put.status).toBe(200);
  return { andres, maria: await api.login('maria.v') };
}
const dashboard = async (cookie: string) => {
  const res = await api.call('GET', `/api/pets/${PET}/dashboard`, { cookie, ...NC });
  expect(res.status).toBe(200);
  return res.json as { myRole: string; profile: { criticalAllergies: unknown; name: string }; permissions: unknown };
};

describe('MIN-01 alergias críticas solo con READ_ALERTS [H-INV-01]', () => {
  it('READER recibe criticalAllergies []  y el texto de las alergias no aparece en toda la respuesta', async () => {
    const { maria } = await setup('READER');
    const res = await api.call('GET', `/api/pets/${PET}/dashboard`, { cookie: maria, ...NC });
    const body = res.json as { myRole: string; profile: { criticalAllergies: unknown; name: string } };
    expect(body.myRole).toBe('READER');
    expect(body.profile.criticalAllergies).toEqual([]);
    expect(body.profile.name).toBe(ARGOS.name);
    expect(res.text).not.toContain('Penicilina');
    expect(res.text).not.toContain('Pollo');
  });

  it.each(['ADMIN', 'CAREGIVER'] as const)('%s conserva la lista de alergias', async (role) => {
    const { maria } = await setup(role);
    const view = await dashboard(maria);
    expect(view.myRole).toBe(role);
    expect(view.profile.criticalAllergies).toEqual(ALLERGIES);
  });

  it('OWNER conserva la lista de alergias', async () => {
    const { andres } = await setup('READER');
    const view = await dashboard(andres);
    expect(view.myRole).toBe('OWNER');
    expect(view.profile.criticalAllergies).toEqual(ALLERGIES);
  });
});
