import { afterEach, describe, expect, it } from 'vitest';
import { createPostgresConcurrentEngine, createSqliteConcurrentEngine, TEST_DATABASE_URL, type ConcurrentEngine } from '../fixtures/concurrent-engines.ts';

const HAS_POSTGRES_TEST_DB = TEST_DATABASE_URL !== undefined && TEST_DATABASE_URL !== '';

/**
 * T2565 (Feature 018, Bloque B, #30; `/sentinels` + `/keymaker`): concurrencia de la cuota de generación de escenas.
 *
 * Alcance real de esta prueba: el puerto atómico `sceneEmailQuota.consume` (incremento condicionado al máximo) que
 * `RunSceneGenerationUseCase` usa al reservar cada generación (src/application/use-cases/scene-run-use-case.ts:281).
 * Se ejecuta con 10 llamadas simultáneas, cada una en su propia transacción, contra PostgreSQL 17 real (esquema
 * temporal aislado en la base de pruebas) y contra SQLite de archivo. NO cubre el flujo completo de `generate` con
 * proveedor (eso requiere arnés de escena); queda documentado como cobertura parcial en el acta.
 *
 * Sin `TEST_DATABASE_URL` la variante PostgreSQL se OMITE (nunca cuenta como verde). El caso SQLite siempre corre.
 *
 * @implements REQ-SEC18-006, EDGE-018-010, EDGE-018-006
 */

const WINDOW = '2026-12';
const NOW = '2026-12-02T14:00:00.000Z';
/** Clave de cuota: 64 hex minúsculas (SCENE_QUOTA_KEY_PATTERN, scene-quota-key.ts:9). */
const EMAIL_KEY = 'b1'.repeat(32);
const MAX = 3;
const CONCURRENT = 10;

let engine: ConcurrentEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

async function reserveConcurrently(eng: ConcurrentEngine, emailKey: string): Promise<boolean[]> {
  return Promise.all(
    Array.from({ length: CONCURRENT }, () =>
      eng.uowA.runInTransaction((r) => r.sceneEmailQuota.consume({ emailKey, windowKey: WINDOW, max: MAX, now: NOW })),
    ),
  );
}

const engines = [
  { name: 'SQLite (archivo)', enabled: true, make: () => createSqliteConcurrentEngine() },
  { name: 'PostgreSQL 17', enabled: HAS_POSTGRES_TEST_DB, make: () => createPostgresConcurrentEngine() },
];

for (const factory of engines) {
  describe.skipIf(!factory.enabled)(`T2565 cuota de escenas concurrente (${factory.name})`, { timeout: 90_000 }, () => {
    it(`[EDGE-018-010] ${CONCURRENT} reservas simultáneas con cupo ${MAX} → exactamente ${MAX} aceptadas`, async () => {
      engine = await factory.make();
      const results = await reserveConcurrently(engine, EMAIL_KEY);
      expect(results.filter((ok) => ok === true)).toHaveLength(MAX);
      expect(results.filter((ok) => ok === false)).toHaveLength(CONCURRENT - MAX);
    });

    it('[EDGE-018-006] tras agotar el cupo, una reserva adicional en serie se rechaza (sin sobreconteo)', async () => {
      engine = await factory.make();
      await reserveConcurrently(engine, EMAIL_KEY);
      const extra = await engine.uowA.runInTransaction((r) => r.sceneEmailQuota.consume({ emailKey: EMAIL_KEY, windowKey: WINDOW, max: MAX, now: NOW }));
      expect(extra).toBe(false);
    });
  });
}
