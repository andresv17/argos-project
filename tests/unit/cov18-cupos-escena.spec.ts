import { afterEach, describe, expect, it } from 'vitest';
import { GetSceneAllowancesUseCase } from '../../src/application/use-cases/scene-allowances-use-case.ts';
import { quotaWindowOf } from '../../src/domain/scene/quota-window.ts';
import { SCENE_GLOBAL_QUOTA_USED_PREFIX } from '../../src/domain/scene/provider-parameters.ts';
import { ANDRES, ENGINE_FACTORIES, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de scene-allowances-use-case (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): cupos propios sin composición de escena, cupo de plataforma legible o ilegible.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const NOW = '2026-11-26T10:00:00.000Z';

describe('cupos de escena del usuario', () => {
  it('sin composición de escena usa la semilla y el desfase de Bogotá; el conteo de plataforma resta lo usado y una fila ilegible lo omite', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    const e = engine;
    e.setNow(NOW);
    const { scene: _scene, ...deps } = e.deps;
    const use = new GetSceneAllowancesUseCase(deps);
    await expect(use.execute(ANDRES, 'no-uuid')).rejects.toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', field: 'sceneId' });
    const base = await use.execute(ANDRES, undefined);
    expect(base.platformQuota).toMatchObject({ windowType: 'CALENDAR', windowKey: '2026-11' });
    expect(base.platformQuota!.remaining).toBe(base.platformQuota!.max);
    expect(base.userQuota).toMatchObject({ windowType: 'CALENDAR' });
    expect(base.antiAbuse).toMatchObject({ failedForScene: null, closedWithoutCallForScene: null, cooldownSecondsRemaining: 0 });
    const key = `${SCENE_GLOBAL_QUOTA_USED_PREFIX}${quotaWindowOf('2026-11-26')}`;
    await e.run((r) => r.adminParameters.compareAndSet(key, 'uso', { value: '3', updatedAt: NOW }, null));
    const used = await use.execute(ANDRES, undefined);
    expect(used.platformQuota!.remaining).toBe(used.platformQuota!.max - 3);
    const row = await e.run((r) => r.adminParameters.find(key));
    await e.run((r) => r.adminParameters.compareAndSet(key, 'uso', { value: 'ilegible', updatedAt: NOW }, row));
    expect((await use.execute(ANDRES, undefined)).platformQuota).toBeNull();
  });
});
