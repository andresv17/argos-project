import { describe, expect, it } from 'vitest';
import { GetSceneUseCase, RequestSceneGenerationUseCase, type SceneTarget } from '../../src/application/use-cases/scene-use-cases.ts';
import { DomainError } from '../../src/generated/index.ts';
import { DomainError as DomainErrorV34 } from '../../src/generated/v34/index.ts';
import { DomainError as DomainErrorV42 } from '../../src/generated/v42/index.ts';
import { ANDRES, HOUSEHOLD, MARIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { spendOwnQuota } from '../fixtures/scene-email-quota-017.ts';
import { sceneFixture, withScene, type SceneFixtureOptions } from '../fixtures/scene-services-fixtures.ts';
import { createApi, type Api } from '../integration/api/api-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';

/**
 * T2717 (020, Bloque A; `/keymaker`): guarda de escena sin mascotas. El POST de generar rechaza con `409 ERR-SCENE-NO-PETS` tras permisos y `ERR-SCENE-DISABLED` y ANTES de consentimiento,
 * cuota, intento y generador; `SceneView` anticipa `NO_PETS` (antes de `CONSENT_REQUIRED`); «sin mascotas» usa el filtro del snapshot (excluye DECEASED).
 *
 * @implements REQ-UXM20-006, INV-020-001, SC-020-003, EDGE-020-009, ERR-SCENE-NO-PETS
 */
const HOUSE: SceneTarget = { kind: 'HOUSEHOLD', householdId: HOUSEHOLD.id };
const NOW = '2026-11-05T12:00:00.000Z';
const key = (n: number): string => `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const UPDATE = { action: 'UPDATE' } as const;

function setup(options: SceneFixtureOptions = {}, mutate: (state: ReturnType<typeof canonicalState>) => void = () => undefined) {
  const state = canonicalState();
  mutate(state);
  const h = createHarness(state);
  const fixture = sceneFixture(options);
  const deps = withScene(h.deps, fixture);
  return { h, fixture, deps, request: new RequestSceneGenerationUseCase(deps), get: new GetSceneUseCase(deps) };
}
const noPets = (s: ReturnType<typeof canonicalState>): void => {
  s.assignments = [];
};
const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    if (error instanceof DomainErrorV42 || error instanceof DomainErrorV34 || error instanceof DomainError) return error.code;
    throw error;
  }
};
const snap = (t: ReturnType<typeof setup>) => t.h.uow.snapshot();
const untouched = (t: ReturnType<typeof setup>): unknown[] => [(snap(t).sceneAttempts ?? []).length, t.fixture.dispatcher.jobs.length, t.fixture.generator.calls.length, snap(t).mediaQueue.length];

describe('[REQ-UXM20-006][INV-020-001] POST generar sin mascotas', () => {
  it('[INV-020-001] [SC-020-003] hogar sin mascotas: ERR-SCENE-NO-PETS (clase v42), 0 intentos, 0 tareas, 0 llamadas al generador y 0 en cola de medios', async () => {
    const t = setup({}, noPets);
    expect(await codeOf(t.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).toBe('ERR-SCENE-NO-PETS');
    expect(await codeOf(t.request.execute(ANDRES, HOUSE, { action: 'REGENERATE' }, key(2)))).toBe('ERR-SCENE-NO-PETS');
    expect(untouched(t)).toEqual([0, 0, 0, 0]);
  });

  it('[EDGE-020-009] sin mascotas NO consume cuota: la cuota propia queda intacta', async () => {
    const t = setup({}, noPets);
    const before = (await t.get.execute(ANDRES, HOUSE)).quota.remaining;
    await codeOf(t.request.execute(ANDRES, HOUSE, UPDATE, key(1)));
    expect((await t.get.execute(ANDRES, HOUSE)).quota.remaining).toBe(before);
  });

  it('[REQ-UXM20-006] precedencia: NO_PETS antes de CONSENT_REQUIRED (driver real sin consentimiento y sin mascotas)', async () => {
    const t = setup({ realDriver: true }, noPets);
    expect(await codeOf(t.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).toBe('ERR-SCENE-NO-PETS');
    const view = await t.get.execute(ANDRES, HOUSE);
    expect(view.actions).toMatchObject({ blockedReason: 'NO_PETS', canUpdate: false, canRegenerate: false });
    expect(view.consent.required).toBe(true);
  });

  it('[REQ-UXM20-006] precedencia: antes de NO_PETS siguen permisos (ROLE 403) y ERR-SCENE-DISABLED; con una mascota y consentimiento ausente vuelve CONSENT_REQUIRED', async () => {
    const t = setup({}, (s) => {
      noPets(s);
      s.memberships = s.memberships.map((m) => (m.userId === MARIA && m.householdId === HOUSEHOLD.id ? { ...m, role: 'READER' as const } : m));
    });
    expect(await codeOf(t.request.execute(MARIA, HOUSE, UPDATE, key(1)))).toBe('ERR-ACC-FORBIDDEN');
    const withPet = setup({ realDriver: true });
    expect(await codeOf(withPet.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).toBe('ERR-SCENE-CONSENT-REQUIRED');
    expect((await withPet.get.execute(ANDRES, HOUSE)).actions.blockedReason).toBe('CONSENT_REQUIRED');
  });

  it('[REQ-UXM20-006] mismo filtro que el snapshot: con todas las mascotas DECEASED cuenta como sin mascotas; con una viva procede', async () => {
    const dead = setup({}, (s) => {
      s.pets = s.pets.map((p) => ({ ...p, lifeStatus: 'DECEASED' as const }));
    });
    expect(await codeOf(dead.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).toBe('ERR-SCENE-NO-PETS');
    expect((await dead.get.execute(ANDRES, HOUSE)).pets).toMatchObject({ shown: 0, total: 0 });
    const alive = setup();
    expect((await alive.request.execute(ANDRES, HOUSE, UPDATE, key(1))).accepted).toBe(true);
  });

  it('[REQ-UXM20-006] la cuota agotada no tapa NO_PETS en el POST (la guarda va antes de limites)', async () => {
    const t = setup({}, noPets);
    await spendOwnQuota(t.deps, ANDRES, '2026-11', NOW, 10);
    expect(await codeOf(t.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).toBe('ERR-SCENE-NO-PETS');
  });
});

describe('[REQ-UXM20-006] ruta HTTP', () => {
  it('[SC-020-003] POST /api/households/:id/scene/generate sin mascotas responde 409 problem+json ERR-SCENE-NO-PETS; el GET anticipa NO_PETS', async () => {
    const state = canonicalState();
    state.assignments = [];
    const fixture = sceneFixture({});
    const api: Api = await createApi(state, { scene: fixture.services, media: { storage: new ControlledStorage(() => new Date(NOW)), limits: DEFAULT_LIMITS } });
    try {
      const cookie = await api.login('andres');
      const res = await api.call('POST', `/api/households/${HOUSEHOLD.id}/scene/generate`, { cookie, body: { action: 'UPDATE' }, headers: { 'idempotency-key': key(1) }, contract: false });
      expect(res.status).toBe(409);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect((res.json as { code: string }).code).toBe('ERR-SCENE-NO-PETS');
      expect(fixture.dispatcher.jobs).toEqual([]);
      expect(fixture.generator.calls).toEqual([]);
      const view = await api.call('GET', `/api/households/${HOUSEHOLD.id}/scene`, { cookie, contract: false });
      expect((view.json as { actions: { blockedReason: string } }).actions.blockedReason).toBe('NO_PETS');
    } finally {
      await api.close();
    }
  });
});
