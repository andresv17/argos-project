/**
 * T2900 (Feature 020, cierre): cobertura de ramas de la logica nueva de 020 en los casos de uso
 * (invitacion por correo T2821, vista de solicitudes y lista de enviadas con marca de correo).
 * Cada prueba afirma un valor concreto observable; romper la rama la hace fallar.
 * @implements REQ-CLI20-004, INV-020-005
 */
import { describe, expect, it } from 'vitest';
import { AcceptCoOwnerInvitationUseCase, GetPetOwnershipUseCase, InviteCoOwnerUseCase } from '../../src/application/use-cases/co-ownership-use-cases.ts';
import { ListSentCoOwnerInvitationsUseCase } from '../../src/application/use-cases/invitations-sent-use-cases.ts';
import { ApproveOwnerRequestUseCase, ListMyOwnerRequestsUseCase } from '../../src/application/use-cases/owner-request-use-cases.ts';
import { AddDewormingUseCase, UpdateRecordUseCase } from '../../src/application/use-cases/record-use-cases.ts';
import { ANDRES, ARGOS, CARLOS, LUCIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { codeOf, createEngines } from '../fixtures/record-engines.ts';

const SECRET = 'lucia.secreta@correo.test';
const LABEL = /^por correo [0-9a-f]{8}$/;
const T0 = '2026-01-01T00:00:00.000Z';

function state() {
  const s = canonicalState();
  s.users = s.users.map((u) => (u.id === LUCIA ? { ...u, email: SECRET, emailVerifiedAt: T0 } : u));
  return s;
}
const activeCarlos = { id: 'co-t2900', petId: ARGOS.id, userId: CARLOS, userPseudonym: null, status: 'ACTIVE', invitedByUserId: null, invitedAt: T0, expiresAt: T0, joinedAt: T0, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1 } as never;

describe('T2900 cobertura 020: invitacion por correo con 2 propietarios', () => {
  it('[REQ-CLI20-004] [t2900-cobertura-020] aprobar la solicitud por correo crea la fila INVITED con la etiqueta (no el username) y la lista de enviadas la muestra', async () => {
    const h = createHarness(state());
    await h.uow.runInTransaction(async (r) => { await r.coOwners.insert(activeCarlos); });
    await new InviteCoOwnerUseCase(h.deps).execute(ANDRES, ARGOS.id, { email: SECRET });
    const [req] = await new ListMyOwnerRequestsUseCase(h.deps).execute(ANDRES);
    await new ApproveOwnerRequestUseCase(h.deps).execute(CARLOS, req!.id);
    const rows = await h.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS.id));
    const invited = rows.find((x) => x.status === 'INVITED');
    expect(invited?.userId).toBe(LUCIA);
    expect(invited?.userPseudonym).toMatch(LABEL);
    const sent = await new ListSentCoOwnerInvitationsUseCase(h.deps).execute(ANDRES, ARGOS.id);
    expect(sent.find((s) => s.status === 'INVITED')?.username).toMatch(LABEL);
  });

  it('[REQ-CLI20-004] [t2900-cobertura-020] invitacion por username (sin correo) no sella marca: la fila aprobada queda con userPseudonym null', async () => {
    const h = createHarness(state());
    await h.uow.runInTransaction(async (r) => { await r.coOwners.insert(activeCarlos); });
    const lucia = canonicalState().users.find((u) => u.id === LUCIA)!;
    await new InviteCoOwnerUseCase(h.deps).execute(ANDRES, ARGOS.id, { username: lucia.username });
    const [req] = await new ListMyOwnerRequestsUseCase(h.deps).execute(ANDRES);
    await new ApproveOwnerRequestUseCase(h.deps).execute(CARLOS, req!.id);
    const rows = await h.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS.id));
    expect(rows.find((x) => x.status === 'INVITED')?.userPseudonym).toBeNull();
  });
});

