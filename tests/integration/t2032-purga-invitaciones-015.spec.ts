import { afterEach, describe, expect, it } from 'vitest';
import { purgeOwnershipData } from '../../src/application/use-cases/maintenance-use-cases.ts';
import type { OwnerRequestRecord, PetCoOwnerRecord } from '../../src/application/ports/co-ownership.port.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, LUCIA, MARIA, PET, allRequestRows, coOwnerRows, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { unresolvedPort, type UnresolvedRow } from '../fixtures/invitations-sent-015.ts';

/**
 * T2032 (12) (015, Bloque C, GH #88; C3 = A, M-2, R-1) pruebas ROJAS de la purga uniforme de 30 días dentro de `purgeOwnershipData` sobre memoria, SQLite y PostgreSQL
 * (se OMITE sin `TEST_DATABASE_URL`). Clave única `min(expires_at, cancelled_at)`: día 29 se conserva y día 31 se borra en filas no resueltas Y en `pet_co_owners`
 * `DECLINED`/`CANCELLED`/`EXPIRED`; caso R-1: una `INVITED` vencida y NUNCA tocada (estado almacenado `INVITED`) se purga a los 30 d y no sobrevive a 90 d. `LEFT`/`PROMOTED`/`ENDED`
 * siguen a 90 d; no se toca `owner_requests` ni otras tablas; idempotente. Rojas: hoy la purga usa 90 días y filtra por estado almacenado, y la tabla no existe (T2033).
 *
 * @implements NFR-015-002, REQ-INV15-002, INV-INV15-001, EDGE-015-056; SC-015-012
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const DAY = 86_400_000;
const T0 = '2026-03-01T00:00:00.000Z';
const at = (days: number): string => new Date(Date.parse(T0) + days * DAY).toISOString();
const ID = (n: number): string => `92000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Fila de `pet_co_owners`: la clave de purga `min(expires_at, cancelled_at)` es `T0` en todas (cancelación = `left_at`). */
const row = (id: string, userId: string, status: PetCoOwnerRecord['status'], over: Partial<PetCoOwnerRecord> = {}): PetCoOwnerRecord => ({
  id, petId: PET, userId, userPseudonym: null, status, invitedByUserId: ANDRES, invitedAt: at(-7), expiresAt: T0, joinedAt: null, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1, ...over,
});
const unresolved = (id: string, over: Partial<UnresolvedRow> = {}): UnresolvedRow => ({ id, petId: PET, inviterUserId: ANDRES, usernameTyped: `zz.tipeado.${id.slice(-2)}`, createdAt: at(-7), expiresAt: T0, cancelledAt: null, ...over });
const request = (id: string): OwnerRequestRecord => ({
  id, action: 'DELETE_PET', petId: PET, petVersion: 1, requesterUserId: ANDRES, requesterPseudonym: null, targetUserId: null, targetUsernameSealed: null, targetResponse: null, triggerRequestIds: null,
  status: 'REJECTED', approverSet: [MARIA], approvals: [], rejectedBy: MARIA, rejectedByPseudonym: null, message: null, createdAt: at(-7), expiresAt: T0, decidedAt: T0, staleReason: null, disputeReason: null,
  chipLast4: null, chipHmac: null, frozenUntil: null, freezeExtendedAt: null, slaDueAt: null, escalatedAt: null, resolvedAt: null, resolution: null, mootReason: null, resolvedByUserId: null, secondApproverUserId: null,
  executesAfter: null, version: 1,
});

async function seedCoOwners(e: Engine012): Promise<void> {
  await e.run(async (r) => {
    await r.coOwners.insert(row(ID(1), MARIA, 'DECLINED', { expiresAt: at(7), leftAt: T0 }));
    await r.coOwners.insert(row(ID(2), CARLOS, 'CANCELLED', { expiresAt: at(7), leftAt: T0 }));
    await r.coOwners.insert(row(ID(3), MARIA, 'EXPIRED'));
    await r.coOwners.insert(row(ID(4), LUCIA, 'INVITED')); // R-1: vencida, nunca tocada, estado almacenado INVITED
    await r.coOwners.insert(row(ID(5), CARLOS, 'LEFT', { joinedAt: at(-30), leftAt: T0 }));
  });
}

