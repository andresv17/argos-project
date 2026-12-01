import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExportBackupUseCase } from '../../src/application/use-cases/backup-use-cases.ts';
import { RunSceneGenerationUseCase } from '../../src/application/use-cases/scene-run-use-case.ts';
import { RequestSceneGenerationUseCase, type SceneTarget } from '../../src/application/use-cases/scene-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { userQuotaWindow } from '../../src/domain/scene/scene-limits.ts';
import { DomainError } from '../../src/generated/index.ts';
import { DomainError as DomainErrorV34 } from '../../src/generated/v34/index.ts';
import type { MemoryState } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { ANDRES, HOUSEHOLD, MARIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { validBackupState } from '../fixtures/backup-harness.ts';
import { ControlledStorage } from '../fixtures/media-harness.ts';
import { keyInputOf, newKeyPort, quotaRepo, withQuotaKey } from '../fixtures/scene-email-quota-017.ts';
import { LIMIT_KEYS, SEED_VALUES, type LimitKey } from '../fixtures/scene-limits-a2-017.ts';
import { sceneFixture, withScene } from '../fixtures/scene-services-fixtures.ts';

/**
 * T2420 (Feature 017, Bloque A2, GH #119; PRUEBAS ROJAS hasta T2421; `/keymaker`): la generacion con la cuota PROPIA ligada al CORREO (REQ-BUG17-014, AD-17-30) sobre la UoW real en memoria. (1) el
 * consumo vive en `scene_email_quota_usage` y NO se reinicia al borrar y recrear el hogar (EDGE-017-020); (2) el consumo se descuenta en T2 con incremento atomico y T2 no lo supera; (3) usuario sin
 * correo usa `user:<userId>`; (4) fila ausente = defecto de codigo y fila presente invalida = fallo cerrado `ERR-SCENE-DISABLED` para los 12 valores, incluido el techo absoluto fuera de rango (AD-17-28,
 * AD-17-29, EDGE-017-014, EDGE-017-018); (5) ningun error ni salida contiene el correo ni la clave (criterio (e)). Correos ficticios.
 *
 * @implements REQ-BUG17-005, REQ-BUG17-006, REQ-BUG17-008, REQ-BUG17-010, REQ-BUG17-012, REQ-BUG17-014, INV-BUG17-007, EDGE-017-014, EDGE-017-015, EDGE-017-018, EDGE-017-020, EDGE-017-021
 * Cubre SC-017-016, SC-017-022
 */
const HOUSE: SceneTarget = { kind: 'HOUSEHOLD', householdId: HOUSEHOLD.id };
const NOW = '2026-11-05T12:00:00.000Z';
const TODAY = '2026-11-05';
const ANDRES_EMAIL = 'andres.ficticio@example.test';
const key = (n: number): string => `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = (seconds: number): string => new Date(Date.parse(NOW) + seconds * 1000).toISOString();
type Limits = Record<string, number | string>;

afterEach(() => vi.restoreAllMocks());

async function setup(limits: Limits = {}, withEmail = true, omit: readonly LimitKey[] = []) {
  const state = canonicalState();
  state.memberships = state.memberships.map((m) => (m.userId === MARIA && m.householdId === HOUSEHOLD.id ? { ...m, role: 'ADMIN' as const } : m));
  state.users = state.users.map((u) => (u.id === ANDRES && withEmail ? { ...u, email: ANDRES_EMAIL } : u));
  const h = createHarness(state);
  const live: Limits = { ...SEED_VALUES, 'scene.limit.cooldown_seconds': 0, ...limits };
  for (const k of omit) delete live[k];
  const fixture = sceneFixture({ limits: live });
  const storage = new ControlledStorage(() => new Date(NOW));
  const base = await withQuotaKey(withScene(h.deps, fixture));
  const deps: ApplicationDeps = { ...base, media: { storage, limits: { maxBytes: 10_485_760, maxBytesPerOwner: 1_073_741_824, maxConcurrentUploads: 4, signedUrlTtlSeconds: 300 } } };
  h.clock.setClock(TODAY, NOW);
  const port = await newKeyPort();
  return { h, fixture, deps, live, port, request: new RequestSceneGenerationUseCase(deps), run: new RunSceneGenerationUseCase(deps) };
}
type T = Awaited<ReturnType<typeof setup>>;
const attempts = (t: T) => t.h.uow.snapshot().sceneAttempts ?? [];
const windowOf = (t: T): string => userQuotaWindow((t.live['scene.user_quota.period'] ?? 'MONTH') as 'DAY' | 'WEEK' | 'MONTH', TODAY, -300).windowKey;
const usedBy = async (t: T, userId: string, email: string | null): Promise<number> => {
  const emailKey = t.port.derive(await keyInputOf({ userId, email }));
  return t.h.uow.runInTransaction((r) => quotaRepo(r).used(emailKey, windowOf(t)));
};
const publishNext = async (t: T, n: number): Promise<string> => {
  const a = attempts(t)[n - 1]!;
  return t.run.execute({ sceneId: a.sceneId, attemptId: a.id }, new AbortController().signal);
};
async function outcome(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    if (error instanceof DomainError || error instanceof DomainErrorV34) return error.code;
    throw error;
  }
}
const cascadeHousehold = (t: T): void => {
  const state = (t.h.uow as unknown as { state: MemoryState }).state;
  state.scenes = [];
  state.sceneAttempts = [];
  state.sceneQuotaCarry = [];
};

describe('T2420 (1)(2) el consumo vive en la tabla por correo (REQ-BUG17-014, EDGE-017-020)', () => {
  it('[EDGE-017-020][SC-017-022] publicar consume UNA unidad de la fila mail: del correo; borrar y recrear el hogar (cascada de escenas e intentos) NO reinicia la cuota: sigue ERR-SCENE-QUOTA-EXCEEDED', async () => {
    const t = await setup({ 'scene.user_quota.max': 1 });
    await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1));
    expect(await publishNext(t, 1)).toBe('PUBLISHED');
    expect(await usedBy(t, ANDRES, ANDRES_EMAIL)).toBe(1);
    cascadeHousehold(t);
    expect(attempts(t)).toHaveLength(0);
    expect(await usedBy(t, ANDRES, ANDRES_EMAIL)).toBe(1);
    t.h.clock.setClock(TODAY, at(120));
    expect(await outcome(t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(2)))).toBe('ERR-SCENE-QUOTA-EXCEEDED');
  });

  it('[INV-BUG17-007] el consumo es del CORREO de quien genero: MARIA (otro correo) conserva su cuota completa aunque ANDRES la agote', async () => {
    const t = await setup({ 'scene.user_quota.max': 1 });
    await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1));
    expect(await publishNext(t, 1)).toBe('PUBLISHED');
    t.h.clock.setClock(TODAY, at(120));
    expect((await t.request.execute(MARIA, HOUSE, { action: 'REGENERATE' }, key(2))).accepted).toBe(true);
    expect([await usedBy(t, ANDRES, ANDRES_EMAIL), await usedBy(t, MARIA, null)]).toEqual([1, 0]);
  });

  it('[criterio (c)][REQ-BUG17-014] un usuario SIN correo consume la fila user:<userId> (no mail:)', async () => {
    const t = await setup({ 'scene.user_quota.max': 2 }, false);
    await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1));
    expect(await publishNext(t, 1)).toBe('PUBLISHED');
    expect(await usedBy(t, ANDRES, null)).toBe(1);
    expect(await usedBy(t, ANDRES, ANDRES_EMAIL)).toBe(0);
  });

  it('[acta (5)][EDGE-ESC6-031] T2 usa el incremento atomico de la tabla: si otra publicacion del mismo correo agoto el cupo tras T1, el intento se cierra FAILED sin publicar y el contador NO supera el maximo', async () => {
    const t = await setup({ 'scene.user_quota.max': 1 });
    await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1));
    const emailKey = t.port.derive(await keyInputOf({ userId: ANDRES, email: ANDRES_EMAIL }));
    expect(await t.h.uow.runInTransaction((r) => quotaRepo(r).consume({ emailKey, windowKey: windowOf(t), max: 1, now: NOW }))).toBe(true);
    expect(await publishNext(t, 1)).not.toBe('PUBLISHED');
    expect(attempts(t)[0]!.outcome).toBe('FAILED');
    expect(await usedBy(t, ANDRES, ANDRES_EMAIL)).toBe(1);
  });

  it('[acta (7)] la tabla no sale en el respaldo exportable: con filas de cuota presentes el sobre no contiene la clave ni el nombre de la tabla', async () => {
    const h = createHarness(validBackupState());
    const deps = await withQuotaKey(h.deps);
    const emailKey = (await newKeyPort()).derive(await keyInputOf({ userId: ANDRES, email: ANDRES_EMAIL }));
    expect(await h.uow.runInTransaction((r) => quotaRepo(r).consume({ emailKey, windowKey: '2026-11', max: 5, now: NOW }))).toBe(true);
    const exported = JSON.stringify(await new ExportBackupUseCase(deps).execute(ANDRES));
    for (const forbidden of [emailKey, ANDRES_EMAIL, 'scene_email_quota', 'sceneEmailQuota', 'emailKey', 'email_key']) expect(exported.includes(forbidden), forbidden).toBe(false);
  });

  it('[criterio (e)] el bloqueo por cuota no incluye el correo ni la clave en su codigo, titulo, detalle ni en la consola; la auditoria tampoco', async () => {
    const logged: string[] = [];
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
    const t = await setup({ 'scene.user_quota.max': 1 });
    await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1));
    await publishNext(t, 1);
    t.h.clock.setClock(TODAY, at(120));
    const error = await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(2)).then(() => null, (reason: unknown) => reason as { code: string; title: string; detail: string });
    expect(error?.code).toBe('ERR-SCENE-QUOTA-EXCEEDED');
    const emailKey = t.port.derive(await keyInputOf({ userId: ANDRES, email: ANDRES_EMAIL }));
    const haystack = [JSON.stringify({ code: error?.code, title: error?.title, detail: error?.detail }), JSON.stringify(t.h.uow.snapshot().auditLog), logged.join('\n')].join('\n');
    expect(haystack.includes(ANDRES_EMAIL)).toBe(false);
    expect(haystack.includes(emailKey)).toBe(false);
  });
});

describe('T2420 (9) fila ausente = defecto de codigo; fila presente invalida = fallo cerrado para los 12 valores (AD-17-28, AD-17-29, EDGE-017-014)', () => {
  const INVALID: ReadonlyArray<readonly [LimitKey, number | string]> = [
    ['scene.monthly_cap_micro_usd', 5_000_001],
    ['scene.monthly_cap_micro_usd', 0],
    ['scene.monthly_cap_absolute_micro_usd', 5_000_001],
    ['scene.monthly_cap_absolute_micro_usd', 0],
    ['scene.monthly_cap_absolute_micro_usd', 'cinco'],
    ['scene.cost_micro_usd.gemini-2.5-flash-image', 0],
    ['scene.cost_micro_usd.gemini-2.5-flash-image', 1_000_001],
    ['scene.global_quota_max', 0],
    ['scene.global_quota_max', 5_000_001],
    ['scene.user_quota.max', 0],
    ['scene.user_quota.max', 51],
    ['scene.user_quota.period', 'YEAR'],
    ['scene.limit.failed_per_user_scene_day', 0],
    ['scene.limit.closed_without_call_per_user_scene_day', 1001],
    ['scene.limit.attempts_per_user_day', 0],
    ['scene.limit.cooldown_seconds', 3601],
    ['scene.limit.cooldown_seconds', -1],
    ['scene.limit.max_pets', 0],
    ['scene.limit.max_pets', 9],
  ];

  it.each(INVALID)('[EDGE-017-014][AD-17-28] %s = %j (presente e invalida): ERR-SCENE-DISABLED, 0 intentos, 0 tareas, 0 llamadas', async (limitKey, value) => {
    const t = await setup({ [limitKey]: value });
    expect(await outcome(t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1)))).toBe('ERR-SCENE-DISABLED');
    expect([attempts(t).length, t.fixture.dispatcher.jobs.length, t.fixture.generator.calls.length]).toEqual([0, 0, 0]);
  });

  it('[EDGE-017-014][AD-17-28] cada una de las 12 claves AUSENTE (fila inexistente) cae al defecto de codigo y la generacion se acepta', async () => {
    for (const limitKey of LIMIT_KEYS) {
      const t = await setup({}, true, [limitKey]);
      expect((await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1))).accepted, limitKey).toBe(true);
    }
  });

  it('[EDGE-017-018][acta] SOLO techo > absoluto entre dos filas validas usa el minimo: con absoluto 40 000 (valido) y techo 5 000 000 se bloquea por techo USD, no por fallo cerrado', async () => {
    const t = await setup({ 'scene.monthly_cap_absolute_micro_usd': 40_000 });
    expect(await outcome(t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, key(1)))).toBe('ERR-SCENE-SPEND-CAP-REACHED');
    expect(attempts(t)).toHaveLength(0);
  });
});
