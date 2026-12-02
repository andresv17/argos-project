import { afterEach, describe, expect, it } from 'vitest';
import type { RepositorySet } from '../../src/application/ports/repositories.port.ts';
import {
  AcceptCoOwnerInvitationUseCase,
  AckPromotionNoticeUseCase,
  CancelCoOwnerInvitationUseCase,
  DeclineCoOwnerInvitationUseCase,
  GetPetOwnershipUseCase,
  InviteCoOwnerUseCase,
  LeavePetUseCase,
  ListMyCoOwnerInvitationsUseCase,
} from '../../src/application/use-cases/co-ownership-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, LUCIA, MARIA, PET, cases, codeOf, coOwnerRows, makeCoOwners, usernameOf, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de co-ownership-use-cases (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): memoria; las carreras se fuerzan sustituyendo un método del puerto de escritura.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const NOW = '2026-11-26T10:00:00.000Z';
const make = async (): Promise<Engine012> => {
  engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
  engine.setNow(NOW);
  return engine;
};
/** Dependencias cuyas transacciones ven el repositorio con las sustituciones indicadas (carrera simulada). */
const racing = (deps: ApplicationDeps, patch: (r: RepositorySet) => Partial<RepositorySet>): ApplicationDeps => ({
  ...deps,
  uow: { ...deps.uow, runInTransaction: (work) => deps.uow.runInTransaction((r) => work({ ...r, ...patch(r) } as RepositorySet)) } as ApplicationDeps['uow'],
});

