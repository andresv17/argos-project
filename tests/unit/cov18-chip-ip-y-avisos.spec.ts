import { afterEach, describe, expect, it } from 'vitest';
import type { OwnerRequestRecord } from '../../src/application/ports/co-ownership.port.ts';
import { clientNetworkKey, countChipAttempt, purgeIpRateEvents, recordChipAttempt } from '../../src/application/use-cases/chip-ip-rate-limit.ts';
import {
  emitChipClaimReceived,
  notifyAbsenceAgainstMe,
  notifyCoOwnerInvited,
  notifyDisputeOpened,
  notifyHouseholdInvited,
  notifyOwnerRequestPending,
  notifyPromoted,
} from '../../src/application/use-cases/ownership-notifications.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, MARIA, PET, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de chip-ip-rate-limit y ownership-notifications (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003).
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const NOW = '2026-11-26T10:00:00.000Z';
const GONE = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const make = async (): Promise<Engine012> => {
  engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
  engine.setNow(NOW);
  return engine;
};

describe('clientNetworkKey', () => {
  it('toma el salto de confianza de la cadena, reduce IPv6 a su /64 y deja intactas las cadenas no IP', () => {
    expect(clientNetworkKey('1.1.1.1, 2.2.2.2, 3.3.3.3', 1)).toBe('3.3.3.3');
    expect(clientNetworkKey('1.1.1.1, 2.2.2.2, 3.3.3.3', 2)).toBe('2.2.2.2');
    expect(clientNetworkKey('1.1.1.1', 5)).toBe('1.1.1.1');
    expect(clientNetworkKey('  ', 1)).toBe('');
    expect(clientNetworkKey('2001:db8:1:2:3:4:5:6', 1)).toBe('2001:0db8:0001:0002::/64');
    expect(clientNetworkKey('2001:db8::1', 1)).toBe('2001:0db8:0000:0000::/64');
    expect(clientNetworkKey('::1%eth0', 1)).toBe('0000:0000:0000:0000::/64');
    expect(clientNetworkKey('1::2::3', 1)).toBe('1::2::3');
    expect(clientNetworkKey('1:2:3:4:5:6:7', 1)).toBe('1:2:3:4:5:6:7');
    expect(clientNetworkKey('1:2:3:4:5:6:7:8:9::', 1)).toBe('1:2:3:4:5:6:7:8:9::');
    expect(clientNetworkKey('zzzz::1', 1)).toBe('zzzz::1');
    expect(clientNetworkKey('1:2:3:4::5:6:7:8', 1)).toBe('0001:0002:0003:0004::/64');
  });
});

describe('recordChipAttempt y mantenimiento', () => {
  it('cuenta por usuario e IP, rechaza al agotar el cupo y falla cerrado si el almacenamiento falla', async () => {
    const e = await make();
    const deps = e.deps;
    await recordChipAttempt(deps, { userId: ANDRES, ip: '9.9.9.9', trustProxyHops: 1, scope: 'CHIP_MULTIPART' });
    await recordChipAttempt(deps, { userId: ANDRES, ip: '', count: 2 });
    expect((await e.run((r) => r.ipRateEvents.countSince('CHIP_MULTIPART', '*', '2000-01-01T00:00:00.000Z')))).toBe(0);
    await expect(recordChipAttempt(deps, { userId: ANDRES, count: 100_000 })).rejects.toMatchObject({ code: 'ERR-RATE-LIMITED' });
    const broken = { ...deps, uow: { ...deps.uow, runInTransaction: async () => { throw new Error('caído'); } } } as unknown as typeof deps;
    await expect(recordChipAttempt(broken, { userId: ANDRES })).rejects.toMatchObject({ code: 'ERR-RATE-LIMITED' });
    expect(await purgeIpRateEvents(broken)).toBe(0);
    expect(await purgeIpRateEvents(deps)).toBe(0);
  });
  it('un microchipId inválido no cuenta; uno válido consume un intento con el contexto de red', async () => {
    const e = await make();
    await countChipAttempt(e.deps, MARIA, { microchipId: 'abc' });
    await countChipAttempt(e.deps, MARIA, 'texto');
    await countChipAttempt(e.deps, MARIA, { microchipId: '985112345678901' }, { ip: '8.8.8.8', trustProxyHops: 1 });
    const counted = await e.run((r) => r.ipRateEvents.countSince('CHIP_LOOKUP', '*', '2000-01-01T00:00:00.000Z'));
    expect(counted).toBe(1);
  });
});

describe('ownership-notifications: avisos que no se emiten', () => {
  const row = (over: Partial<OwnerRequestRecord>): OwnerRequestRecord =>
    ({ id: 'e0000000-0000-4000-8000-000000000001', action: 'TRANSFER_PRINCIPAL', petId: PET, requesterUserId: CARLOS, targetUserId: MARIA, status: 'PENDING', approverSet: [ANDRES], approvals: [], ...over }) as unknown as OwnerRequestRecord;
  it('sin destinatario, sin mascota o con acción que no corresponde no se persiste ningún aviso', async () => {
    const e = await make();
    const count = (): Promise<number> => e.run(async (r) => (await r.notifications.listAll()).length);
    await e.run(async (r) => {
      await notifyCoOwnerInvited(e.deps, r, { id: 'x', userId: null, invitedByUserId: ANDRES }, NOW);
      await notifyHouseholdInvited(e.deps, r, { invitationId: 'x', inviteeUserId: null, invitedByUserId: ANDRES }, NOW);
      await notifyOwnerRequestPending(e.deps, r, row({ petId: null }), NOW);
      await notifyOwnerRequestPending(e.deps, r, row({ status: 'APPROVED' }), NOW);
      await notifyOwnerRequestPending(e.deps, r, row({ action: 'CLAIM_CO_OWNERSHIP' }), NOW);
      await notifyOwnerRequestPending(e.deps, r, row({ petId: GONE }), NOW);
      await notifyDisputeOpened(e.deps, r, { id: 'x', petId: null, requesterUserId: CARLOS }, NOW);
      await notifyDisputeOpened(e.deps, r, { id: 'x', petId: GONE, requesterUserId: CARLOS }, NOW);
      await notifyAbsenceAgainstMe(e.deps, r, { id: 'x', petId: null, targetUserId: MARIA, requesterUserId: CARLOS }, NOW);
      await notifyAbsenceAgainstMe(e.deps, r, { id: 'x', petId: PET, targetUserId: null, requesterUserId: CARLOS }, NOW);
      await notifyAbsenceAgainstMe(e.deps, r, { id: 'x', petId: GONE, targetUserId: MARIA, requesterUserId: CARLOS }, NOW);
      await notifyPromoted(e.deps, r, { petId: GONE, userId: MARIA, sourceId: 'x', actorUserId: null, acknowledgeable: false }, NOW);
      expect(await emitChipClaimReceived(e.deps, r, GONE, NOW)).toBe(0);
    });
    expect(await count()).toBe(0);
  });
  it('una solicitud sin solicitante se avisa sin etiqueta de actor', async () => {
    const e = await make();
    await e.run((r) => notifyOwnerRequestPending(e.deps, r, row({ requesterUserId: null }), NOW));
    const stored = await e.run((r) => r.notifications.listAll());
    expect(stored.map((n) => n.type)).toEqual(['OWNER_REQUEST_PENDING']);
    expect(stored[0]!.params).toEqual({ petName: 'Argos' });
  });
});