describe('T2900 cobertura 020: vista de solicitudes con referencias huerfanas', () => {
  it('[REQ-CLI20-004] [t2900-cobertura-020] sin mascota, solicitante ni cuenta destino la vista degrada a null y conserva el sello del destino', async () => {
    const h = createHarness(state());
    await h.uow.runInTransaction(async (r) => { await r.coOwners.insert(activeCarlos); });
    const lucia = canonicalState().users.find((u) => u.id === LUCIA)!;
    await new InviteCoOwnerUseCase(h.deps).execute(ANDRES, ARGOS.id, { username: lucia.username });
    const viewWith = async (patch: Record<string, unknown>) => {
    const deps = {
      ...h.deps,
      uow: {
        ...h.deps.uow,
        runInTransaction: (work: (r: never) => Promise<unknown>) =>
          h.deps.uow.runInTransaction((r) =>
            work({
              ...r,
              pets: { ...r.pets, findById: async () => null, findOwnership: r.pets.findOwnership.bind(r.pets) },
              users: { ...r.users, listByIds: async () => [] },
              ownerRequests: { ...r.ownerRequests, listByPets: async (ids: string[]) => (await r.ownerRequests.listByPets(ids)).map((q) => ({ ...q, ...patch, targetUsernameSealed: 'sello-huerfano' })) },
            } as never) as never),
      },
    } as typeof h.deps;
    return (await new ListMyOwnerRequestsUseCase(deps).execute(CARLOS))[0];
    };
    const view = await viewWith({});
    const noRequester = await viewWith({ requesterUserId: null });
    expect(noRequester?.requesterUsername).toBeNull();
    expect(view?.petName).toBeNull();
    expect(view?.requesterUsername).toBeNull(); // el solicitante existe pero su cuenta ya no se resuelve
    expect(view?.targetUsername).toBe('sello-huerfano');
  });
});

describe('T2900 cobertura 020: ventana de invitaciones enviadas', () => {
  const NOW = '2026-11-26T10:00:00.000Z';
  const mk = (id: string, userId: string, over: Record<string, unknown>) => ({ id, petId: ARGOS.id, userId, userPseudonym: null, status: 'INVITED', invitedByUserId: ANDRES, invitedAt: '2026-11-01T10:00:00.000Z', expiresAt: '2026-12-26T10:00:00.000Z', joinedAt: null, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1, ...over }) as never;
  it('[REQ-CLI20-004] [t2900-cobertura-020] una fila DECLINED sin leftAt usa expiresAt como clave de ventana: dentro entra, fuera se descarta', async () => {
    const h = createHarness(state());
    (h.deps.clock as { nowIsoTimestamp: () => string }).nowIsoTimestamp = () => NOW;
    await h.uow.runInTransaction(async (r) => {
      await r.coOwners.insert(mk('d0000000-0000-4000-8000-000000000001', CARLOS, { status: 'DECLINED', expiresAt: '2026-11-20T10:00:00.000Z' }));
      await r.coOwners.insert(mk('d0000000-0000-4000-8000-000000000002', LUCIA, { status: 'DECLINED', expiresAt: '2025-01-01T10:00:00.000Z' }));
      await r.coOwners.insert(mk('d0000000-0000-4000-8000-000000000003', '99999999-9999-4999-8999-999999999999', { status: 'INVITED', expiresAt: '2026-11-10T10:00:00.000Z' }));
    });
    const sent = await new ListSentCoOwnerInvitationsUseCase(h.deps).execute(ANDRES, ARGOS.id);
    expect(sent.map((s) => s.id).sort()).toEqual(['d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000003']);
    expect(sent.find((s) => s.id.endsWith('1'))).toMatchObject({ status: 'DECLINED', canCancel: false });
    expect(sent.find((s) => s.id.endsWith('3'))).toMatchObject({ status: 'EXPIRED', canCancel: false });
  });
});

describe('T2900 cobertura 020: edicion de registros y errores de edicion', () => {
  it('[REQ-CLI20-001] [t2900-cobertura-020] editar un registro inexistente da ERR-PET-NOT-FOUND y con If-Match distinto ERR-REC-CONFLICT sin tocar el registro', async () => {
    const [engine] = await createEngines(null);
    try {
      const { deps } = engine!;
      const add = await new AddDewormingUseCase(deps).execute(ANDRES, ARGOS.id, { productBrand: 'Drontal', dewormingType: 'INTERNAL', appliedAt: '2026-01-10', nextSuggestedDoseAt: '2026-02-10' });
      const update = new UpdateRecordUseCase(deps);
      expect(await codeOf(update.execute(ANDRES, ARGOS.id, 'dewormings', '00000000-0000-4000-8000-00000000dead', { collection: 'dewormings', notes: 'x' }, 0))).toBe('ERR-PET-NOT-FOUND');
      await expect(update.execute(ANDRES, ARGOS.id, 'dewormings', add.record.id, { collection: 'dewormings', notes: 'x' }, 99)).rejects.toMatchObject({ code: 'ERR-REC-CONFLICT' });
    } finally {
      engine!.close();
    }
  });
});

