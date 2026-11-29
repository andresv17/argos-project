import { afterEach, describe, expect, it } from 'vitest';
import type { OwnerRequestRecord } from '../../src/application/ports/co-ownership.port.ts';
import type { PlatformParameterPort } from '../../src/application/ports/platform-parameter.port.ts';
import { OpenAbsenceDisputeUseCase } from '../../src/application/use-cases/absence-dispute-use-cases.ts';
import { ANDRES, ENGINE_FACTORIES, MARIA, PET, allRequestRows, codeOf, makeCoOwners, unshare, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { ABSENCE_KEY } from '../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBAS ROJAS hasta T2074; `/keymaker`): el parámetro `care.absence_min_inactive_days` RIGE de inmediato en la apertura de la disputa por ausencia (`OpenAbsenceDisputeUseCase` inyecta el
 * valor a `evaluateAbsenceTrigger`) y una disputa ya abierta conserva su disparador SELLADO (REQ-ADM15-001, TRI-F-33, ADR-015-08). El puerto de parámetros se sustituye por un doble que responde por CLAVE (contrato supuesto:
 * el caso de uso lee `platformParameters.getInt('care.absence_min_inactive_days')`; sin el puerto o sin la clave rige el defecto). Memoria y SQLite siempre; PostgreSQL se omite sin `TEST_DATABASE_URL`.
 * Rojas: hoy el caso de uso usa siempre la constante 14 y NO consulta el parámetro.
 *
 * @implements REQ-ADM15-001, INV-ADM15-001, TRI-F-32, TRI-F-33, ADR-015-08
 * Cubre SC-015-031, SC-015-032
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const DAY = 86_400_000;
const B = '2027-01-01T00:00:00.000Z';
const at = (days: number): string => new Date(Date.parse(B) + days * DAY).toISOString();
const NOW = at(30);
const ID = (n: number): string => `93000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TOKEN = 'sesion-del-target-015';

const expired = (id: string, over: Partial<OwnerRequestRecord> = {}): OwnerRequestRecord => ({
  id, action: 'INVITE_CO_OWNER', petId: PET, petVersion: 1, requesterUserId: ANDRES, requesterPseudonym: null, targetUserId: null, targetUsernameSealed: null, targetResponse: null, triggerRequestIds: null,
  status: 'EXPIRED', approverSet: [MARIA], approvals: [], rejectedBy: null, rejectedByPseudonym: null, message: null, createdAt: B, expiresAt: at(7), decidedAt: at(7), staleReason: null, disputeReason: null,
  chipLast4: null, chipHmac: null, frozenUntil: null, freezeExtendedAt: null, slaDueAt: null, escalatedAt: null, resolvedAt: null, resolution: null, mootReason: null, resolvedByUserId: null, secondApproverUserId: null,
  executesAfter: null, version: 1, ...over,
});

/**
 * Dos solicitudes secuenciales vencidas por TTL (la más antigua en `B`, el reloj en `B + 30 días`); la última sesión de MARIA fue `mariaActiveDaysAgo` días antes de `NOW`. Con la solicitud más antigua a 30 días,
 * la condición de inactividad que decide es `min(30 días, N)`: con N = 14 y N = 30 basta una sesión anterior a la primera solicitud; con N = 180 exige inactividad desde hace 180 días.
 */
async function scenario(e: Engine012, mariaLastActiveDaysAgo: number, firstDay = 0): Promise<void> {
  await unshare(e.deps);
  await makeCoOwners(e, [MARIA]);
  await e.run(async (r) => {
    await r.ownerRequests.insert(expired(ID(1), { createdAt: at(firstDay), expiresAt: at(firstDay + 7), decidedAt: at(firstDay + 7) }));
    await r.ownerRequests.insert(expired(ID(2), { action: 'TRANSFER_PRINCIPAL', createdAt: at(firstDay + 7), expiresAt: at(firstDay + 14), decidedAt: at(firstDay + 14) }));
    const stamp = new Date(Date.parse(NOW) - mariaLastActiveDaysAgo * DAY).toISOString();
    await r.sessions.save(TOKEN, { userId: MARIA, createdAt: stamp, lastActivityAt: stamp, revokedAt: null });
  });
  e.setNow(NOW);
}
/** Doble del puerto de parámetros que responde por CLAVE (los demás parámetros devuelven el defecto del código). */
const paramPort = (value: number): PlatformParameterPort => ({ getInt: async (key: string) => (key === ABSENCE_KEY ? value : 10) }) as unknown as PlatformParameterPort;
const open = (e: Engine012, value: number) => new OpenAbsenceDisputeUseCase({ ...e.deps, platformParameters: paramPort(value) }).execute(ANDRES, PET, { targetUserId: MARIA, disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING' });
const disputes = async (e: Engine012) => (await allRequestRows(e)).filter((r) => r['action'] === 'CHIP_DISPUTE');

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2073 care.absence_min_inactive_days rige de inmediato (${factory.name})`, { timeout: 60_000 }, () => {
    it('[REQ-ADM15-001] con el parámetro en 14 (o 30) y la última sesión del target anterior a la primera solicitud, la disputa se abre', async () => {
      engine = await factory.make();
      await scenario(engine, 33); // última sesión: hace 33 días = ANTES de la primera solicitud (hace 30)
      expect(await codeOf(open(engine, 14))).toBe('OK');
      expect(await disputes(engine)).toHaveLength(1);
    });

    it('[REQ-ADM15-001][TRI-F-33] con el parámetro en 180, la MISMA situación (inactivo hace 33 días) NO cumple: ERR-CHP12-ABSENCE-NOT-ELIGIBLE y no se crea fila (el valor del parámetro rige sin reinicio)', async () => {
      engine = await factory.make();
      await scenario(engine, 33);
      expect(await codeOf(open(engine, 180))).toBe('ERR-CHP12-ABSENCE-NOT-ELIGIBLE');
      expect(await disputes(engine)).toEqual([]);
    });

    it('[REQ-ADM15-001] el borde es exacto: con N = 180 una inactividad de 180 días cumple y de 179 no', async () => {
      engine = await factory.make();
      await scenario(engine, 179);
      expect(await codeOf(open(engine, 180))).toBe('ERR-CHP12-ABSENCE-NOT-ELIGIBLE');
      await engine.dispose();
      engine = await factory.make();
      await scenario(engine, 180);
      expect(await codeOf(open(engine, 180))).toBe('OK');
    });

    it('[Q15-09 = A][REQ-ADM15-001] con el defecto 30 (fila ausente) la inactividad de 25 días, que antes (14) bastaba, ya NO abre la disputa: la solicitud más antigua nació hace 20 días', async () => {
      engine = await factory.make();
      await scenario(engine, 25, 10); // solicitudes en los días 10 y 17: la más antigua tiene 20 días
      expect(await codeOf(open(engine, 30))).toBe('ERR-CHP12-ABSENCE-NOT-ELIGIBLE');
      await engine.dispose();
      engine = await factory.make();
      await scenario(engine, 25, 10);
      expect(await codeOf(open(engine, 14))).toBe('OK');
    });

    it('[TRI-F-33] una disputa YA ABIERTA conserva su disparador sellado aunque el parámetro cambie después (no se reevalúa retroactivamente)', async () => {
      engine = await factory.make();
      await scenario(engine, 33);
      expect(await codeOf(open(engine, 14))).toBe('OK');
      const [sealed] = await disputes(engine);
      expect(sealed).toMatchObject({ status: 'UNDER_REVIEW', triggerRequestIds: [ID(1), ID(2)] });
      expect(await codeOf(open(engine, 180))).toBe('ERR-CHP12-ABSENCE-NOT-ELIGIBLE'); // ancla única: sigue sin duplicarse
      const [after] = await disputes(engine);
      expect(after).toEqual(sealed);
    });
  });
}
