import { describe, expect, it } from 'vitest';
import { RunSceneGenerationUseCase } from '../../src/application/use-cases/scene-run-use-case.ts';
import { RequestSceneGenerationUseCase, type SceneTarget } from '../../src/application/use-cases/scene-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { ANDRES, HOUSEHOLD, MARIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { ControlledStorage } from '../fixtures/media-harness.ts';
import { SEED_VALUES } from '../fixtures/scene-limits-a2-017.ts';
import { sceneFixture, withScene } from '../fixtures/scene-services-fixtures.ts';

/**
 * T2414 (Feature 017, Bloque A2): T2 de la publicacion con la cuota PROPIA del usuario que genero. Lo publicado por otro usuario de la escena no agota la cuota de este (INV-BUG17-007) y la propia, ya
 * agotada en T2, cierra el intento sin publicar (EDGE-ESC6-031: ventana y maximo fijados en T1).
 *
 * @implements REQ-BUG17-008, INV-BUG17-007, EDGE-017-015
 */
const HOUSE: SceneTarget = { kind: 'HOUSEHOLD', householdId: HOUSEHOLD.id };
const NOW = '2026-11-05T12:00:00.000Z';
const key = (n: number): string => `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function setup(limits: Record<string, number | string>) {
  const state = canonicalState();
  state.memberships = state.memberships.map((m) => (m.userId === MARIA && m.householdId === HOUSEHOLD.id ? { ...m, role: 'ADMIN' as const } : m));
  const h = createHarness(state);
  const fixture = sceneFixture({ limits: { ...SEED_VALUES, ...limits } });
  const storage = new ControlledStorage(() => new Date(NOW));
  const deps: ApplicationDeps = { ...withScene(h.deps, fixture), media: { storage, limits: { maxBytes: 10_485_760, maxBytesPerOwner: 1_073_741_824, maxConcurrentUploads: 4, signedUrlTtlSeconds: 300 } } };
  return { h, request: new RequestSceneGenerationUseCase(deps), run: new RunSceneGenerationUseCase(deps) };
}
const attemptsOf = (t: ReturnType<typeof setup>) => t.h.uow.snapshot().sceneAttempts ?? [];

describe('T2414 T2 con la cuota propia del usuario', () => {
  it('[INV-BUG17-007] ANDRES publica su unica generacion (cuota 1): la de MARIA, de la misma escena, tambien se publica en T2', async () => {
    const t = setup({ 'scene.user_quota.max': 1, 'scene.limit.cooldown_seconds': 0 });
    await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1));
    const first = attemptsOf(t)[0]!;
    expect(await t.run.execute({ sceneId: first.sceneId, attemptId: first.id }, new AbortController().signal)).toBe('PUBLISHED');
    await t.request.execute(MARIA, HOUSE, { action: 'REGENERATE' }, key(2));
    const second = attemptsOf(t)[1]!;
    expect(second.actorUserId).toBe(MARIA);
    expect(await t.run.execute({ sceneId: second.sceneId, attemptId: second.id }, new AbortController().signal)).toBe('PUBLISHED');
    expect(attemptsOf(t).map((a) => a.outcome)).toEqual(['SUCCEEDED', 'SUCCEEDED']);
  });
});