describe('T2900 cobertura 020: elegibilidad por correo y vencimiento', () => {
  it('[INV-020-005] [t2900-cobertura-020] invitar por correo a quien ya es co-propietario ACTIVE responde igual (RECEIVED) pero la solicitud queda sin destino', async () => {
    const s = state();
    s.users = s.users.map((u) => (u.id === CARLOS ? { ...u, email: 'carlos@correo.test', emailVerifiedAt: T0 } : u));
    const h = createHarness(s);
    await h.uow.runInTransaction(async (r) => { await r.coOwners.insert(activeCarlos); });
    const out = await new InviteCoOwnerUseCase(h.deps).execute(ANDRES, ARGOS.id, { email: 'carlos@correo.test' });
    expect(out).toEqual({ status: 'RECEIVED' });
    const [req] = await new ListMyOwnerRequestsUseCase(h.deps).execute(ANDRES);
    expect(req?.targetUsername).toMatch(LABEL);
    const reqRow = await h.uow.runInTransaction((r) => r.ownerRequests.listByPets([ARGOS.id]));
    expect(reqRow[0]?.targetUserId).toBeNull();
  });

  it('[REQ-CLI20-004] [t2900-cobertura-020] aceptar una invitacion vencida da 404 uniforme y no activa la fila', async () => {
    const h = createHarness(state());
    await h.uow.runInTransaction(async (r) => {
      await r.coOwners.insert({ id: 'co-vencida', petId: ARGOS.id, userId: LUCIA, userPseudonym: null, status: 'INVITED', invitedByUserId: ANDRES, invitedAt: '2020-01-01T00:00:00.000Z', expiresAt: '2020-02-01T00:00:00.000Z', joinedAt: null, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1 } as never);
    });
    await expect(new AcceptCoOwnerInvitationUseCase(h.deps).execute(LUCIA, 'co-vencida')).rejects.toMatchObject({ code: 'ERR-PET-NOT-FOUND' });
    const row = await h.uow.runInTransaction((r) => r.coOwners.findById('co-vencida'));
    expect(row?.status).not.toBe('ACTIVE');
  });
});

describe('T2900 cobertura 020: vista de titulares y invitacion previa', () => {
  const row = (id: string, userId: string | null, over: Record<string, unknown>) => ({ id, petId: ARGOS.id, userId, userPseudonym: null, status: 'ACTIVE', invitedByUserId: null, invitedAt: T0, expiresAt: '2099-01-01T00:00:00.000Z', joinedAt: T0, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1, ...over }) as never;
  it('[REQ-OWN12-002] [t2900-cobertura-020] un titular ACTIVE sin cuenta ni invitador resuelve username vacio e invitedByUsername null; con invitador desconocido tambien null', async () => {
    const h = createHarness(state());
    await h.uow.runInTransaction(async (r) => { await r.coOwners.insert(row('co-huerfano', null, {})); });
    const own = await new GetPetOwnershipUseCase(h.deps).execute(ANDRES, ARGOS.id);
    expect(own.coOwners).toHaveLength(1);
    expect(own.coOwners[0]).toMatchObject({ userId: '', username: '', invitedByUsername: null, status: 'ACTIVE' });
    const h2 = createHarness(state());
    await h2.uow.runInTransaction(async (r) => { await r.coOwners.insert(row('co-desconocido', CARLOS, { invitedByUserId: '99999999-9999-4999-8999-999999999999' })); });
    const own2 = await new GetPetOwnershipUseCase(h2.deps).execute(ANDRES, ARGOS.id);
    expect(own2.coOwners[0]).toMatchObject({ userId: CARLOS, invitedByUsername: null });
    expect(own2.coOwners[0]?.username).not.toBe('');
  });

  it('[INV-020-005] [t2900-cobertura-020] invitar por correo a quien ya tiene invitacion INVITED vigente responde RECEIVED sin crear otra fila', async () => {
    const s = state();
    const h = createHarness(s);
    await h.uow.runInTransaction(async (r) => { await r.coOwners.insert(row('co-previa', LUCIA, { status: 'INVITED', invitedByUserId: ANDRES, joinedAt: null })); });
    expect(await new InviteCoOwnerUseCase(h.deps).execute(ANDRES, ARGOS.id, { email: SECRET })).toEqual({ status: 'RECEIVED' });
    const rows = await h.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS.id));
    expect(rows.map((x) => x.id)).toEqual(['co-previa']);
  });
});
