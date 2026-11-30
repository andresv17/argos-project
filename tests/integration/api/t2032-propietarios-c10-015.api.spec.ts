import { afterEach, describe, expect, it } from 'vitest';
import { createApi, type Api } from './api-harness.ts';
import { ARGOS_ID } from './api-fixtures.ts';
import { stateWith } from '../../fixtures/identity-engines.ts';
import { CARLOS } from '../../fixtures/co-ownership-012.ts';

/**
 * T2032 (17) (015, Bloque C, GH #88; C10 = A, D2 = A) prueba ROJA: `getPetOwnership` («listCoOwners») no entrega `username` ni `userId` de invitados pendientes (`INVITED`/`EXPIRED`) a NINGÚN titular,
 * ni al que invitó ni a los demás. Forma esperada = `OwnershipState` 0.2.0 de 012 (enmienda MINOR en DRAFT hasta la firma de Neo): `coOwners` solo `ACTIVE`/`PROMOTED` y `pendingInvitations` entero 0..2
 * idéntico para todo titular. Se verifica la FORMA descrita por el contrato; no se compila ni se consume el esquema DRAFT. Roja hoy: `coOwnerView` (co-ownership-use-cases.ts:168-179) entrega las filas `INVITED`.
 *
 * @implements REQ-INV15-002, INV-INV15-001, EDGE-015-056; SC-015-011
 */
let api: Api;
afterEach(async () => api?.close());

const NC = { contract: false } as const;
const DAY = 86_400_000;
const NOW0 = '2026-11-05T12:00:00.000Z';
const setNow = (iso: string): void => api.clock.setClock(iso.slice(0, 10), iso);
interface Ownership {
  readonly coOwners: ReadonlyArray<{ readonly username: string; readonly userId: string; readonly status: string }>;
  readonly pendingInvitations?: number;
}
const ownership = (cookie: string) => api.call('GET', `/api/pets/${ARGOS_ID}/ownership`, { cookie, ...NC });

async function setup() {
  api = await createApi(stateWith([]));
  setNow(NOW0);
  const andres = await api.login('andres');
  const lucia = await api.login('lucia.r');
  // Con un solo propietario invitar crea la fila; con dos, invitar pasa a solicitud de aprobación conjunta (012): ambas invitaciones se envían antes de que lucia acepte.
  expect((await api.call('POST', `/api/pets/${ARGOS_ID}/co-owners`, { cookie: andres, body: { username: 'carlos_88' }, ...NC })).status).toBe(202);
  expect((await api.call('POST', `/api/pets/${ARGOS_ID}/co-owners`, { cookie: andres, body: { username: 'lucia.r' }, ...NC })).status).toBe(202);
  const luciaRow = (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID))).find((row) => row.userId !== CARLOS)!;
  expect((await api.call('POST', `/api/co-owner-invitations/${luciaRow.id}/accept`, { cookie: lucia, ...NC })).status).toBe(200);
  return { andres, lucia };
}

describe('T2032 (17) getPetOwnership sin invitados pendientes (C10 = A)', () => {
  it('[REQ-INV15-002][C10] ningún titular (invitador ni otro) recibe username ni userId de la invitación INVITED; coOwners solo trae la fila ACTIVE y pendingInvitations vale 1', async () => {
    const { andres, lucia } = await setup();
    for (const cookie of [andres, lucia]) {
      const view = await ownership(cookie);
      const body = view.json as Ownership;
      expect(view.status).toBe(200);
      expect(body.coOwners.map((c) => [c.username, c.status])).toEqual([['lucia.r', 'ACTIVE']]); // control positivo: la fila ACTIVE sí se entrega
      expect(body.pendingInvitations).toBe(1);
      expect(view.text).not.toMatch(/carlos_88/);
      expect(view.text).not.toContain(CARLOS);
    }
  });

  it('[REQ-INV15-002][C10] la invitación vencida (EXPIRED derivado) tampoco viaja: coOwners sin ella y pendingInvitations vuelve a 0', async () => {
    const { andres } = await setup();
    expect(((await ownership(andres)).json as Ownership).pendingInvitations).toBe(1); // control: antes de vencer cuenta 1
    setNow(new Date(Date.parse(NOW0) + 8 * DAY).toISOString());
    for (const cookie of [await api.login('andres'), await api.login('lucia.r')]) { // las sesiones de antes caducan con el salto de reloj
      const view = await ownership(cookie);
      const body = view.json as Ownership;
      expect(body.coOwners.map((c) => c.status)).toEqual(['ACTIVE']);
      expect(body.pendingInvitations).toBe(0);
      expect(view.text).not.toMatch(/carlos_88|EXPIRED|INVITED/);
      expect(view.text).not.toContain(CARLOS);
    }
  });

  it('[REQ-INV15-002][C10] pendingInvitations es un entero 0..2 y no depende de quién invitó: es el mismo valor para el principal y para el co-propietario ACTIVE', async () => {
    const { andres, lucia } = await setup();
    const [a, l] = [(await ownership(andres)).json as Ownership, (await ownership(lucia)).json as Ownership];
    expect([Number.isInteger(a.pendingInvitations), a.pendingInvitations, l.pendingInvitations]).toEqual([true, 1, 1]);
    expect(a.coOwners.every((c) => c.status === 'ACTIVE' || c.status === 'PROMOTED')).toBe(true);
    expect(JSON.stringify(a.coOwners)).not.toContain(CARLOS);
  });
});

describe('T2032 (6) D4 = A: invitar a quien ya es propietario responde 409 ERR-OWN12-ALREADY-OWNER y no crea fila', () => {
  it('[EDGE-012-001][EDGE-012-042] [EDGE-015-056][D4] invitar al propietario principal o a un co-propietario ACTIVE da 409 y no deja fila (ni real ni no resuelta); un destino inexistente sigue en 202', async () => {
    const { andres } = await setup();
    const invite = (username: string) => api.call('POST', `/api/pets/${ARGOS_ID}/co-owners`, { cookie: andres, body: { username }, ...NC });
    const before = [(await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID))).length, (await api.deps.uow.runInTransaction((r) => r.coOwnerUnresolved.listAll())).length];
    const [self, active] = [await invite('andres'), await invite('lucia.r')];
    expect([self.status, (self.json as { code?: string }).code, active.status, (active.json as { code?: string }).code]).toEqual([409, 'ERR-OWN12-ALREADY-OWNER', 409, 'ERR-OWN12-ALREADY-OWNER']);
    const after = [(await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID))).length, (await api.deps.uow.runInTransaction((r) => r.coOwnerUnresolved.listAll())).length];
    expect(after).toEqual(before);
  });
});
