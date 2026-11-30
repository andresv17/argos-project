import { afterEach, describe, expect, it } from 'vitest';
import { createApi, type Api } from './api-harness.ts';
import { ARGOS_ID } from './api-fixtures.ts';
import { stateWith } from '../../fixtures/identity-engines.ts';

/**
 * T2102 (015, remediación ALTA-4 del cierre `/oracle`; Logos `SOLCONJA` = A, 2026-11-29): prueba REAL sobre la API (Fastify `inject`, repositorios en memoria) de `EDGE-015-060`.
 * Con dos o más titulares `ACTIVE`, invitar a un co-propietario es una acción crítica de 012: queda como `owner_request` `INVITE_CO_OWNER` `PENDING` (aprobación conjunta) y NO crea fila en
 * `co_owners` ni en `co_owner_invitation_unresolved`, por lo que «Invitaciones enviadas» no la lista. Con un único titular `ACTIVE` la invitación sigue el camino directo (202 y fila).
 *
 * @implements EDGE-015-060, REQ-INV15-002, INV-INV15-001
 */
let api: Api;
afterEach(async () => api?.close());

const NC = { contract: false } as const;
const NOW0 = '2026-11-05T12:00:00.000Z';
const setNow = (iso: string): void => api.clock.setClock(iso.slice(0, 10), iso);
const invite = (cookie: string, username: string) => api.call('POST', `/api/pets/${ARGOS_ID}/co-owners`, { cookie, body: { username }, ...NC });
const sentList = (cookie: string) => api.call('GET', `/api/pets/${ARGOS_ID}/co-owner-invitations/sent`, { cookie, ...NC });
const counts = async () => ({
  rows: (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID))).length,
  unresolved: (await api.deps.uow.runInTransaction((r) => r.coOwnerUnresolved.listAll())).length,
  pendingInviteRequests: (await api.deps.uow.runInTransaction((r) => r.ownerRequests.listByPet(ARGOS_ID))).filter((q) => q.status === 'PENDING' && q.action === 'INVITE_CO_OWNER').length,
});

describe('T2102 invitación conjunta con dos o más titulares ACTIVE (EDGE-015-060)', () => {
  it('[EDGE-015-060] con >= 2 titulares ACTIVE la invitación pasa a aprobación conjunta de 012 (solicitud PENDING) y no crea fila ni aparece en «Invitaciones enviadas»', async () => {
    api = await createApi(stateWith([]));
    setNow(NOW0);
    const andres = await api.login('andres');
    const lucia = await api.login('lucia.r');
    // Un solo titular: camino directo (202 y fila); lucia acepta y pasa a ser la segunda titular ACTIVE.
    expect((await invite(andres, 'lucia.r')).status).toBe(202);
    const luciaRow = (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID))).find((row) => row.status === 'INVITED')!;
    expect((await api.call('POST', `/api/co-owner-invitations/${luciaRow.id}/accept`, { cookie: lucia, ...NC })).status).toBe(200);

    const before = await counts();
    const sentBefore = (await sentList(andres)).json as ReadonlyArray<{ readonly status: string }>;
    expect(before.pendingInviteRequests).toBe(0);

    // Ahora hay dos titulares ACTIVE (andres y lucia): invitar a un destino nuevo es una acción crítica.
    const joint = await invite(andres, 'nadie.x');
    expect(joint.status).toBe(202);

    const after = await counts();
    expect(after.pendingInviteRequests).toBe(1);
    expect(after.rows).toBe(before.rows);
    expect(after.unresolved).toBe(before.unresolved);
    const sentAfter = (await sentList(andres)).json as ReadonlyArray<{ readonly status: string }>;
    expect(sentAfter).toHaveLength(sentBefore.length);
    expect(JSON.stringify(sentAfter)).not.toContain('nadie.x');
  });

  it('[EDGE-015-060] con un único titular ACTIVE la invitación sigue el camino directo: 202, una fila y ninguna solicitud de aprobación conjunta', async () => {
    api = await createApi(stateWith([]));
    setNow(NOW0);
    const andres = await api.login('andres');
    const before = await counts();
    expect((await invite(andres, 'carlos_88')).status).toBe(202);
    const after = await counts();
    expect(after.rows).toBe(before.rows + 1);
    expect(after.pendingInviteRequests).toBe(0);
    expect(((await sentList(andres)).json as ReadonlyArray<unknown>).length).toBe(1);
  });
});
