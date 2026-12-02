import { afterEach, describe, expect, it } from 'vitest';
import type { OwnerRequestRecord } from '../../src/application/ports/co-ownership.port.ts';
import { ListChipDisputesUseCase, GetChipDisputeUseCase } from '../../src/application/use-cases/chip-dispute-admin-views.ts';
import {
  CancelChipDisputeExecutionUseCase,
  CloseChipDisputeMootUseCase,
  ConfirmChipDisputeDecisionUseCase,
  DisputeNotFoundError,
  ExtendChipDisputeFreezeUseCase,
  ResolveChipDisputeUseCase,
  executeDecision,
  executeDueDisputeDecisions,
  type ArbiterActor,
} from '../../src/application/use-cases/chip-dispute-admin-use-cases.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, MARIA, PET, requestRows, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de application/chip-dispute-admin-* (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): memoria, filas sembradas por el puerto y resultados observables.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const NOW = '2026-11-26T10:00:00.000Z';
const at = (days: number): string => new Date(Date.parse(NOW) + days * 86_400_000).toISOString();
const A1 = 'a0000000-0000-4000-8000-000000000001';
const A2 = 'a0000000-0000-4000-8000-000000000002';
const ADMIN: ArbiterActor = { adminId: A1, role: 'OPERATOR', personId: 'PERSON-1' };
const ADMIN2: ArbiterActor = { adminId: A2, role: 'SUPER_ADMIN', personId: 'PERSON-2' };
const id = (n: number): string => `d${n}000000-0000-4000-8000-00000000000${n}`;

const dispute = (n: number, over: Partial<OwnerRequestRecord> = {}): OwnerRequestRecord => ({
  id: id(n), action: 'CHIP_DISPUTE', petId: PET, petVersion: 1, requesterUserId: CARLOS, requesterPseudonym: null, targetUserId: null, targetUsernameSealed: null, targetResponse: null, triggerRequestIds: null,
  status: 'UNDER_REVIEW', approverSet: [], approvals: [], rejectedBy: null, rejectedByPseudonym: null, message: null, createdAt: NOW, expiresAt: at(20), decidedAt: null, staleReason: null,
  disputeReason: 'CHIP_APPROPRIATION', chipLast4: '8901', chipHmac: 'c'.repeat(64), frozenUntil: at(8), freezeExtendedAt: null, slaDueAt: at(5), escalatedAt: null, resolvedAt: null, resolution: null, mootReason: null,
  resolvedByUserId: null, secondApproverUserId: null, executesAfter: null, version: 1, ...over,
});

async function start(rows: OwnerRequestRecord[]): Promise<Engine012> {
  engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
  await engine.run(async (r) => {
    for (const row of rows) await r.ownerRequests.insert(row);
  });
  engine.setNow(NOW);
  return engine;
}
async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    if (error instanceof DisputeNotFoundError) return 'NOT_FOUND';
    const e = error as { code?: string };
    return e.code ?? String(error);
  }
}
const stored = async (e: Engine012, n: number): Promise<OwnerRequestRecord> => (await e.run((r) => r.ownerRequests.findById(id(n))))!;

describe('cola de disputas: validación de la consulta', () => {
  it('rechaza el rol sin permiso y cada parámetro mal formado con su campo', async () => {
    const e = await start([]);
    const list = new ListChipDisputesUseCase(e.deps);
    expect(await codeOf(list.execute({ ...ADMIN, role: 'SUPPORT' }))).toBe('ERR-ADM11-ROLE-NOT-AUTHORIZED');
    for (const [query, field] of [
      [{ kind: 'OTRA' }, 'kind'],
      [{ decisionPhase: 'X' }, 'decisionPhase'],
      [{ slaOverdue: 'quizá' }, 'slaOverdue'],
      [{ limit: 0 }, 'limit'],
      [{ limit: '101' }, 'limit'],
      [{ cursor: '' }, 'cursor'],
      [{ cursor: 7 }, 'cursor'],
      [{ cursor: Buffer.from('otro|2026|x', 'utf8').toString('base64url') }, 'cursor'],
    ] as const) {
      const failure = await list.execute(ADMIN, query).then(() => null, (error: { code: string; field?: string }) => error);
      expect(failure).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', field });
    }
    expect(await list.execute(ADMIN, { slaOverdue: true })).toEqual({ items: [] });
    expect(await list.execute(ADMIN, { slaOverdue: 'false' })).toEqual({ items: [] });
  });
});

