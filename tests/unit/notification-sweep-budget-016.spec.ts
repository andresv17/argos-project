import { describe, expect, it } from 'vitest';
import { runNotificationSweep } from '../../src/application/use-cases/notification-sweep.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { NOTIFICATION_SWEEP_STEP_BUDGET_MS } from '../../src/domain/platform/feature-016-limits.ts';

/**
 * T2286 (016, decisión de Neo b = A): el presupuesto por paso del barrido no supera `statement_timeout` (10 s) y se respeta ENTRE lotes
 * (medido con el reloj inyectado: agotado, el paso termina y sigue en la próxima pasada).
 */
const STATEMENT_TIMEOUT_MS = 10_000;

/** Cuenta las UoW (lotes) del barrido con un reloj que avanza `tickMs` en cada lectura; el trabajo del lote no se ejecuta. */
async function batchesWithTick(tickMs: number): Promise<number> {
  let nowMs = Date.parse('2026-11-30T12:00:00.000Z');
  let batches = 0;
  const deps = {
    clock: {
      nowIsoTimestamp: (): string => {
        const iso = new Date(nowMs).toISOString();
        nowMs += tickMs;
        return iso;
      },
      todayIsoDate: (): string => '2026-11-30',
    },
    uow: {
      runInTransaction: async (): Promise<number> => {
        batches += 1;
        return 0;
      },
    },
  } as unknown as ApplicationDeps;
  await runNotificationSweep(deps);
  return batches;
}

describe('barrido de notificaciones 016: presupuesto por paso', () => {
  it('el presupuesto por paso no supera statement_timeout (10 s)', () => {
    expect(NOTIFICATION_SWEEP_STEP_BUDGET_MS).toBeLessThanOrEqual(STATEMENT_TIMEOUT_MS);
    expect(NOTIFICATION_SWEEP_STEP_BUDGET_MS).toBeGreaterThan(0);
  });

  it('con reloj lento (cada lectura = presupuesto) los pasos paginados no abren lotes; con reloj rápido sí', async () => {
    const fast = await batchesWithTick(0);
    const atBudget = await batchesWithTick(NOTIFICATION_SWEEP_STEP_BUDGET_MS);
    const exhausted = await batchesWithTick(1_000_000);
    expect(fast).toBeGreaterThan(exhausted);
    expect(atBudget).toBe(exhausted);
  });

  it('un reloj que avanza 10 s por lectura agota el presupuesto entre lotes (con 20 s habría abierto más lotes)', async () => {
    expect(await batchesWithTick(STATEMENT_TIMEOUT_MS)).toBe(await batchesWithTick(1_000_000));
  });
});
