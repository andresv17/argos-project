import { afterEach, describe, expect, it } from 'vitest';
import { HAS_POSTGRES } from '../fixtures/co-ownership-012.ts';
import { createPostgresConcurrentEngine, type ConcurrentEngine } from '../fixtures/concurrent-engines.ts';
import { PID_24, PID_24_B } from '../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBA DE CARRERA EDGE-015-051, TRI-F-19, RD-18; `/keymaker`): `EXECUTE_SOLO` frente a la activación del segundo administrador con DOS conexiones a PostgreSQL 17 (dos sesiones del pool,
 * `SELECT ... FOR UPDATE` del bloqueo de gobernanza común). El invariante cruzado `dual` / `solo_state` vive solo en dominio (RD-18, sin CHECK entre columnas), por eso esta prueba es la única que lo protege contra la carrera.
 * PENDIENTE DE CI: se OMITE sin `TEST_DATABASE_URL` (`describe.skipIf`, sin `it.todo`); en el entorno local sin servidor no se ejecuta y el arnés de seeding por SQL crudo queda sin verificar contra un motor real.
 * Contrato supuesto de T2077 (módulo `src/application/use-cases/admin-governance-use-cases.ts`, ausente hoy): `executeSoloArbitration(deps, actor, disputeId, { expectedVersion })` y
 * `setAdministratorPersonId(deps, actor, adminId, { personId, reason })`; ambos reciben la autoridad ya resuelta (el step-up vive en la capa HTTP) y lanzan `DomainError` con código del catálogo.
 * Invariante exigido (equivale a ALGÚN orden serial, nunca ambos efectos): o gana EXECUTE_SOLO (la disputa queda RESOLVED y la activación del segundo no deshace el efecto) o gana la activación (EXECUTE_SOLO es
 * ERR-ADM15-SOLO-NOT-AVAILABLE y la disputa sigue UNDER_REVIEW y sin resolved_at).
 *
 * @implements REQ-ADM15-003, INV-ADM15-003, EDGE-015-051, TRI-F-19, TRI-F-14, RD-18, NFR-015-002
 * Cubre SC-015-041, SC-015-045
 */
let engine: ConcurrentEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

interface GovernanceModule {
  executeSoloArbitration(deps: unknown, actor: { adminId: string }, disputeId: string, input: { expectedVersion: number }): Promise<unknown>;
  setAdministratorPersonId(deps: unknown, actor: { adminId: string }, adminId: string, input: { personId: string; reason?: string | null }): Promise<unknown>;
}
const USE_CASES = 'admin-governance-use-cases';
/** Import dinámico por nombre: el módulo lo crea T2077; `tsc` no lo resuelve (tipos locales). */
const loadUseCases = async (): Promise<GovernanceModule> => (await import(/* @vite-ignore */ `../../src/application/use-cases/${USE_CASES}.ts`)) as GovernanceModule;
const codeOf = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work;
    return 'OK';
  } catch (error) {
    return (error as { code?: string }).code ?? `SIN-CODIGO:${String(error)}`;
  }
};

describe.skipIf(!HAS_POSTGRES)('T2073 EDGE-015-051 carrera EXECUTE_SOLO || activación del segundo administrador (PostgreSQL, dos conexiones; pendiente de CI sin servidor)', { timeout: 90_000 }, () => {
  const ROOT = '71000000-0000-4000-8000-000000000001';
  const SECOND = '71000000-0000-4000-8000-000000000002';
  const ENABLED = '2026-11-20T10:00:00.000Z'; // más de 120 h antes de NOW: la ventana ya se cumplió

  /** Siembra por SQL crudo del motor: dos identidades de admin (el raíz con person_id; el segundo sin él) y una disputa CHIP_APPROPRIATION habilitada en vía solitaria con la ventana cumplida. */
  async function seed(e: ConcurrentEngine): Promise<{ disputeId: string; version: number }> {
    const disputeId = '72000000-0000-4000-8000-000000000001';
    await e.uowA.runInTransaction(async (r) => {
      const raw = (r as unknown as { rawQuery?: (sql: string, params: unknown[]) => Promise<unknown> }).rawQuery;
      expect(typeof raw, 'el repositorio expone una vía SQL cruda para sembrar (arnés de T2077)').toBe('function');
      await raw!(`INSERT INTO admin_identities (admin_id, provider, provider_subject, email, created_at, person_id) VALUES ($1, 'GOOGLE', 'sub-race-1', 'race.1@example.test', $2, $3), ($4, 'GOOGLE', 'sub-race-2', 'race.2@example.test', $2, NULL)`, [ROOT, ENABLED, PID_24, SECOND]);
      await raw!(
        `INSERT INTO owner_requests (id, action, pet_id, pet_version, requester_user_id, status, created_at, expires_at, dispute_reason, chip_hmac, chip_last4, frozen_until, version, solo_state, solo_outcome, solo_enabled_at, solo_executes_after, solo_enabled_by_admin_id, solo_enable_count)
         SELECT $1, 'CHIP_DISPUTE', p.id, 1, u.id, 'UNDER_REVIEW', $2, $3, 'CHIP_APPROPRIATION', 'hmac-race', '8901', $3, 1, 'SOLO_ENABLED', 'REJECT', $2, $4, $5, 1 FROM pets p, users u LIMIT 1`,
        [disputeId, ENABLED, '2027-02-01T00:00:00.000Z', '2026-11-25T10:00:00.000Z', ROOT],
      );
    });
    return { disputeId, version: 1 };
  }

  it('[EDGE-015-051][TRI-F-19] cualquiera que gane, el resultado equivale a un orden serial y NUNCA se aplican ambos efectos', async () => {
    const uc = await loadUseCases();
    engine = await createPostgresConcurrentEngine();
    const { disputeId, version } = await seed(engine);
    const depsA = engine.depsA();
    const [execution, activation] = await Promise.all([
      codeOf(uc.executeSoloArbitration(depsA, { adminId: ROOT }, disputeId, { expectedVersion: version })),
      engine.asClientB((depsB) => codeOf(uc.setAdministratorPersonId(depsB, { adminId: ROOT }, SECOND, { personId: PID_24_B }))).result,
    ]);
    const state = await engine.uowA.runInTransaction(async (r) => {
      const found = await r.ownerRequests.findById(disputeId);
      return { status: found?.status ?? null, resolvedAt: found?.resolvedAt ?? null };
    });
    expect(activation).toBe('OK');
    if (execution === 'OK') {
      expect(state.status).toBe('RESOLVED');
      expect(state.resolvedAt).not.toBe(null);
    } else {
      expect(execution).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
      expect(state).toEqual({ status: 'UNDER_REVIEW', resolvedAt: null });
    }
  });

  it('[RD-18][TRI-F-14] dos EXECUTE_SOLO simultáneos de la misma disputa: exactamente uno aplica el desenlace y el otro es ERR-ADM15-SOLO-NOT-AVAILABLE', async () => {
    const uc = await loadUseCases();
    engine = await createPostgresConcurrentEngine();
    const { disputeId, version } = await seed(engine);
    const [first, second] = await Promise.all([
      codeOf(uc.executeSoloArbitration(engine.depsA(), { adminId: ROOT }, disputeId, { expectedVersion: version })),
      engine.asClientB((depsB) => codeOf(uc.executeSoloArbitration(depsB, { adminId: ROOT }, disputeId, { expectedVersion: version }))).result,
    ]);
    expect([first, second].sort()).toEqual(['ERR-ADM15-SOLO-NOT-AVAILABLE', 'OK']);
  });
});
