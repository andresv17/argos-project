import { afterEach, describe, expect, it } from 'vitest';
import { bootGov, type Gov } from '../fixtures/admin-governance-015.ts';
import { ANDRES } from '../fixtures/application-harness.ts';

/**
 * T2416 servidor, escena PROPIA (Feature 017, Bloque A2; `/keymaker`): con `sceneId` de una escena del propio usuario, `getSceneAllowances` agrega los contadores por escena (fallos y cerrados, ventana
 * movil de 24 h, sin `windowKey`) y el enfriamiento; un sceneId mal formado es 422. Complementa `t2406` (escena ajena e inexistente = mismo 404).
 *
 * @implements REQ-BUG17-011, INV-BUG17-007
 * Cubre SC-017-018
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});
const OWN_SCENE = 'c2000000-0000-4000-8000-0000000000c3';
type Window = { max: number; remaining: number; windowType: string; windowKey: string | null; resetsAt: string | null };
type Body = { antiAbuse: { attemptsPerDay: Window; failedForScene: Window | null; closedWithoutCallForScene: Window | null; cooldownSecondsRemaining: number } };

describe('T2416 getSceneAllowances con sceneId propio', () => {
  it('[SC-017-018] escena propia sin intentos: fallos 10/10 y cerrados 20/20 en ventana movil (windowKey null, resetsAt null), enfriamiento 0', async () => {
    g = await bootGov();
    g.api.db
      .prepare('INSERT INTO home_scenes (id, household_id, owner_user_id, consumed_generations, quota_window, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(OWN_SCENE, null, ANDRES, 0, '2026-11', '2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z');
    const r = await g.call(g.andres, 'GET', `/api/scene/allowances?sceneId=${OWN_SCENE}`);
    expect(r.status).toBe(200);
    const { antiAbuse } = r.json as Body;
    expect(antiAbuse.failedForScene).toEqual({ max: 10, remaining: 10, windowType: 'ROLLING_24H', windowKey: null, resetsAt: null });
    expect(antiAbuse.closedWithoutCallForScene).toEqual({ max: 20, remaining: 20, windowType: 'ROLLING_24H', windowKey: null, resetsAt: null });
    expect(antiAbuse.attemptsPerDay).toEqual({ max: 15, remaining: 15, windowType: 'ROLLING_24H', windowKey: null, resetsAt: null });
    expect(antiAbuse.cooldownSecondsRemaining).toBe(0);
  });

  it('[SC-017-018] un sceneId que no es UUID es 422 ERR-SCHEMA-VALIDATION-FAILED y no revela nada', async () => {
    g = await bootGov();
    const r = await g.call(g.andres, 'GET', '/api/scene/allowances?sceneId=no-es-uuid');
    expect({ status: r.status, code: (r.json as { code?: string }).code }).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
  });
});