async function seed(e: Engine012): Promise<void> {
  await e.run(async (r) => {
    // Con clave T0: DECLINED/CANCELLED se cancelan en T0 (left_at) con expires_at posterior; EXPIRED materializada e INVITED vencida (R-1) caducan en T0.
    await r.coOwners.insert(row(ID(1), MARIA, 'DECLINED', { expiresAt: at(7), leftAt: T0 }));
    await r.coOwners.insert(row(ID(2), CARLOS, 'CANCELLED', { expiresAt: at(7), leftAt: T0 }));
    await r.coOwners.insert(row(ID(3), MARIA, 'EXPIRED'));
    await r.coOwners.insert(row(ID(4), LUCIA, 'INVITED')); // R-1: vencida, nunca tocada, estado almacenado INVITED
    await r.coOwners.insert(row(ID(5), CARLOS, 'LEFT', { joinedAt: at(-30), leftAt: T0 }));
    await r.coOwners.insert(row(ID(6), MARIA, 'PROMOTED', { joinedAt: at(-30), leftAt: T0, promotionKind: 'AUTO' }));
    await r.coOwners.insert(row(ID(7), CARLOS, 'ENDED', { joinedAt: at(-30), leftAt: T0 }));
    await unresolvedPort(r).insert(unresolved(ID(21))); // vencida en T0
    await unresolvedPort(r).insert(unresolved(ID(22), { expiresAt: at(7), cancelledAt: T0 })); // cancelada en T0 (la clave es min)
    await unresolvedPort(r).insert(unresolved(ID(23), { expiresAt: at(40) })); // viva hasta el día 40: sobrevive al día 31
    await r.ownerRequests.insert(request(ID(51)));
  });
}
const coIds = async (e: Engine012) => (await coOwnerRows(e, PET)).map((c) => c['id'] as string).sort();
const unresolvedIds = (e: Engine012) => e.run(async (r) => (await unresolvedPort(r).listAll()).map((u) => u.id).sort());

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2032 (12) purga uniforme de 30 días (${factory.name})`, { timeout: 60_000 }, () => {
    it('[C3][M-2] el día 29 NO se borra nada (ni filas no resueltas ni DECLINED/CANCELLED/EXPIRED ni la INVITED vencida de R-1)', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(29));
      await purgeOwnershipData(engine.deps);
      expect(await coIds(engine)).toEqual([1, 2, 3, 4, 5, 6, 7].map(ID).sort());
      expect(await unresolvedIds(engine)).toEqual([21, 22, 23].map(ID));
    });

    it('[C3][M-2][R-1] el día 31 se borran DECLINED, CANCELLED, EXPIRED y la INVITED vencida nunca tocada, y las dos filas no resueltas vencidas/canceladas; LEFT, PROMOTED, ENDED y la fila viva se conservan', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(31));
      await purgeOwnershipData(engine.deps);
      expect(await coIds(engine)).toEqual([5, 6, 7].map(ID).sort()); // 90 días: siguen
      expect(await unresolvedIds(engine)).toEqual([ID(23)]); // la que vence el día 40 sigue viva
    });

    it('[R-1] la INVITED vencida que nadie tocó no sobrevive a 90 días aunque su estado almacenado siga INVITED, y LEFT/PROMOTED/ENDED salen a los 90 (día 91)', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(31));
      await purgeOwnershipData(engine.deps);
      expect((await coOwnerRows(engine, PET)).some((c) => c['id'] === ID(4))).toBe(false);
      engine.setNow(at(89));
      await purgeOwnershipData(engine.deps);
      expect(await coIds(engine)).toEqual([5, 6, 7].map(ID).sort()); // día 89 todavía
      engine.setNow(at(91));
      await purgeOwnershipData(engine.deps);
      expect(await coIds(engine)).toEqual([]);
    });

    it('[C3] la purga es idempotente, cuenta lo borrado, y no toca owner_requests ni otras tablas', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(31));
      const first = await purgeOwnershipData(engine.deps);
      const second = await purgeOwnershipData(engine.deps);
      expect([first.coOwnersPurged, second.coOwnersPurged]).toEqual([4, 0]);
      expect((await allRequestRows(engine)).map((r) => r['id'])).toEqual([ID(51)]); // 31 < 90 días: la solicitud terminal sigue
      expect(await unresolvedIds(engine)).toEqual([ID(23)]);
    });

    it('[C3][M-2][R-1] solo con pet_co_owners (sin la tabla nueva): día 29 se conserva todo; día 31 se borran DECLINED, CANCELLED, EXPIRED e INVITED vencida nunca tocada; LEFT sigue a 90 días', async () => {
      engine = await factory.make();
      await seedCoOwners(engine);
      engine.setNow(at(29));
      await purgeOwnershipData(engine.deps);
      expect(await coIds(engine)).toEqual([1, 2, 3, 4, 5].map(ID));
      engine.setNow(at(31));
      expect((await purgeOwnershipData(engine.deps)).coOwnersPurged).toBe(4);
      expect(await coIds(engine)).toEqual([ID(5)]);
      engine.setNow(at(91));
      await purgeOwnershipData(engine.deps);
      expect(await coIds(engine)).toEqual([]);
    });

    it('[C3] la clave es min(expires_at, cancelled_at): una fila no resuelta cancelada hace 31 días se borra aunque su vencimiento sea futuro', async () => {
      engine = await factory.make();
      await engine.run(async (r) => unresolvedPort(r).insert(unresolved(ID(30), { expiresAt: at(60), cancelledAt: T0 })));
      engine.setNow(at(29));
      await purgeOwnershipData(engine.deps);
      expect(await unresolvedIds(engine)).toEqual([ID(30)]);
      engine.setNow(at(31));
      await purgeOwnershipData(engine.deps);
      expect(await unresolvedIds(engine)).toEqual([]);
    });
  });
}
