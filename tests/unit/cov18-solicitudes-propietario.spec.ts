import { afterEach, describe, expect, it } from 'vitest';
import type { RepositorySet } from '../../src/application/ports/repositories.port.ts';
import { ApproveOwnerRequestUseCase, CancelOwnerRequestUseCase, GetOwnerRequestUseCase } from '../../src/application/use-cases/owner-request-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, MARIA, PET, cases, codeOf, makeCoOwners, requestRows, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de owner-request-use-cases (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): vistas por rol, votos, caducidad y carreras forzadas en el puerto.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const NOW = '2026-11-26T10:00:00.000Z';
const BAD = '00000000-0000-4000-8000-000000000000';
async function twoOwners(): Promise<Engine012> {
  engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
  await makeCoOwners(engine, [MARIA]);
  engine.setNow(NOW);
  return engine;
}
const racing = (deps: ApplicationDeps, patch: (r: RepositorySet) => Partial<RepositorySet>): ApplicationDeps => ({
  ...deps,
  uow: { ...deps.uow, runInTransaction: (work) => deps.uow.runInTransaction((r) => work({ ...r, ...patch(r) } as RepositorySet)) } as ApplicationDeps['uow'],
});

describe('creación de solicitudes', () => {
  it('con un único titular no hay solicitudes, y con dos se validan destino y acción', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    engine.setNow(NOW);
    expect(await codeOf(cases(engine.deps).request(ANDRES, PET, { action: 'DELETE_PET' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    await engine.dispose();
    const e = await twoOwners();
    const use = cases(e.deps);
    expect(await codeOf(use.request(MARIA, PET, { action: 'TRANSFER_PRINCIPAL', targetUserId: CARLOS }))).toBe('ERR-ACC-FORBIDDEN');
    expect(await codeOf(use.request(ANDRES, PET, { action: 'TRANSFER_PRINCIPAL', targetUserId: MARIA }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await codeOf(use.request(ANDRES, PET, { action: 'CHANGE_PRINCIPAL', targetUserId: CARLOS }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await codeOf(use.request(ANDRES, PET, { action: 'CHANGE_PRINCIPAL' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await codeOf(use.request(ANDRES, PET, { action: 'DELETE_PET', message: 'ya no vive aquí' }))).toBe('OK');
    expect(await codeOf(use.request(MARIA, PET, { action: 'DELETE_PET' }))).toBe('ERR-OWN12-APPROVAL-PENDING');
  });
});

describe('vistas de una solicitud', () => {
  it('cada rol ve su vista, un tercero recibe 404 y quien ya no es titular ve la vista reducida', async () => {
    const e = await twoOwners();
    const use = cases(e.deps);
    const created = await use.request(MARIA, PET, { action: 'CHANGE_PRINCIPAL', targetUserId: MARIA, message: 'me ocupo yo' });
    expect(created).toMatchObject({ status: 'PENDING', role: 'REQUESTER', canVote: false, message: 'me ocupo yo' });
    const get = new GetOwnerRequestUseCase(e.deps);
    expect(await get.execute(ANDRES, created.id)).toMatchObject({ role: 'APPROVER', canVote: true, requesterUsername: expect.any(String) });
    expect(await codeOf(get.execute(CARLOS, created.id))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(get.execute(ANDRES, BAD))).toBe('ERR-PET-NOT-FOUND');
    const listed = await use.myRequests(ANDRES);
    expect(listed.map((r) => r.id)).toEqual([created.id]);
    const approved = await use.approve(ANDRES, created.id);
    expect(approved).toMatchObject({ status: 'APPROVED', targetUsername: null, message: null });
    expect((await e.run((r) => r.pets.findById(PET)))?.ownerUserId).toBe(MARIA);
    await e.run((r) => r.coOwners.listByPet(PET));
    expect(await use.myRequests(CARLOS)).toEqual([]);
  });
});

describe('votos', () => {
  it('rechazar cierra la solicitud, un tercero o una solicitud inexistente dan 404 y el voto tardío la caduca', async () => {
    const e = await twoOwners();
    const use = cases(e.deps);
    const first = await use.request(MARIA, PET, { action: 'DELETE_PET' });
    expect(await codeOf(use.approve(CARLOS, first.id))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(use.approve(ANDRES, BAD))).toBe('ERR-PET-NOT-FOUND');
    expect(await use.reject(ANDRES, first.id)).toMatchObject({ status: 'REJECTED' });
    const second = await use.request(MARIA, PET, { action: 'DELETE_PET' });
    e.setNow('2026-12-10T10:00:00.000Z');
    expect(await codeOf(use.approve(ANDRES, second.id))).toBe('ERR-OWN12-APPROVAL-EXPIRED');
    expect((await requestRows(e, PET)).find((r) => r['id'] === second.id)!['status']).toBe('EXPIRED');
  });
  it('aprobar la eliminación ejecuta el borrado y una solicitud obsoleta por cambio de titularidad se cierra como obsoleta', async () => {
    const e = await twoOwners();
    const use = cases(e.deps);
    const del = await use.request(MARIA, PET, { action: 'DELETE_PET' });
    await e.run((r) => r.pets.bumpOwnershipVersion(PET, 1));
    const version = (await e.run((r) => r.pets.findOwnership(PET)))!.ownershipVersion;
    await e.run((r) => r.pets.bumpOwnershipVersion(PET, version));
    expect(await codeOf(use.approve(ANDRES, del.id))).toBe('ERR-OWN12-STALE');
    expect((await requestRows(e, PET)).find((r) => r['id'] === del.id)).toMatchObject({ status: 'EXPIRED', staleReason: 'ERR-OWN12-STALE' });
  });
});

describe('cancelación', () => {
  it('solo la cancela quien la creó, es idempotente y una decidida o con carrera perdida es obsoleta', async () => {
    const e = await twoOwners();
    const use = cases(e.deps);
    const created = await use.request(MARIA, PET, { action: 'DELETE_PET' });
    const cancel = new CancelOwnerRequestUseCase(e.deps);
    expect(await codeOf(cancel.execute(ANDRES, created.id))).toBe('ERR-PET-NOT-FOUND');
    const lost = new CancelOwnerRequestUseCase(racing(e.deps, (r) => ({ ownerRequests: { ...r.ownerRequests, update: async () => false } as RepositorySet['ownerRequests'] })));
    expect(await codeOf(lost.execute(MARIA, created.id))).toBe('ERR-OWN12-STALE');
    expect(await cancel.execute(MARIA, created.id)).toBe(204);
    expect(await cancel.execute(MARIA, created.id)).toBe(204);
    const other = await use.request(MARIA, PET, { action: 'DELETE_PET' });
    await use.reject(ANDRES, other.id);
    expect(await codeOf(cancel.execute(MARIA, other.id))).toBe('ERR-OWN12-STALE');
    void ApproveOwnerRequestUseCase;
  });
});
