import { afterEach, describe, expect, it } from 'vitest';
import { HAS_POSTGRES } from '../fixtures/co-ownership-012.ts';
import { createPostgresConcurrentEngine, type ConcurrentEngine } from '../fixtures/concurrent-engines.ts';
import { PID_24, PID_24_B } from '../fixtures/admin-governance-015.ts';
import { ExecuteSoloArbitrationUseCase } from '../../src/application/use-cases/admin-solo-arbitration-use-cases.ts';
import { SetAdministratorPersonIdUseCase, type GovernanceActor } from '../../src/application/use-cases/admin-governance-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBA DE CARRERA EDGE-015-051, TRI-F-19, RD-18; `/keymaker`): `EXECUTE_SOLO` frente a la activación del segundo administrador con DOS conexiones a PostgreSQL 17 (dos sesiones del pool,
 * `SELECT ... FOR UPDATE` del bloqueo de gobernanza común). El invariante cruzado `dual` / `solo_state` vive solo en dominio (RD-18, sin CHECK entre columnas), por eso esta prueba es la única que lo protege contra la carrera.
 * PENDIENTE DE CI: se OMITE sin `TEST_DATABASE_URL` (`describe.skipIf`, sin `it.todo`); en el entorno local sin servidor no se ejecuta y el arnés de seeding por SQL crudo queda sin verificar contra un motor real.
 * Casos de uso reales: `ExecuteSoloArbitrationUseCase` (`admin-solo-arbitration-use-cases.ts`) y `SetAdministratorPersonIdUseCase` (`admin-governance-use-cases.ts`), ambos `execute(actor, ...)` con la autoridad ya resuelta (el step-up vive en la capa HTTP); lanzan `DomainError` con código del catálogo.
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

/** Casos de uso reales (clases con `execute`): el actor es la raíz ya resuelta por la puerta única (el step-up vive en la capa HTTP). Adaptadores finos que conservan la forma `(deps, actor, ...)` de la prueba. */
const rootActor = (adminId: string): GovernanceActor => ({ adminId, role: 'SUPER_ADMIN', isRoot: true });
const uc = {
  executeSoloArbitration: (deps: ApplicationDeps, actor: { adminId: string }, disputeId: string, input: { expectedVersion: number }): Promise<unknown> => new ExecuteSoloArbitrationUseCase(deps).execute(rootActor(actor.adminId), disputeId, input),
  setAdministratorPersonId: (deps: ApplicationDeps, actor: { adminId: string }, adminId: string, input: { personId: string; reason?: string | null }): Promise<unknown> =>
    new SetAdministratorPersonIdUseCase(deps).execute(rootActor(actor.adminId), adminId, { personId: input.personId, reason: input.reason ?? null }),
};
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
  // Reloj del arnés (FixedClockAdapter por defecto de concurrent-engines.ts) = 2026-11-05T12:00Z. Las fechas sembradas van ANTES de ese instante (habilitada el 10-20, ventana de 120 h cumplida el 10-25) para que la ventana SOLO ya esté cumplida sin tocar producción ni el arnés.
  const ENABLED = '2026-10-20T10:00:00.000Z';
  const EXECUTES_AFTER = '2026-10-25T10:00:00.000Z';

  /** Siembra por SQL crudo del motor: dos identidades de admin (el raíz con person_id; el segundo sin él) y una disputa CHIP_APPROPRIATION habilitada en vía solitaria con la ventana cumplida. */
  async function seed(e: ConcurrentEngine): Promise<{ disputeId: string; version: number }> {
    const disputeId = '72000000-0000-4000-8000-000000000001';
    await e.raw!(`INSERT INTO admin_identities (admin_id, provider, provider_subject, email, created_at, person_id) VALUES ($1, 'GOOGLE', 'sub-race-1', 'race.1@example.test', $2, $3), ($4, 'GOOGLE', 'sub-race-2', 'race.2@example.test', $2, NULL)`, [ROOT, ENABLED, PID_24, SECOND]);
    // El segundo administrador solo es ACTIVO si tiene una fila `admin_delegates` ACTIVE cuyo correo y sujeto coinciden con su identidad (resolveAdminAccess); la raíz no necesita fila (ARGOS_ADMIN_EMAILS).
    await e.raw!(`INSERT INTO admin_delegates (admin_id, email, role, status, provider, provider_subject, anchored_at, created_by_admin_id, created_at, updated_at) VALUES ($1, 'race.2@example.test', 'OPERATOR', 'ACTIVE', 'GOOGLE', 'sub-race-2', $2, $3, $2, $2)`, [SECOND, ENABLED, ROOT]);
    await e.raw!(
      `INSERT INTO owner_requests (id, action, pet_id, pet_version, requester_user_id, status, created_at, expires_at, dispute_reason, chip_hmac, chip_last4, frozen_until, version, solo_state, solo_outcome, solo_enabled_at, solo_executes_after, solo_enabled_by_admin_id, solo_enable_count)
         SELECT $1, 'CHIP_DISPUTE', p.id, 1, u.id, 'UNDER_REVIEW', $2, $3, 'CHIP_APPROPRIATION', 'hmac-race', '8901', $3, 1, 'SOLO_ENABLED', 'REJECT', $2, $4, $5, 1 FROM pets p, users u LIMIT 1`,
        [disputeId, ENABLED, '2027-02-01T00:00:00.000Z', EXECUTES_AFTER, ROOT],
      );
    return { disputeId, version: 1 };
  }

  it('[EDGE-015-051][TRI-F-19] cualquiera que gane, el resultado equivale a un orden serial y NUNCA se aplican ambos efectos', async () => {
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
    engine = await createPostgresConcurrentEngine();
    const { disputeId, version } = await seed(engine);
    const [first, second] = await Promise.all([
      codeOf(uc.executeSoloArbitration(engine.depsA(), { adminId: ROOT }, disputeId, { expectedVersion: version })),
      engine.asClientB((depsB) => codeOf(uc.executeSoloArbitration(depsB, { adminId: ROOT }, disputeId, { expectedVersion: version }))).result,
    ]);
    expect([first, second].sort()).toEqual(['ERR-ADM15-SOLO-NOT-AVAILABLE', 'OK']);
  });
});
