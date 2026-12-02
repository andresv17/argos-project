import { afterEach, describe, expect, it } from 'vitest';
import { CancelSentCoOwnerInvitationUseCase, ListSentCoOwnerInvitationsUseCase } from '../../src/application/use-cases/invitations-sent-use-cases.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, LUCIA, MARIA, PET, cases, codeOf, coOwnerRows, makeCoOwners, usernameOf, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de invitations-sent-use-cases (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): lista unificada por titular y cancelación uniforme e idempotente.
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
const row = (id: string, userId: string | null, over: Record<string, unknown> = {}) => ({
  id, petId: PET, userId, userPseudonym: null, status: 'INVITED', invitedByUserId: ANDRES, invitedAt: NOW, expiresAt: '2026-12-26T10:00:00.000Z', joinedAt: null, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1, ...over,
}) as never;

describe('lista de invitaciones enviadas', () => {
  it('enmascara el destinatario de las invitaciones de otro titular y muestra estados vencidos dentro de la ventana', async () => {
    const e = await make();
    await makeCoOwners(e, [MARIA]);
    e.setNow(NOW);
    await e.run(async (r) => {
      await r.coOwners.insert(row('f0000000-0000-4000-8000-000000000001', CARLOS, { invitedByUserId: MARIA }));
      await r.coOwners.insert(row('f0000000-0000-4000-8000-000000000002', null, { invitedByUserId: ANDRES }));
      await r.coOwners.insert(row('f0000000-0000-4000-8000-000000000003', LUCIA, { status: 'DECLINED', leftAt: '2026-11-25T10:00:00.000Z' }));
      await r.coOwners.insert(row('f0000000-0000-4000-8000-000000000004', '99999999-9999-4999-8999-999999999999', { invitedByUserId: ANDRES }));
      await r.coOwnerUnresolved.insert({ id: 'f0000000-0000-4000-8000-000000000005', petId: PET, inviterUserId: MARIA, usernameTyped: 'Fantasma', createdAt: NOW, expiresAt: '2026-12-26T10:00:00.000Z', cancelledAt: null });
      await r.coOwnerUnresolved.insert({ id: 'f0000000-0000-4000-8000-000000000006', petId: PET, inviterUserId: ANDRES, usernameTyped: 'Cancelado', createdAt: '2026-11-20T10:00:00.000Z', expiresAt: '2026-12-20T10:00:00.000Z', cancelledAt: '2026-11-21T10:00:00.000Z' });
      await r.coOwnerUnresolved.insert({ id: 'f0000000-0000-4000-8000-000000000007', petId: PET, inviterUserId: ANDRES, usernameTyped: 'Viejo', createdAt: '2026-01-01T10:00:00.000Z', expiresAt: '2026-01-31T10:00:00.000Z', cancelledAt: null });
    });
    const list = await new ListSentCoOwnerInvitationsUseCase(e.deps).execute(ANDRES, PET);
    const byId = (n: number) => list.find((i) => i.id === `f0000000-0000-4000-8000-00000000000${n}`);
    expect(byId(1)).toMatchObject({ username: null, ownerNotice: 'SENT_BY_OTHER_OWNER', status: 'INVITED', canCancel: true });
    expect(byId(2)).toMatchObject({ status: 'CANCELLED', canCancel: false, ownerNotice: null });
    expect(byId(3)).toMatchObject({ username: usernameOf(LUCIA).toLowerCase(), status: 'DECLINED' });
    expect(byId(4)?.username).toBe(byId(4)?.username?.toLowerCase());
    expect(byId(5)).toMatchObject({ username: null, ownerNotice: 'SENT_BY_OTHER_OWNER', status: 'INVITED' });
    expect(byId(6)).toMatchObject({ username: 'cancelado', status: 'CANCELLED' });
    expect(byId(7)).toBeUndefined();
  });
});

describe('cancelación de una invitación enviada', () => {
  it('es idempotente sobre estados finales, 404 sobre filas que no son invitaciones y cancela las no resueltas', async () => {
    const e = await make();
    const use = cases(e.deps);
    await use.invite(ANDRES, PET, usernameOf(MARIA));
    const invitedId = (await coOwnerRows(e, PET))[0]!['id'] as string;
    await e.run(async (r) => {
      await r.coOwners.insert(row('f0000000-0000-4000-8000-000000000011', CARLOS, { status: 'DECLINED' }));
      await r.coOwners.insert(row('f0000000-0000-4000-8000-000000000012', LUCIA, { status: 'ACTIVE', joinedAt: NOW }));
      await r.coOwners.insert(row('f0000000-0000-4000-8000-000000000013', '99999999-9999-4999-8999-999999999999', { status: 'INVITED', expiresAt: '2026-11-01T10:00:00.000Z' }));
      await r.coOwnerUnresolved.insert({ id: 'f0000000-0000-4000-8000-000000000014', petId: PET, inviterUserId: ANDRES, usernameTyped: 'x', createdAt: NOW, expiresAt: '2026-12-26T10:00:00.000Z', cancelledAt: null });
      await r.coOwnerUnresolved.insert({ id: 'f0000000-0000-4000-8000-000000000015', petId: PET, inviterUserId: ANDRES, usernameTyped: 'y', createdAt: '2026-01-01T10:00:00.000Z', expiresAt: '2026-01-31T10:00:00.000Z', cancelledAt: null });
    });
    const cancel = new CancelSentCoOwnerInvitationUseCase(e.deps);
    expect(await cancel.execute(ANDRES, PET, 'f0000000-0000-4000-8000-000000000011')).toBe(204);
    expect(await codeOf(cancel.execute(ANDRES, PET, 'f0000000-0000-4000-8000-000000000012'))).toBe('ERR-PET-NOT-FOUND');
    expect(await cancel.execute(ANDRES, PET, 'f0000000-0000-4000-8000-000000000013')).toBe(204);
    expect(await codeOf(cancel.execute(ANDRES, PET, '00000000-0000-4000-8000-000000000000'))).toBe('ERR-PET-NOT-FOUND');
    expect(await cancel.execute(ANDRES, PET, 'f0000000-0000-4000-8000-000000000014')).toBe(204);
    expect(await cancel.execute(ANDRES, PET, 'f0000000-0000-4000-8000-000000000015')).toBe(204);
    const unresolved = await e.run((r) => r.coOwnerUnresolved.listByPet(PET));
    expect(unresolved.find((u) => u.id.endsWith('14'))?.cancelledAt).toBe(NOW);
    expect(unresolved.find((u) => u.id.endsWith('15'))?.cancelledAt).toBeNull();
    expect(await cancel.execute(ANDRES, PET, invitedId)).toBe(204);
    expect(await cancel.execute(ANDRES, PET, invitedId)).toBe(204);
    expect((await coOwnerRows(e, PET)).find((r) => r['id'] === invitedId)!['status']).toBe('CANCELLED');
  });
});
