import { describe, expect, it } from 'vitest';
import { RunSceneGenerationUseCase } from '../../src/application/use-cases/scene-run-use-case.ts';
import { GetSceneUseCase, RequestSceneGenerationUseCase, type SceneTarget } from '../../src/application/use-cases/scene-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { userQuotaWindow } from '../../src/domain/scene/scene-limits.ts';
import { DomainError } from '../../src/generated/index.ts';
import { DomainError as DomainErrorV34 } from '../../src/generated/v34/index.ts';
import { ANDRES, HOUSEHOLD, MARIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { ControlledStorage } from '../fixtures/media-harness.ts';
import { spendOwnQuota } from '../fixtures/scene-email-quota-017.ts';
import { SEED_VALUES, type LimitKey } from '../fixtures/scene-limits-a2-017.ts';
import { sceneFixture, withScene, type SceneFixtureOptions } from '../fixtures/scene-services-fixtures.ts';

/**
 * T2404 (Feature 017, Bloque A2, GH #119; PRUEBAS ROJAS hasta T2414; `/keymaker`): generacion de escenas con la UoW real en memoria (la paridad SQLite del costo por intento va en T2405). (1) usuario NUEVO con cuota
 * propia disponible genera aunque el cupo de otro usuario del hogar este agotado (EDGE-017-015, SC-017-016); (2) UNA PRUEBA POR CADA MENSAJE POR CAUSA con su codigo y `Retry-After`: techo USD, cupo global, cuota
 * propia, cooldown, fallos, cerrados sin llamada y actor (SC-017-013); (3) orden techo -> cupo -> cuota -> antiabuso; (4) devolucion del cupo global exactamente una vez cuando el techo bloquea tras el descuento
 * (SC-017-014, EDGE-017-012); (5) contadores individuales no se afectan entre usuarios (SC-017-017, INV-BUG17-007); (6) cada intento guarda el costo vigente (EDGE-017-011); (7) costo del modelo activo invalido =
 * generacion no disponible sin llamada (EDGE-017-014); (8) tope de mascotas por solicitud, sin congelar (EDGE-017-016, SC-017-019); (9) periodo de cuota cambiado a mitad de ventana (EDGE-017-013); (10) sin
 * `limitedByGlobal` ni `min(hogar, global)` (SC-017-021). Contrato asumido para T2414: los 11 valores llegan a los servicios de escena como `scene.limits` (objeto leido POR SOLICITUD; el fixture lo propaga sin
 * tipar). Rojas porque el codigo vigente no lee `limits` y cuenta cuota, cooldown, fallos y cerrados por ESCENA (no por usuario) con `ERR-RATE-LIMITED`.
 *
 * @implements REQ-BUG17-001, REQ-BUG17-004, REQ-BUG17-005, REQ-BUG17-008, REQ-BUG17-010, REQ-BUG17-012, REQ-BUG17-013, INV-BUG17-004, INV-BUG17-005, INV-BUG17-007, EDGE-017-011, EDGE-017-012, EDGE-017-013, EDGE-017-014, EDGE-017-015, EDGE-017-016
 * Cubre SC-017-013, SC-017-014, SC-017-016, SC-017-017, SC-017-019, SC-017-020, SC-017-021; ERR-SCENE-SPEND-CAP-REACHED, ERR-SCENE-COOLDOWN-ACTIVE, ERR-SCENE-FAILED-LIMIT, ERR-SCENE-CLOSED-LIMIT, ERR-SCENE-ACTOR-LIMIT
 */
const HOUSE: SceneTarget = { kind: 'HOUSEHOLD', householdId: HOUSEHOLD.id };
const NOW = '2026-11-05T12:00:00.000Z';
const at = (seconds: number): string => new Date(Date.parse(NOW) + seconds * 1000).toISOString();
const key = (n: number): string => `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const UPDATE = { action: 'UPDATE' } as const;
const REGENERATE = { action: 'REGENERATE' } as const;
type Limits = Record<string, number | string>;

const asAdmin = (state: ReturnType<typeof canonicalState>): void => {
  state.memberships = state.memberships.map((m) => (m.userId === MARIA && m.householdId === HOUSEHOLD.id ? { ...m, role: 'ADMIN' as const } : m));
};

function setup(limits: Limits = {}, extra: Partial<SceneFixtureOptions> = {}) {
  const state = canonicalState();
  asAdmin(state);
  const h = createHarness(state);
  const live: Limits = { ...SEED_VALUES, ...limits };
  const fixture = sceneFixture({ ...extra, limits: live } as SceneFixtureOptions);
  const storage = new ControlledStorage(() => new Date(NOW));
  const base = withScene(h.deps, fixture);
  const deps: ApplicationDeps = { ...base, media: { storage, limits: { maxBytes: 10_485_760, maxBytesPerOwner: 1_073_741_824, maxConcurrentUploads: 4, signedUrlTtlSeconds: 300 } } };
  return { h, fixture, deps, live, request: new RequestSceneGenerationUseCase(deps), run: new RunSceneGenerationUseCase(deps), get: new GetSceneUseCase(deps) };
}
type T = ReturnType<typeof setup>;
const snap = (t: T) => t.h.uow.snapshot();
const attempts = (t: T) => snap(t).sceneAttempts ?? [];
const set = (t: T, k: LimitKey, v: number | string): void => {
  t.live[k] = v;
};

async function outcome(promise: Promise<unknown>): Promise<{ code: string; retryAfter: number | null }> {
  try {
    await promise;
    return { code: 'OK', retryAfter: null };
  } catch (error) {
    if (error instanceof DomainError || error instanceof DomainErrorV34) return { code: error.code, retryAfter: (error as unknown as { retryAfterSeconds?: number }).retryAfterSeconds ?? null };
    throw error;
  }
}

/** Publica el intento n (SUCCEEDED) a nombre del usuario: consume UNA unidad de SU cuota. */
async function publish(t: T, n: number, user: string): Promise<void> {
  const a = attempts(t)[n - 1]!;
  await t.h.uow.runInTransaction((r) => r.scenes.markProviderCall(a.id, t.h.clock.nowIsoTimestamp(), { model: 'gemini-2.5-flash-image', location: 'us-central1' }));
  await t.h.uow.runInTransaction((r) =>
    r.scenes.publishImage({ sceneId: a.sceneId, attemptId: a.id, image: { id: `c2000000-0000-4000-8000-${String(n).padStart(12, '0')}`, mime: 'image/png', sizeBytes: 9, fingerprint: String(n).repeat(64).slice(0, 64), inputsSnapshot: '{"v":1}', createdAt: NOW }, degraded: false, consumedGenerations: n, quotaWindow: '2026-11', ownerUserIds: [user], now: t.h.clock.nowIsoTimestamp() }),
  );
  // 017 T2421/T2417 (AD-17-30): la cuota propia vive en `scene_email_quota_usage` (por correo); publicar con `publishImage` directo no pasa por T2, asi que la prueba suma la unidad del usuario como lo hace T2.
  const period = (t.live['scene.user_quota.period'] ?? 'MONTH') as 'DAY' | 'WEEK' | 'MONTH';
  await spendOwnQuota(t.deps, user, userQuotaWindow(period, t.h.clock.todayIsoDate(), -300).windowKey, t.h.clock.nowIsoTimestamp());
}

/** Cierra el intento n como FAILED con llamada al proveedor (cuenta para fallos y actor). */
async function failWithCall(t: T, n: number): Promise<void> {
  const a = attempts(t)[n - 1]!;
  await t.h.uow.runInTransaction((r) => r.scenes.markProviderCall(a.id, t.h.clock.nowIsoTimestamp(), { model: 'gemini-2.5-flash-image', location: 'us-central1' }));
  await t.h.uow.runInTransaction((r) => r.scenes.closeAttempt({ sceneId: a.sceneId, attemptId: a.id, outcome: 'FAILED', errorCode: 'ERR-SCENE-GENERATION-FAILED', degraded: false, now: t.h.clock.nowIsoTimestamp() }));
}
/** Cierra el intento n como FAILED SIN llamada al proveedor (cuenta para cerrados sin llamada). */
async function closeWithoutCall(t: T, n: number): Promise<void> {
  const a = attempts(t)[n - 1]!;
  await t.h.uow.runInTransaction((r) => r.scenes.closeAttempt({ sceneId: a.sceneId, attemptId: a.id, outcome: 'FAILED', errorCode: 'ERR-SCENE-GENERATION-FAILED', degraded: false, now: t.h.clock.nowIsoTimestamp() }));
}
const clock = (t: T, seconds: number): void => t.h.clock.setClock('2026-11-05', at(seconds));

describe('T2404 (1) usuario nuevo con cuota propia disponible genera (EDGE-017-015, SC-017-016)', () => {
  it('[EDGE-017-015][SC-017-016] ANDRES agota SU cuota (1) y MARIA, usuaria nueva del mismo hogar, genera y queda con la suya consumida solo cuando publique; ANDRES sigue bloqueado por ERR-SCENE-QUOTA-EXCEEDED', async () => {
    const t = setup({ 'scene.user_quota.max': 1, 'scene.limit.cooldown_seconds': 0 });
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await publish(t, 1, ANDRES);
    clock(t, 5);
    expect((await t.request.execute(MARIA, HOUSE, REGENERATE, key(2))).accepted).toBe(true);
    expect(attempts(t)).toHaveLength(2);
    expect((await outcome(t.request.execute(ANDRES, HOUSE, REGENERATE, key(3)))).code).toBe('ERR-SCENE-QUOTA-EXCEEDED');
  });
});

describe('T2404 (2) una prueba por cada mensaje por causa (SC-017-013)', () => {
  it('[SC-017-013][ERR-SCENE-SPEND-CAP-REACHED] techo USD alcanzado (gasto + costo de la llamada > techo): 409 ERR-SCENE-SPEND-CAP-REACHED, 0 intentos, 0 tareas, 0 llamadas', async () => {
    const t = setup({ 'scene.monthly_cap_micro_usd': 40_000 });
    expect((await outcome(t.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).code).toBe('ERR-SCENE-SPEND-CAP-REACHED');
    expect([attempts(t).length, t.fixture.dispatcher.jobs.length, t.fixture.generator.calls.length]).toEqual([0, 0, 0]);
  });

  it('[EDGE-017-010][ERR-SCENE-SPEND-CAP-REACHED] techo bajado por debajo del gasto acumulado (45 000 ya gastado): la siguiente generacion se bloquea con ERR-SCENE-SPEND-CAP-REACHED; la frontera gasto + costo == techo (90 000) se ACEPTA y 89 999 se rechaza', async () => {
    const t = setup({ 'scene.limit.cooldown_seconds': 0 }, { realDriver: true });
    await t.h.uow.runInTransaction(async (r) => {
      await r.sceneConsents.grant({ id: 'c5000000-0000-4000-8000-000000000001', userId: ANDRES, scope: 'PET_PHOTOS', providerId: 'vertex-gemini-image', noticeVersion: '1', grantedAt: NOW, revokedAt: null });
    });
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await t.run.execute({ sceneId: attempts(t)[0]!.sceneId, attemptId: attempts(t)[0]!.id }, new AbortController().signal);
    clock(t, 120);
    set(t, 'scene.monthly_cap_micro_usd', 44_000);
    expect((await outcome(t.request.execute(ANDRES, HOUSE, REGENERATE, key(2)))).code).toBe('ERR-SCENE-SPEND-CAP-REACHED');
    set(t, 'scene.monthly_cap_micro_usd', 89_999);
    expect((await outcome(t.request.execute(ANDRES, HOUSE, REGENERATE, key(3)))).code).toBe('ERR-SCENE-SPEND-CAP-REACHED');
    set(t, 'scene.monthly_cap_micro_usd', 90_000);
    expect((await t.request.execute(ANDRES, HOUSE, REGENERATE, key(4))).accepted).toBe(true);
  });

  it('[SC-017-013][ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED] cupo global agotado: 409 ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED propio, sin descontar cuota del usuario ni crear intento', async () => {
    const t = setup({}, { globalQuota: { tryConsume: async () => false, refund: async () => undefined, isExhausted: async () => true } });
    expect((await outcome(t.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).code).toBe('ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED');
    expect(attempts(t)).toHaveLength(0);
  });

  it('[SC-017-013][ERR-SCENE-QUOTA-EXCEEDED] cuota propia agotada (valor y periodo de la configuracion): 409 ERR-SCENE-QUOTA-EXCEEDED con el periodo configurado DAY (renovacion al dia siguiente)', async () => {
    const t = setup({ 'scene.user_quota.max': 1, 'scene.user_quota.period': 'DAY', 'scene.limit.cooldown_seconds': 0 });
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await publish(t, 1, ANDRES);
    clock(t, 5);
    expect((await outcome(t.request.execute(ANDRES, HOUSE, REGENERATE, key(2)))).code).toBe('ERR-SCENE-QUOTA-EXCEEDED');
    t.h.clock.setClock('2026-11-06', '2026-11-06T12:00:00.000Z');
    expect((await t.request.execute(ANDRES, HOUSE, REGENERATE, key(3))).accepted).toBe(true);
  });

  it('[SC-017-013][ERR-SCENE-COOLDOWN-ACTIVE] enfriamiento del usuario en la escena: 429 ERR-SCENE-COOLDOWN-ACTIVE con Retry-After = 60 - 20 = 40 s (no ERR-RATE-LIMITED)', async () => {
    const t = setup();
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await publish(t, 1, ANDRES);
    clock(t, 20);
    expect(await outcome(t.request.execute(ANDRES, HOUSE, REGENERATE, key(2)))).toEqual({ code: 'ERR-SCENE-COOLDOWN-ACTIVE', retryAfter: 40 });
  });

  it('[SC-017-013][ERR-SCENE-FAILED-LIMIT] fallos con llamada del usuario en la escena (limite configurado 3): 429 ERR-SCENE-FAILED-LIMIT con Retry-After = fallo mas antiguo + 24 h - ahora', async () => {
    const t = setup({ 'scene.limit.failed_per_user_scene_day': 3 });
    for (let n = 1; n <= 3; n += 1) {
      clock(t, n * 100);
      await t.request.execute(ANDRES, HOUSE, UPDATE, key(n));
      await failWithCall(t, n);
    }
    clock(t, 1000);
    expect(await outcome(t.request.execute(ANDRES, HOUSE, UPDATE, key(4)))).toEqual({ code: 'ERR-SCENE-FAILED-LIMIT', retryAfter: 86_400 - 900 });
  });

  it('[SC-017-013][ERR-SCENE-CLOSED-LIMIT] cerrados sin llamada del usuario en la escena (limite configurado 2): 429 ERR-SCENE-CLOSED-LIMIT (codigo propio, distinto de FAILED-LIMIT) con Retry-After de la ventana movil', async () => {
    const t = setup({ 'scene.limit.closed_without_call_per_user_scene_day': 2 });
    for (let n = 1; n <= 2; n += 1) {
      clock(t, n * 100);
      await t.request.execute(ANDRES, HOUSE, UPDATE, key(n));
      await closeWithoutCall(t, n);
    }
    clock(t, 1000);
    expect(await outcome(t.request.execute(ANDRES, HOUSE, UPDATE, key(3)))).toEqual({ code: 'ERR-SCENE-CLOSED-LIMIT', retryAfter: 86_400 - 900 });
  });

  it('[SC-017-013][ERR-SCENE-ACTOR-LIMIT] intentos iniciados por el usuario en 24 h (limite configurado 2): 429 ERR-SCENE-ACTOR-LIMIT con Retry-After de la ventana movil', async () => {
    const t = setup({ 'scene.limit.attempts_per_user_day': 2, 'scene.limit.failed_per_user_scene_day': 50 });
    for (let n = 1; n <= 2; n += 1) {
      clock(t, n * 100);
      await t.request.execute(ANDRES, HOUSE, UPDATE, key(n));
      await failWithCall(t, n);
    }
    clock(t, 1000);
    expect(await outcome(t.request.execute(ANDRES, HOUSE, UPDATE, key(3)))).toEqual({ code: 'ERR-SCENE-ACTOR-LIMIT', retryAfter: 86_400 - 900 });
  });
});

describe('T2404 (3) orden de verificacion techo -> cupo global -> cuota propia -> antiabuso (REQ-BUG17-010)', () => {
  it('[REQ-BUG17-010] con techo alcanzado Y cupo global agotado gana el techo; con cupo global agotado Y cuota propia en 0 gana el cupo global; con cuota en 0 Y cooldown activo gana la cuota', async () => {
    const exhausted = { tryConsume: async () => false, refund: async () => undefined, isExhausted: async () => true };
    const both = setup({ 'scene.monthly_cap_micro_usd': 40_000 }, { globalQuota: exhausted });
    expect((await outcome(both.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).code).toBe('ERR-SCENE-SPEND-CAP-REACHED');
    const globalVsQuota = setup({ 'scene.user_quota.max': 1, 'scene.limit.cooldown_seconds': 0 });
    await globalVsQuota.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await publish(globalVsQuota, 1, ANDRES);
    clock(globalVsQuota, 5);
    const withGlobal = { ...globalVsQuota, deps: { ...globalVsQuota.deps, scene: { ...globalVsQuota.deps.scene!, globalQuota: exhausted } } };
    expect((await outcome(new RequestSceneGenerationUseCase(withGlobal.deps).execute(ANDRES, HOUSE, REGENERATE, key(2)))).code).toBe('ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED');
    const quotaVsCooldown = setup({ 'scene.user_quota.max': 1 });
    await quotaVsCooldown.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await publish(quotaVsCooldown, 1, ANDRES);
    clock(quotaVsCooldown, 5);
    expect((await outcome(quotaVsCooldown.request.execute(ANDRES, HOUSE, REGENERATE, key(2)))).code).toBe('ERR-SCENE-QUOTA-EXCEEDED');
  });
});

describe('T2404 (4) devolucion del cupo global cuando bloquea el techo USD (SC-017-014, EDGE-017-012, INV-BUG17-005)', () => {
  it('[INV-BUG17-005] [SC-017-014][EDGE-017-012] el techo se alcanza entre el T1 y la marca de la llamada: se devuelve la unidad descontada EXACTAMENTE una vez (contador antes = despues), 0 llamadas al generador, y repetir el worker no devuelve otra', async () => {
    let used = 0;
    let refunds = 0;
    const globalQuota = { tryConsume: async () => { used += 1; return true; }, refund: async () => { refunds += 1; used -= 1; }, isExhausted: async () => false };
    const t = setup({}, { globalQuota, realDriver: true });
    await t.h.uow.runInTransaction(async (r) => {
      await r.sceneConsents.grant({ id: 'c5000000-0000-4000-8000-000000000001', userId: ANDRES, scope: 'PET_PHOTOS', providerId: 'vertex-gemini-image', noticeVersion: '1', grantedAt: NOW, revokedAt: null });
    });
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    const a = attempts(t)[0]!;
    const before = used;
    set(t, 'scene.monthly_cap_micro_usd', 40_000);
    const job = { sceneId: a.sceneId, attemptId: a.id };
    await t.run.execute(job, new AbortController().signal);
    await t.run.execute(job, new AbortController().signal);
    expect({ generatorCalls: t.fixture.generator.calls.length, refunds, usedAfter: used }).toEqual({ generatorCalls: 0, refunds: 1, usedAfter: before });
  });
});

describe('T2404 (5) contadores individuales no se afectan entre usuarios (SC-017-017, INV-BUG17-007)', () => {
  it('[SC-017-017] ANDRES agota fallos de la escena (limite 2): MARIA, en la MISMA escena y hogar, conserva sus fallos completos y genera; ANDRES recibe ERR-SCENE-FAILED-LIMIT', async () => {
    const t = setup({ 'scene.limit.failed_per_user_scene_day': 2, 'scene.limit.cooldown_seconds': 0 });
    for (let n = 1; n <= 2; n += 1) {
      clock(t, n * 100);
      await t.request.execute(ANDRES, HOUSE, UPDATE, key(n));
      await failWithCall(t, n);
    }
    clock(t, 500);
    expect((await outcome(t.request.execute(ANDRES, HOUSE, UPDATE, key(3)))).code).toBe('ERR-SCENE-FAILED-LIMIT');
    expect((await t.request.execute(MARIA, HOUSE, UPDATE, key(4))).accepted).toBe(true);
  });

  it('[SC-017-017] ANDRES agota cerrados sin llamada de la escena (limite 2) e intentos del actor (limite 2): MARIA conserva ambos contadores completos', async () => {
    const t = setup({ 'scene.limit.closed_without_call_per_user_scene_day': 2, 'scene.limit.cooldown_seconds': 0 });
    for (let n = 1; n <= 2; n += 1) {
      clock(t, n * 100);
      await t.request.execute(ANDRES, HOUSE, UPDATE, key(n));
      await closeWithoutCall(t, n);
    }
    clock(t, 500);
    expect((await outcome(t.request.execute(ANDRES, HOUSE, UPDATE, key(3)))).code).toBe('ERR-SCENE-CLOSED-LIMIT');
    expect((await t.request.execute(MARIA, HOUSE, UPDATE, key(4))).accepted).toBe(true);
    const actor = setup({ 'scene.limit.attempts_per_user_day': 2, 'scene.limit.failed_per_user_scene_day': 50, 'scene.limit.cooldown_seconds': 0 });
    for (let n = 1; n <= 2; n += 1) {
      clock(actor, n * 100);
      await actor.request.execute(ANDRES, HOUSE, UPDATE, key(n));
      await failWithCall(actor, n);
    }
    clock(actor, 500);
    expect((await outcome(actor.request.execute(ANDRES, HOUSE, UPDATE, key(3)))).code).toBe('ERR-SCENE-ACTOR-LIMIT');
    expect((await actor.request.execute(MARIA, HOUSE, UPDATE, key(4))).accepted).toBe(true);
  });

  it('[SC-017-017] el enfriamiento de ANDRES (publico hace 20 s) no bloquea a MARIA en la misma escena; ANDRES recibe ERR-SCENE-COOLDOWN-ACTIVE', async () => {
    const t = setup();
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await publish(t, 1, ANDRES);
    clock(t, 20);
    expect((await outcome(t.request.execute(ANDRES, HOUSE, REGENERATE, key(2)))).code).toBe('ERR-SCENE-COOLDOWN-ACTIVE');
    expect((await t.request.execute(MARIA, HOUSE, REGENERATE, key(3))).accepted).toBe(true);
  });
});

describe('T2404 (6)(7) costo guardado por intento y costo del modelo activo invalido (EDGE-017-011, EDGE-017-014, SC-017-020)', () => {
  it('[EDGE-017-011][SC-017-020] cada intento con llamada guarda el costo vigente al marcarse; si el costo cambia entre intentos el primero conserva el suyo', async () => {
    const t = setup({}, { realDriver: true });
    await t.h.uow.runInTransaction(async (r) => {
      await r.sceneConsents.grant({ id: 'c5000000-0000-4000-8000-000000000001', userId: ANDRES, scope: 'PET_PHOTOS', providerId: 'vertex-gemini-image', noticeVersion: '1', grantedAt: NOW, revokedAt: null });
    });
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await t.run.execute({ sceneId: attempts(t)[0]!.sceneId, attemptId: attempts(t)[0]!.id }, new AbortController().signal);
    set(t, 'scene.cost_micro_usd.gemini-2.5-flash-image', 50_000);
    clock(t, 120);
    await t.request.execute(ANDRES, HOUSE, REGENERATE, key(2));
    await t.run.execute({ sceneId: attempts(t)[1]!.sceneId, attemptId: attempts(t)[1]!.id }, new AbortController().signal);
    expect(attempts(t).map((a) => (a as unknown as { providerCostMicroUsd?: number | null }).providerCostMicroUsd)).toEqual([45_000, 50_000]);
  });

  it('[EDGE-017-014] costo del modelo activo invalido (0): ERR-SCENE-DISABLED, sin intento, sin tarea y sin llamada al generador', async () => {
    const t = setup({ 'scene.cost_micro_usd.gemini-2.5-flash-image': 0 });
    expect((await outcome(t.request.execute(ANDRES, HOUSE, UPDATE, key(1)))).code).toBe('ERR-SCENE-DISABLED');
    expect([attempts(t).length, t.fixture.dispatcher.jobs.length, t.fixture.generator.calls.length]).toEqual([0, 0, 0]);
  });
});

describe('T2404 (8)(9)(10) mascotas por solicitud, periodo cambiado y reversion (EDGE-017-016, EDGE-017-013, SC-017-019, SC-017-021)', () => {
  it('[SC-017-019][EDGE-017-016] el tope de mascotas se lee por solicitud: tras cambiar 8 a 1 el siguiente GET lo refleja sin reiniciar, y el intento en vuelo conserva su instantanea', async () => {
    const t = setup();
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    const inFlight = JSON.stringify(attempts(t)[0]);
    set(t, 'scene.limit.max_pets', 1);
    const view = await t.get.execute(ANDRES, HOUSE);
    expect(view.pets.maxPets).toBe(1);
    expect(view.pets.shown).toBeLessThanOrEqual(1);
    expect(JSON.stringify(attempts(t)[0])).toBe(inFlight);
    expect(inFlight).not.toMatch(/maxPets|max_pets/);
  });

  it('[EDGE-017-013] el periodo de la cuota cambia a mitad de ventana: el intento ya creado conserva ventana 2026-11 y maximo; el siguiente usa la clave nueva (2026-11-05)', async () => {
    const t = setup({ 'scene.limit.cooldown_seconds': 0 });
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    await closeWithoutCall(t, 1);
    set(t, 'scene.user_quota.period', 'DAY');
    clock(t, 30);
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(2));
    expect(attempts(t).map((a) => a.quotaWindow)).toEqual(['2026-11', '2026-11-05']);
  });

  it('[SC-017-021][REQ-BUG17-013] sin limitedByGlobal ni min(hogar, global): la vista no lo expone y la cuota restante es la PROPIA del usuario (usuario nuevo = cuota completa)', async () => {
    const t = setup({ 'scene.user_quota.max': 5 }, { globalQuota: { tryConsume: async () => true, refund: async () => undefined, isExhausted: async () => false } });
    await t.request.execute(ANDRES, HOUSE, UPDATE, key(1));
    const view = await t.get.execute(MARIA, HOUSE);
    expect(JSON.stringify(view)).not.toContain('limitedByGlobal');
    expect(view.quota.max).toBe(5);
    expect(view.quota.remaining).toBe(5);
  });
});
