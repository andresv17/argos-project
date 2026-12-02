/**
 * T1944 (014, Bloque D, `[GH:#94]`; `/seraph`): la vista de consulta de la ficha del Tipi NO amplía permisos. API real (Fastify `inject` sobre SQLite en memoria) + política y bloque de alergias (`renderToStaticMarkup`).
 * (1) `dashboard.permissions` por rol (READER todo falso, CAREGIVER solo clínico/peso, ADMIN sin transferir/eliminar) y `consultPolicy` nunca los amplía.
 * (2) Escrituras forzadas fuera del rol: 403 `ERR-ACC-FORBIDDEN` sin rastro (registros, PATCH, DELETE de mascota).
 * (3) ADMIN no activa ni regenera el QR (404 uniforme, REQ-QR12-002) y no cambia el estado de la ficha.
 * (4) Alergias críticas: el servidor las entrega a todo lector de la ficha (H-D4); PUT solo OWNER/ADMIN; READER/CAREGIVER 403 sin cambio ni auditoría.
 * (5) Mascota no visible: 404 uniforme idéntico al de una mascota inexistente, sin datos del hogar.
 *
 * @implements REQ-CON14-003, INV-CON14-001, REQ-QR12-002
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ANDRES, ARGOS, CARLOS, LUCIA, MARIA, canonicalState } from '../../fixtures/application-harness.ts';
import { SequentialEntropy } from '../../fixtures/emergency-012.ts';
import { consultPolicy } from '../../../src/presentation/web/consult-policy.ts';
import { CriticalAllergiesBlock } from '../../../src/presentation/web/components/CriticalAllergiesBlock.tsx';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';
import { ARGOS_ID, H1, RECORD_INPUTS } from './api-fixtures.ts';

let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOTICE = '0.1.0';
const ON = { consentAccepted: true, noticeVersion: NOTICE };
const PET = ARGOS.id;
const ALLERGY = 'Penicilina';
type Role = 'ADMIN' | 'CAREGIVER' | 'READER';

async function setup(role: Role): Promise<{ andres: string; maria: string }> {
  const state = canonicalState();
  state.memberships = state.memberships.map((m) => (m.userId === MARIA ? { ...m, role, status: 'ACTIVE' as const } : m));
  api = await createApi(state, { emergency: { phoneHmacKey: 'phone-hmac-key-A-0123456789abcdef0123456789', publicBaseUrl: 'https://argos.example', noticeVersion: NOTICE, noticeEffectiveAt: '2026-11-01T00:00:00.000Z', entropy: new SequentialEntropy() } });
  api.clock.setClock('2026-11-26', '2026-11-26T15:00:00.000Z');
  return { andres: await api.login('andres'), maria: await api.login('maria.v') };
}
const call = (method: string, url: string, cookie: string | null, body?: unknown): Promise<ApiResponse> => api.call(method, url, { cookie, ...(body === undefined ? {} : { body }), ...NC });
const oracle = (r: ApiResponse): [number, string] => [r.status, problemOf(r).code ?? ''];
const count = (sql: string): number => (api.db.prepare(sql).get() as { n: number }).n;
const stable = (r: ApiResponse): unknown => {
  const { instance: _i, traceId: _t, requestId: _r, ...rest } = r.json as Record<string, unknown>;
  return rest;
};
interface Dash { myRole: string; permissions: Record<string, boolean>; profile: { criticalAllergies?: string[] } }

describe('T1944 (1) permisos del servidor por rol y la política de consulta no los amplía (REQ-CON14-003)', () => {
  const EXPECTED: Record<Role, Record<string, boolean>> = {
    READER: { editPetBasics: false, deletePet: false, writeHealthEvents: false, deleteHealthEvents: false, writeWeightsAndMeasurements: false, writeAppointmentsAndParameters: false, deleteOtherRecords: false, transferPetOwnership: false, assignPetToHouseholds: false },
    CAREGIVER: { editPetBasics: false, deletePet: false, writeHealthEvents: true, deleteHealthEvents: false, writeWeightsAndMeasurements: true, writeAppointmentsAndParameters: false, deleteOtherRecords: false, transferPetOwnership: false, assignPetToHouseholds: false },
    ADMIN: { editPetBasics: true, deletePet: false, writeHealthEvents: true, deleteHealthEvents: true, writeWeightsAndMeasurements: true, writeAppointmentsAndParameters: true, deleteOtherRecords: true, transferPetOwnership: false, assignPetToHouseholds: false },
  };
  it.each(['READER', 'CAREGIVER', 'ADMIN'] as const)('%s: dashboard.permissions es exactamente la matriz del rol y consultPolicy en el Tipi nunca muestra acciones de perfil', async (role) => {
    const { maria } = await setup(role);
    const r = await call('GET', `/api/pets/${PET}/dashboard`, maria);
    expect(r.status).toBe(200);
    const d = r.json as Dash;
    expect([d.myRole, d.permissions]).toEqual([role, EXPECTED[role]]);
    const policy = consultPolicy({ myRole: d.myRole as never }, { context: 'HOUSEHOLD', viewerUserId: MARIA });
    expect(policy).toEqual({ showProfileActions: false, readOnlyRegistro: false, manageLink: false });
  });
  it('el titular (OWNER) en el Tipi pasa a lectura con enlace; en «Mis mascotas» conserva todo (la política solo quita, nunca añade)', () => {
    expect(consultPolicy({ myRole: 'OWNER' }, { context: 'HOUSEHOLD', viewerUserId: ANDRES })).toEqual({ showProfileActions: false, readOnlyRegistro: true, manageLink: true });
    expect(consultPolicy({ myRole: 'OWNER' }, { context: 'MINE', viewerUserId: ANDRES })).toEqual({ showProfileActions: true, readOnlyRegistro: false, manageLink: false });
  });
});

describe('T1944 (2) escrituras forzadas fuera del rol: 403 sin rastro (el servidor es la autoridad)', () => {
  it('READER: ningún registro, PATCH ni DELETE; las colecciones y la mascota no cambian', async () => {
    const { maria } = await setup('READER');
    const before = { weights: count('SELECT COUNT(*) AS n FROM weights'), visits: count('SELECT COUNT(*) AS n FROM medical_visits'), audits: count('SELECT COUNT(*) AS n FROM audit_log') };
    for (const path of ['weights', 'measurements', 'vaccinations', 'dewormings', 'visits', 'custom-parameters'] as const) {
      const r = await call('POST', `/api/pets/${PET}/records/${path}`, maria, RECORD_INPUTS[path]);
      expect(oracle(r), `READER ${path}`).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    }
    expect(oracle(await call('PATCH', `/api/pets/${PET}`, maria, { name: 'Hackeado' }))).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    expect(oracle(await call('DELETE', `/api/pets/${PET}`, maria))).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    expect({ weights: count('SELECT COUNT(*) AS n FROM weights'), visits: count('SELECT COUNT(*) AS n FROM medical_visits'), audits: count('SELECT COUNT(*) AS n FROM audit_log') }).toEqual(before);
    expect(count(`SELECT COUNT(*) AS n FROM pets WHERE id = '${PET}' AND data NOT LIKE '%Hackeado%'`)).toBe(1);
  });
  it('CAREGIVER: puede peso y visitas (su matriz) pero 403 en citas/parámetros, PATCH y DELETE de mascota', async () => {
    const { maria } = await setup('CAREGIVER');
    expect((await call('POST', `/api/pets/${PET}/records/weights`, maria, RECORD_INPUTS.weights)).status).toBe(201);
    expect(oracle(await call('POST', `/api/pets/${PET}/records/custom-parameters`, maria, RECORD_INPUTS['custom-parameters']))).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    expect(oracle(await call('PATCH', `/api/pets/${PET}`, maria, { name: 'Hackeado' }))).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    expect(oracle(await call('DELETE', `/api/pets/${PET}`, maria))).toEqual([403, 'ERR-ACC-FORBIDDEN']);
  });
  it('ADMIN: no elimina la mascota ni transfiere su propiedad (403) aunque fuerce la llamada', async () => {
    const { maria } = await setup('ADMIN');
    expect(oracle(await call('DELETE', `/api/pets/${PET}`, maria))).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    const transfer = await call('POST', `/api/pets/${PET}/ownership-transfer`, maria, { targetUserId: CARLOS });
    expect(transfer.status).toBe(403);
    expect(count(`SELECT COUNT(*) AS n FROM pets WHERE id = '${PET}'`)).toBe(1);
  });
});

describe('T1944 (3) el ADMIN no activa ni regenera el QR (REQ-QR12-002)', () => {
  it('ADMIN: activar, regenerar, desactivar y consentimiento dan 404 uniforme; la ficha del titular no cambia; sin tokens nuevos', async () => {
    const { andres, maria } = await setup('ADMIN');
    expect((await call('PUT', `/api/pets/${PET}/critical-allergies`, andres, { criticalAllergies: [ALLERGY] })).status).toBe(200);
    const issued = await call('POST', `/api/pets/${PET}/emergency-card/activate`, andres, ON);
    expect(issued.status).toBe(201);
    const cards = () => JSON.stringify(api.db.prepare('SELECT * FROM pet_emergency_cards').all());
    const before = cards();
    for (const [method, tail, body] of [['POST', 'activate', ON], ['POST', 'regenerate', ON], ['POST', 'deactivate', undefined], ['PUT', 'phone-consent', { visible: true, noticeVersion: NOTICE }]] as const) {
      const r = await call(method, `/api/pets/${PET}/emergency-card/${tail}`, maria, body);
      expect(oracle(r), tail).toEqual([404, 'ERR-PET-NOT-FOUND']);
    }
    expect(cards()).toBe(before);
    const token = (issued.json as { token: string }).token;
    expect((await call('GET', `/api/emergency/${token}`, null)).status).toBe(200); // el token del titular sigue vigente: el ADMIN no lo regeneró
  });
});

describe('T1944 (4) alergias críticas: el servidor decide quién lee y quién escribe (H-D4)', () => {
  it.each(['CAREGIVER', 'ADMIN'] as const)('%s: el dashboard entrega criticalAllergies a quien lee la ficha', async (role) => {
    const { andres, maria } = await setup(role);
    expect((await call('PUT', `/api/pets/${PET}/critical-allergies`, andres, { criticalAllergies: [ALLERGY] })).status).toBe(200);
    const d = (await call('GET', `/api/pets/${PET}/dashboard`, maria)).json as Dash;
    expect(d.profile.criticalAllergies).toEqual([ALLERGY]);
  });
  it('READER: el dashboard NO entrega criticalAllergies (lista vacía) porque el rbac no le concede READ_ALERTS', async () => {
    const { andres, maria } = await setup('READER');
    expect((await call('PUT', `/api/pets/${PET}/critical-allergies`, andres, { criticalAllergies: [ALLERGY] })).status).toBe(200);
    const d = (await call('GET', `/api/pets/${PET}/dashboard`, maria)).json as Dash;
    expect(d.profile.criticalAllergies).toEqual([]);
  });
  it.each(['READER', 'CAREGIVER'] as const)('%s fuerza el PUT: 403 ERR-ACC-FORBIDDEN, la lista y la auditoría no cambian', async (role) => {
    const { andres, maria } = await setup(role);
    await call('PUT', `/api/pets/${PET}/critical-allergies`, andres, { criticalAllergies: [ALLERGY] });
    const audits = count("SELECT COUNT(*) AS n FROM audit_log WHERE mutation_type = 'PET_CRITICAL_ALLERGIES_UPDATED'");
    const r = await call('PUT', `/api/pets/${PET}/critical-allergies`, maria, { criticalAllergies: ['Hackeado'] });
    expect(oracle(r)).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    const clear = await call('PUT', `/api/pets/${PET}/critical-allergies`, maria, { criticalAllergies: [] });
    expect(oracle(clear)).toEqual([403, 'ERR-ACC-FORBIDDEN']);
    expect(count("SELECT COUNT(*) AS n FROM audit_log WHERE mutation_type = 'PET_CRITICAL_ALLERGIES_UPDATED'")).toBe(audits);
    expect(((await call('GET', `/api/pets/${PET}/dashboard`, andres)).json as Dash).profile.criticalAllergies).toEqual([ALLERGY]);
  });
  it('ADMIN con la mascota en su hogar activo edita (200); tras ser retirada del hogar el mismo PUT es 404 y no escribe', async () => {
    const { andres, maria } = await setup('ADMIN');
    expect((await call('PUT', `/api/pets/${PET}/critical-allergies`, maria, { criticalAllergies: ['Polen'] })).status).toBe(200);
    expect((await call('DELETE', `/api/households/${H1}/members/${MARIA}`, andres)).status).toBe(204);
    const r = await call('PUT', `/api/pets/${PET}/critical-allergies`, maria, { criticalAllergies: ['Hackeado'] });
    expect(r.status).toBe(404);
    expect(((await call('GET', `/api/pets/${PET}/dashboard`, andres)).json as Dash).profile.criticalAllergies).toEqual(['Polen']);
  });
  it('sin sesión 401 y sin X-Argos-Request 403: nada se escribe', async () => {
    const { maria } = await setup('ADMIN');
    expect((await call('PUT', `/api/pets/${PET}/critical-allergies`, null, { criticalAllergies: ['x'] })).status).toBe(401);
    const noCsrf = await api.call('PUT', `/api/pets/${PET}/critical-allergies`, { cookie: maria, csrf: false, body: { criticalAllergies: ['x'] }, ...NC });
    expect(noCsrf.status).toBe(403);
    expect(count("SELECT COUNT(*) AS n FROM audit_log WHERE mutation_type = 'PET_CRITICAL_ALLERGIES_UPDATED'")).toBe(0);
  });
  it('el bloque nunca ofrece edición ni QR a READER/CAREGIVER (canEdit solo OWNER/ADMIN en PetsPage) y no ofrece QR a nadie', () => {
    const src = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    expect(src).toMatch(/canEdit=\{dashboard\.myRole === 'OWNER' \|\| dashboard\.myRole === 'ADMIN'\}/);
    const render = (canEdit: boolean) => renderToStaticMarkup(h(CriticalAllergiesBlock, { petId: PET, allergies: [ALLERGY, '<img src=x onerror=alert(1)>'], canEdit }));
    const reader = render(false);
    expect(reader).not.toContain('Editar alergias críticas');
    expect(reader).not.toContain('<img');
    expect(reader).toContain(ALLERGY);
    for (const html of [reader, render(true)]) expect(html).not.toMatch(/activar|regenerar|c[oó]digo QR|desactivar/i);
    expect(render(true)).toContain('Editar alergias críticas');
  });
});

describe('T1944 (5) mascota no visible para el viewer: 404 uniforme y sin fuga del hogar', () => {
  it('un ajeno al hogar recibe el mismo 404 que ante una mascota inexistente, en lectura y en todas las escrituras', async () => {
    await setup('READER');
    const lucia = await api.login('lucia.r'); // Lucía no es miembro de ningún hogar con Argos: no lo ve
    const ghost = '99999999-9999-4999-8999-999999999999';
    const probes: Array<[string, (id: string) => string, unknown]> = [
      ['GET', (id) => `/api/pets/${id}/dashboard`, undefined],
      ['PUT', (id) => `/api/pets/${id}/critical-allergies`, { criticalAllergies: ['x'] }],
      ['POST', (id) => `/api/pets/${id}/records/weights`, RECORD_INPUTS.weights],
      ['PATCH', (id) => `/api/pets/${id}`, { name: 'x' }],
      ['POST', (id) => `/api/pets/${id}/emergency-card/activate`, ON],
    ];
    for (const [method, url, body] of probes) {
      const real = await call(method, url(PET), lucia, body);
      const none = await call(method, url(ghost), lucia, body);
      expect(real.status, `${method} ${url(PET)}`).toBe(404);
      expect(stable(real), `${method} uniforme`).toEqual(stable(none));
      const text = JSON.stringify(real.json);
      for (const leaked of [ANDRES, MARIA, CARLOS, 'andres', 'maria.v', ARGOS.name, 'Penicilina']) expect(text, `${method} filtra ${leaked}`).not.toContain(leaked);
    }
    expect(ARGOS_ID).toBe(PET);
    void LUCIA;
  });
});