describe('cola de disputas: contenido, filtros y paginación', () => {
  it('proyecta cada fila, filtra por tipo, fase y vencimiento y pagina con cursor ligado al administrador', async () => {
    const e = await start([
      dispute(1, { slaDueAt: at(2) }),
      dispute(2, { disputeReason: 'PRINCIPAL_ABSENT', chipLast4: null, chipHmac: null, frozenUntil: null, slaDueAt: at(3), targetUserId: MARIA }),
      dispute(3, { slaDueAt: at(-1), resolution: 'ADD_CO_OWNER', resolvedAt: NOW }),
    ]);
    const list = new ListChipDisputesUseCase(e.deps);
    const all = await list.execute(ADMIN);
    expect(all.items.map((i) => i.disputeId)).toEqual([id(3), id(1), id(2)]);
    expect(all.items[0]).toMatchObject({ chipLast4: '8901', slaOverdue: true, decisionPhase: 'AWAITING_CONFIRMATION', iAmParty: false });
    expect(all.items[2]).not.toHaveProperty('chipLast4');
    expect(all.items[2]).not.toHaveProperty('frozenUntil');
    expect(all.nextCursor).toBeUndefined();
    expect((await list.execute(ADMIN, { kind: 'PRINCIPAL_ABSENT' })).items.map((i) => i.disputeId)).toEqual([id(2)]);
    expect((await list.execute(ADMIN, { decisionPhase: 'AWAITING_CONFIRMATION' })).items.map((i) => i.disputeId)).toEqual([id(3)]);
    expect((await list.execute(ADMIN, { slaOverdue: 'true' })).items.map((i) => i.disputeId)).toEqual([id(3)]);
    const first = await list.execute(ADMIN, { limit: 1 });
    expect(first.items.map((i) => i.disputeId)).toEqual([id(3)]);
    const second = await list.execute(ADMIN, { limit: 1, cursor: first.nextCursor });
    expect(second.items.map((i) => i.disputeId)).toEqual([id(1)]);
    expect(await codeOf(list.execute(ADMIN2, { cursor: first.nextCursor }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });
});

describe('expediente de una disputa', () => {
  it('muestra las partes según el tipo, el desenlace y la ventana, y 404 si no existe', async () => {
    const e = await start([
      dispute(1),
      dispute(2, { disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING', targetUserId: MARIA, chipLast4: null, frozenUntil: null, slaDueAt: null, resolution: 'END_CO_OWNERSHIP', executesAfter: at(3), resolvedAt: NOW, mootReason: 'TARGET_LEFT', resolvedByPersonId: 'PERSON-1', resolvedByAdminId: A1 }),
      dispute(3, { disputeReason: 'PRINCIPAL_ABSENT', targetUserId: null, chipLast4: null, frozenUntil: null }),
    ]);
    const get = new GetChipDisputeUseCase(e.deps);
    const chip = await get.execute(ADMIN, id(1));
    expect(chip.parties).toEqual([{ alias: 'Parte A', role: 'CLAIMANT' }, { alias: 'Parte B', role: 'OWNER' }]);
    expect(chip).toMatchObject({ chipLast4: '8901', slaDueAt: at(5), freezeExtensionGranted: false });
    const absent = await get.execute(ADMIN2, id(2));
    expect(absent.parties).toEqual([{ alias: 'Parte A', role: 'REQUESTER' }, { alias: 'Parte B', role: 'TARGET' }]);
    expect(absent).toMatchObject({ decisionPhase: 'SCHEDULED_EXECUTION', resolution: 'END_CO_OWNERSHIP', mootReason: 'TARGET_LEFT', executesAfter: at(3), slaOverdue: false });
    expect(absent).not.toHaveProperty('slaDueAt');
    expect(absent.actorIdentities).toEqual([{ alias: 'Resolutor', adminId: A1, personId: 'PERSON-1' }]);
    expect((await get.execute(ADMIN, id(2))).actorIdentities).toBeUndefined();
    expect((await get.execute(ADMIN, id(3))).parties).toEqual([{ alias: 'Parte A', role: 'REQUESTER' }]);
    expect(await codeOf(get.execute(ADMIN, id(9)))).toBe('NOT_FOUND');
  });
});

describe('prórroga, resolución y cierre', () => {
  it('la prórroga exige congelación vigente y se limita al techo de 60 días', async () => {
    const e = await start([dispute(1, { frozenUntil: null }), dispute(2, { frozenUntil: at(55) }), dispute(3, { frozenUntil: at(60) }), dispute(4, { frozenUntil: at(8) })]);
    const extend = new ExtendChipDisputeFreezeUseCase(e.deps);
    expect(await codeOf(extend.execute(ADMIN, id(1)))).toBe('ERR-CHP12-DISPUTE-LIMIT');
    expect(await codeOf(extend.execute(ADMIN, id(3)))).toBe('ERR-CHP12-DISPUTE-LIMIT');
    expect((await extend.execute(ADMIN, id(2))).frozenUntil).toBe(at(60));
    expect((await extend.execute(ADMIN, id(4))).frozenUntil).toBe(at(38));
    expect((await stored(e, 4)).freezeExtendedAt).toBe(NOW);
    expect(await codeOf(extend.execute(ADMIN, id(4)))).toBe('ERR-CHP12-DISPUTE-LIMIT');
  });
  it('resolve valida el desenlace por tipo, la vía de ejecución, el motivo y exige person_id', async () => {
    const e = await start([dispute(1), dispute(2, { disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING', targetUserId: MARIA, chipLast4: null })]);
    const resolve = new ResolveChipDisputeUseCase(e.deps);
    expect(await codeOf(resolve.execute(ADMIN, id(2), { resolution: 'ADD_CO_OWNER' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await codeOf(resolve.execute(ADMIN, id(1), { resolution: 'ADD_CO_OWNER', executionMode: 'WINDOW_72H' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await codeOf(resolve.execute(ADMIN, id(1), { resolution: 'REJECT', reason: 'x'.repeat(501) }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await codeOf(resolve.execute({ ...ADMIN, personId: null }, id(1), { resolution: 'REJECT' }))).toBe('ERR-CHP12-DISPUTE-ARBITRATION-CONFLICT');
    expect(await codeOf(resolve.execute({ ...ADMIN, role: 'SUPPORT' }, id(1), { resolution: 'REJECT' }))).toBe('ERR-ADM11-ROLE-NOT-AUTHORIZED');
    const window = await resolve.execute(ADMIN, id(2), { resolution: 'END_CO_OWNERSHIP', executionMode: 'WINDOW_72H' });
    expect(window.executesAfter).toBe(at(3));
    const dual = await resolve.execute(ADMIN, id(1), { resolution: 'ADD_CO_OWNER', reason: 'evidencia suficiente' });
    expect(dual).toMatchObject({ resolution: 'ADD_CO_OWNER', executesAfter: null, status: 'UNDER_REVIEW' });
    expect(await codeOf(resolve.execute(ADMIN, id(1), { resolution: 'REJECT' }))).toBe('ERR-OWN12-STALE');
  });
  it('confirm, cancelación y cierre sin efecto validan fase y motivo', async () => {
    const e = await start([dispute(1), dispute(2, { resolution: 'ADD_CO_OWNER', resolvedAt: NOW, resolvedByAdminId: A1, resolvedByPersonId: 'PERSON-1' }), dispute(3, { resolution: 'END_CO_OWNERSHIP', disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING', executesAfter: at(2) })]);
    const confirm = new ConfirmChipDisputeDecisionUseCase(e.deps);
    expect(await codeOf(confirm.execute(ADMIN2, id(1)))).toBe('ERR-OWN12-STALE');
    expect(await codeOf(confirm.execute(ADMIN, id(2)))).toBe('ERR-CHP12-DISPUTE-ARBITRATION-CONFLICT');
    const cancel = new CancelChipDisputeExecutionUseCase(e.deps);
    expect(await codeOf(cancel.execute(ADMIN, id(1)))).toBe('ERR-OWN12-STALE');
    const cancelled = await cancel.execute(ADMIN, id(3));
    expect(cancelled).toMatchObject({ resolution: null, executesAfter: null });
    const moot = new CloseChipDisputeMootUseCase(e.deps);
    expect(await codeOf(moot.execute(ADMIN, id(1), { mootReason: 'TARGET_LEFT' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    const closed = await moot.execute(ADMIN, id(1), { mootReason: 'PET_GONE' });
    expect(closed).toMatchObject({ status: 'RESOLVED', resolution: 'REJECT', mootReason: 'PET_GONE' });
  });
});

describe('executeDecision: cierres sin efecto y ejecución programada', () => {
  const run = (e: Engine012, row: OwnerRequestRecord) => e.run((r) => executeDecision(e.deps, r, row, { adminId: null, personId: 'PERSON-2' }, NOW));
  it('mascota inexistente, solicitante ausente o ya titular cierran sin efecto con su motivo', async () => {
    const e = await start([dispute(1, { petId: null, resolution: 'ADD_CO_OWNER' }), dispute(2, { requesterUserId: null, resolution: 'ADD_CO_OWNER' }), dispute(3, { requesterUserId: ANDRES, resolution: 'ADD_CO_OWNER' }), dispute(4, { requesterUserId: ANDRES, resolution: 'REQUEST_CHANGE_PRINCIPAL' }), dispute(5, { resolution: 'END_CO_OWNERSHIP', disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING', targetUserId: MARIA })]);
    expect(await run(e, await stored(e, 1))).toMatchObject({ status: 'RESOLVED', mootReason: 'PET_GONE' });
    expect(await run(e, await stored(e, 2))).toMatchObject({ mootReason: 'REQUESTER_NOT_ACTIVE' });
    expect(await run(e, await stored(e, 3))).toMatchObject({ mootReason: 'REQUESTER_NOT_ACTIVE' });
    expect(await run(e, await stored(e, 4))).toMatchObject({ mootReason: 'REQUESTER_NOT_ACTIVE' });
    expect(await run(e, await stored(e, 5))).toMatchObject({ mootReason: 'REQUESTER_NOT_ACTIVE' });
  });
  it('una disputa sin desenlace registrado no se ejecuta (obsoleta)', async () => {
    const e = await start([dispute(1)]);
    expect(await codeOf(run(e, await stored(e, 1)))).toBe('ERR-OWN12-STALE');
  });
  it('ADD_CO_OWNER y REQUEST_CHANGE_PRINCIPAL cambian la titularidad y quedan en la auditoría de la mascota', async () => {
    const e = await start([dispute(1, { resolution: 'ADD_CO_OWNER' }), dispute(2, { requesterUserId: MARIA, resolution: 'REQUEST_CHANGE_PRINCIPAL' })]);
    expect(await run(e, await stored(e, 1))).toMatchObject({ status: 'RESOLVED', resolution: 'ADD_CO_OWNER' });
    expect((await e.run((r) => r.coOwners.listByPet(PET))).some((row) => row.userId === CARLOS && row.status === 'ACTIVE')).toBe(true);
    expect(await run(e, await stored(e, 2))).toMatchObject({ resolution: 'REQUEST_CHANGE_PRINCIPAL' });
    expect((await e.run((r) => r.pets.findById(PET)))?.ownerUserId).toBe(MARIA);
    expect(await e.auditTypes(PET)).toContain('PRINCIPAL_CHANGED_BY_DISPUTE');
  });
  it('el temporizador ejecuta solo las decisiones vencidas y cuenta las ejecutadas', async () => {
    const e = await start([dispute(1, { resolution: 'ADD_CO_OWNER', executesAfter: at(-1) }), dispute(2, { resolution: 'ADD_CO_OWNER', executesAfter: at(2) }), dispute(3, { petId: null, resolution: 'ADD_CO_OWNER', executesAfter: at(-2) })]);
    expect(await executeDueDisputeDecisions(e.deps)).toBe(2);
    expect((await stored(e, 1)).status).toBe('RESOLVED');
    expect((await stored(e, 2)).status).toBe('UNDER_REVIEW');
    expect(await requestRows(e, PET)).toHaveLength(2);
  });
});