describe('invitar', () => {
  it('rechaza una entrada que no es objeto o con username no textual y normaliza el username digitado', async () => {
    const e = await make();
    const use = cases(e.deps);
    expect(await codeOf(new InviteCoOwnerUseCase(e.deps).execute(ANDRES, PET, 'maria'))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await codeOf(new InviteCoOwnerUseCase(e.deps).execute(ANDRES, PET, { username: 5 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await use.invite(ANDRES, PET, `  ${usernameOf(MARIA).toUpperCase()} `)).toEqual({ status: 'RECEIVED' });
    expect((await coOwnerRows(e, PET)).map((r) => [r['userId'], r['status']])).toEqual([[MARIA, 'INVITED']]);
  });
  it('con dos titulares invitar exige aprobación conjunta y una segunda solicitud pendiente se rechaza', async () => {
    const e = await make();
    await makeCoOwners(e, [MARIA]);
    e.setNow(NOW);
    const use = cases(e.deps);
    await use.invite(ANDRES, PET, usernameOf(CARLOS));
    expect(await codeOf(use.invite(MARIA, PET, usernameOf(LUCIA)))).toBe('ERR-OWN12-APPROVAL-PENDING');
  });
});

describe('aceptar, rechazar y cancelar', () => {
  it('una invitación ajena o inexistente es 404 uniforme y rechazar es idempotente', async () => {
    const e = await make();
    const use = cases(e.deps);
    await use.invite(ANDRES, PET, usernameOf(MARIA));
    const row = (await coOwnerRows(e, PET))[0]!;
    const rowId = row['id'] as string;
    expect(await codeOf(use.accept(MARIA, '00000000-0000-4000-8000-000000000000'))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(use.accept(CARLOS, rowId))).toBe('ERR-PET-NOT-FOUND');
    expect(await use.decline(MARIA, rowId)).toBe(204);
    expect(await use.decline(MARIA, rowId)).toBe(204);
    expect((await coOwnerRows(e, PET))[0]!['status']).toBe('DECLINED');
  });
  it('cancelar dos veces la misma invitación es idempotente y una fila ajena a la mascota es 404', async () => {
    const e = await make();
    const use = cases(e.deps);
    await use.invite(ANDRES, PET, usernameOf(MARIA));
    const rowId = (await coOwnerRows(e, PET))[0]!['id'] as string;
    const cancel = new CancelCoOwnerInvitationUseCase(e.deps);
    expect(await cancel.execute(ANDRES, PET, rowId)).toBe(204);
    expect(await cancel.execute(ANDRES, PET, rowId)).toBe(204);
    expect(await codeOf(cancel.execute(ANDRES, PET, '00000000-0000-4000-8000-000000000000'))).toBe('ERR-PET-NOT-FOUND');
    expect((await coOwnerRows(e, PET))[0]!['status']).toBe('CANCELLED');
  });
  it('la carrera sobre la versión de titularidad reintenta una vez y a la segunda falla; una transición perdida es obsoleta', async () => {
    const e = await make();
    const use = cases(e.deps);
    await use.invite(ANDRES, PET, usernameOf(MARIA));
    await use.invite(ANDRES, PET, usernameOf(CARLOS));
    const rows = await coOwnerRows(e, PET);
    const first = rows.find((r) => r['userId'] === MARIA)!['id'] as string;
    const second = rows.find((r) => r['userId'] === CARLOS)!['id'] as string;
    let calls = 0;
    const flaky = racing(e.deps, (r) => ({ pets: { ...r.pets, bumpOwnershipVersion: async (petId: string, version: number) => (calls++ === 0 ? 0 : r.pets.bumpOwnershipVersion(petId, version)) } as RepositorySet['pets'] }));
    expect((await new AcceptCoOwnerInvitationUseCase(flaky).execute(MARIA, first)).status).toBe('ACTIVE');
    expect(calls).toBe(2);
    const always = racing(e.deps, (r) => ({ pets: { ...r.pets, bumpOwnershipVersion: async () => 0 } as RepositorySet['pets'] }));
    expect(await codeOf(new AcceptCoOwnerInvitationUseCase(always).execute(CARLOS, second))).toBe('ERR-OWN12-RETRYABLE');
    const lost = racing(e.deps, (r) => ({ coOwners: { ...r.coOwners, transition: async () => false } as RepositorySet['coOwners'] }));
    expect(await codeOf(new AcceptCoOwnerInvitationUseCase(lost).execute(CARLOS, second))).toBe('ERR-OWN12-STALE');
    expect(await codeOf(new DeclineCoOwnerInvitationUseCase(lost).execute(CARLOS, second))).toBe('ERR-OWN12-STALE');
    expect(await codeOf(new CancelCoOwnerInvitationUseCase(lost).execute(ANDRES, PET, second))).toBe('ERR-OWN12-STALE');
  });
});

describe('invitaciones recibidas', () => {
  it('omite las filas sin quien invita y muestra las demás con el username del invitador', async () => {
    const e = await make();
    const use = cases(e.deps);
    await use.invite(ANDRES, PET, usernameOf(MARIA));
    await e.run(async (r) => {
      await r.coOwners.insert({ id: 'f0000000-0000-4000-8000-000000000001', petId: PET, userId: CARLOS, userPseudonym: null, status: 'INVITED', invitedByUserId: null, invitedAt: NOW, expiresAt: '2026-12-26T10:00:00.000Z', joinedAt: null, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1 });
    });
    const list = await new ListMyCoOwnerInvitationsUseCase(e.deps).execute(MARIA);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ petName: 'Argos', invitedByUsername: usernameOf(ANDRES) });
    expect(await new ListMyCoOwnerInvitationsUseCase(e.deps).execute(CARLOS)).toEqual([]);
  });
});

describe('salir y consultar la titularidad', () => {
  it('el único titular no puede salir mientras no haya sucesor', async () => {
    const e = await make();
    expect(await codeOf(new LeavePetUseCase(e.deps).execute(ANDRES, PET, {}))).toBe('ERR-OWN12-LAST-OWNER');
  });
  it('las carreras de escritura al salir se reintentan una vez y luego fallan como reintentables', async () => {
    const e = await make();
    await makeCoOwners(e, [MARIA]);
    e.setNow(NOW);
    const casFails = racing(e.deps, (r) => ({ pets: { ...r.pets, compareAndSetOwner: async () => 0 } as RepositorySet['pets'] }));
    expect(await codeOf(new LeavePetUseCase(casFails).execute(ANDRES, PET, {}))).toBe('ERR-OWN12-RETRYABLE');
    const noPromotion = racing(e.deps, (r) => ({ coOwners: { ...r.coOwners, transition: async () => false } as RepositorySet['coOwners'] }));
    expect(await codeOf(new LeavePetUseCase(noPromotion).execute(ANDRES, PET, {}))).toBe('ERR-OWN12-RETRYABLE');
    expect(await codeOf(new LeavePetUseCase(noPromotion).execute(MARIA, PET, {}))).toBe('ERR-OWN12-RETRYABLE');
    const bumpFails = racing(e.deps, (r) => ({ pets: { ...r.pets, bumpOwnershipVersion: async () => 0 } as RepositorySet['pets'] }));
    expect(await codeOf(new LeavePetUseCase(bumpFails).execute(MARIA, PET, {}))).toBe('ERR-OWN12-RETRYABLE');
  });
  it('el principal que sale cancela las invitaciones vivas y el sucesor ve el aviso hasta reconocerlo', async () => {
    const e = await make();
    await makeCoOwners(e, [MARIA]);
    e.setNow(NOW);
    const use = cases(e.deps);
    expect(await codeOf(use.ackPromotion(MARIA, PET))).toBe('ERR-PET-NOT-FOUND');
    await e.run((r) =>
      r.coOwners.insert({ id: 'f0000000-0000-4000-8000-000000000002', petId: PET, userId: CARLOS, userPseudonym: null, status: 'INVITED', invitedByUserId: ANDRES, invitedAt: NOW, expiresAt: '2026-12-26T10:00:00.000Z', joinedAt: null, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1 }),
    );
    expect((await use.leave(ANDRES, PET)).principal.userId).toBe(MARIA);
    expect((await coOwnerRows(e, PET)).find((r) => r['userId'] === CARLOS)!['status']).toBe('CANCELLED');
    const ownership = await new GetPetOwnershipUseCase(e.deps).execute(MARIA, PET);
    expect(ownership.promotionNotice).toEqual({ pending: true });
    expect(ownership.principal.userId).toBe(MARIA);
    expect(await use.ackPromotion(MARIA, PET)).toBe(204);
    expect(await use.ackPromotion(MARIA, PET)).toBe(204);
    expect((await new GetPetOwnershipUseCase(e.deps).execute(MARIA, PET)).promotionNotice).toEqual({ pending: false });
    expect(await codeOf(new GetPetOwnershipUseCase(e.deps).execute(CARLOS, PET))).not.toBe('OK');
    void AckPromotionNoticeUseCase;
  });
});
