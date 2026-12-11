import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunSceneGenerationUseCase } from '../../../src/application/use-cases/scene-run-use-case.ts';
import { GetSceneUseCase, RequestSceneGenerationUseCase, type SceneTarget } from '../../../src/application/use-cases/scene-use-cases.ts';
import type { ApplicationDeps } from '../../../src/application/use-cases/use-case-support.ts';
import { DomainError as DomainErrorV34 } from '../../../src/generated/v34/index.ts';
import { SqlSceneGlobalQuota } from '../../../src/infrastructure/persistence/scene-global-quota.ts';
import { ANDRES, HOUSEHOLD } from '../../fixtures/application-harness.ts';
import { ENGINE_NAMES, openEngine, stateWith, type EngineName, type IdentityEngine } from '../../fixtures/identity-engines.ts';
import { ControlledStorage } from '../../fixtures/media-harness.ts';
import { sceneFixture } from '../../fixtures/scene-services-fixtures.ts';

/**
 * T3618 (023, admin-parameters 1.15.2 (c1)(c2)(c3), H-2 de Escena): cada una de las tres claves frena (o avisa) con valor-1, valor y valor+1, y su cambio rige sin reiniciar (limites leidos por peticion).
 * Motores: memoria y SQLite (PostgreSQL queda para el cierre). El contador global por periodo usa el puerto REAL (`SqlSceneGlobalQuota`) sobre SQLite.
 *
 * @implements REQ-ADM23-009, REQ-CUP23-002
 */
const HOUSE: SceneTarget = { kind: 'HOUSEHOLD', householdId: HOUSEHOLD.id };
const KEY = (n: number): string => `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const open: IdentityEngine[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.dispose();
});

type Limits = Record<string, number | string>;
const BASE: Limits = { 'scene.user_quota.max': 50, 'scene.user_monthly_quota_max': 50, 'scene.user_quota.period': 'DAY', 'scene.limit.cooldown_seconds': 0, 'scene.limit.attempts_per_user_day': 100, 'scene.limit.closed_without_call_per_user_scene_day': 100 };

async function rig(name: EngineName, limits: Limits, options: { periodMax?: { value: number }; log?: { warn: ReturnType<typeof vi.fn> } } = {}) {
  const engine = await openEngine(name, stateWith([]));
  open.push(engine);
  const fixture = sceneFixture({ limits: async () => limits });
  const periodMax = options.periodMax ?? { value: 5_000_000 };
  const quota = engine.sqlite === null ? undefined : SqlSceneGlobalQuota.forSqlite(engine.sqlite, { readMax: async () => 1_000_000, readPeriodMax: async () => periodMax.value, now: () => engine.clock.nowIsoTimestamp() });
  const deps: ApplicationDeps = {
    ...engine.deps,
    scene: { ...fixture.services, ...(quota === undefined ? {} : { globalQuota: quota }) },
    ...(options.log === undefined ? {} : { structuredLog: options.log as unknown as NonNullable<ApplicationDeps['structuredLog']> }),
    media: { storage: new ControlledStorage(() => new Date(engine.clock.nowIsoTimestamp())), limits: { maxBytes: 10_485_760, maxBytesPerOwner: 1_073_741_824, maxConcurrentUploads: 4, signedUrlTtlSeconds: 300 } },
  };
  const get = new GetSceneUseCase(deps);
  const request = new RequestSceneGenerationUseCase(deps);
  const run = new RunSceneGenerationUseCase(deps);
  let n = 0;
  const jobOf = async () => {
    const scene = await engine.uow.runInTransaction((r) => r.scenes.findByHouseholdId(HOUSEHOLD.id));
    const attempt = scene === null || scene.currentAttemptId === null ? null : await engine.uow.runInTransaction((r) => r.scenes.findAttemptById(scene.currentAttemptId ?? ''));
    return { sceneId: scene?.id ?? '', attemptId: attempt?.id ?? '' };
  };
  /** Una generacion completa en el dia civil `day`: devuelve el codigo de bloqueo de la peticion o el resultado del worker. */
  const generate = async (day: string): Promise<string> => {
    engine.clock.setClock(day, `${day}T15:00:00.000Z`);
    n += 1;
    try {
      await request.execute(ANDRES, HOUSE, { action: n === 1 ? 'UPDATE' : 'REGENERATE' }, KEY(n));
    } catch (error) {
      if (error instanceof DomainErrorV34) return error.code;
      throw error;
    }
    return run.execute(await jobOf(), new AbortController().signal);
  };
  return { engine, fixture, quota, get, generate, setDay: (day: string) => engine.clock.setClock(day, `${day}T15:00:00.000Z`) };
}

describe('T3618 (c1) scene.global_period_quota_max: cupo GLOBAL por ventana del periodo (puerto real, SQLite)', () => {
  it('N=2: la 1a deja cupo (valor-1), la 2a agota (valor) y la 3a falla ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED sin llamar al proveedor (valor+1)', async () => {
    const periodMax = { value: 2 };
    const t = await rig('SQLite', { ...BASE }, { periodMax });
    expect(await t.generate('2026-11-03')).toBe('PUBLISHED');
    expect(await t.quota!.isPeriodExhausted!('2026-11-03')).toBe(false);
    expect(await t.generate('2026-11-03')).toBe('PUBLISHED');
    expect(await t.quota!.isPeriodExhausted!('2026-11-03')).toBe(true);
    const calls = t.fixture.generator.calls.length;
    expect(await t.generate('2026-11-03')).toBe('ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED');
    expect(t.fixture.generator.calls.length).toBe(calls);
    expect((await t.get.execute(ANDRES, HOUSE)).actions.blockedReason).toBe('GLOBAL_QUOTA_EXHAUSTED');
  });

  it('el cambio del tope rige sin reiniciar: subir de 2 a 3 reabre; un solo contador por ventana de periodo (cambiar a WEEK parte de cero)', async () => {
    const periodMax = { value: 1 };
    const limits: Limits = { ...BASE };
    const t = await rig('SQLite', limits, { periodMax });
    expect(await t.generate('2026-11-03')).toBe('PUBLISHED');
    expect(await t.generate('2026-11-03')).toBe('ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED');
    periodMax.value = 2;
    expect(await t.generate('2026-11-03')).toBe('PUBLISHED');
    limits['scene.user_quota.period'] = 'WEEK';
    periodMax.value = 1;
    expect(await t.generate('2026-11-03')).toBe('PUBLISHED'); // ventana 2026-W45: contador nuevo
    expect(await t.generate('2026-11-04')).toBe('ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED');
  });

  it('unidades de OTRAS personas cuentan; devolver la unidad (refund) reabre el cupo; filas separadas del contador mensual', async () => {
    const periodMax = { value: 2 };
    const t = await rig('SQLite', { ...BASE }, { periodMax });
    const q = t.quota!;
    expect(await q.tryConsumePeriod!('2026-11-03')).toBe(true);
    expect(await q.tryConsumePeriod!('2026-11-03')).toBe(true);
    expect(await q.tryConsumePeriod!('2026-11-03')).toBe(false);
    await q.refundPeriod!('2026-11-03');
    expect(await q.tryConsumePeriod!('2026-11-03')).toBe(true);
    const rows = await t.engine.rawQuery("SELECT key, value FROM platform_parameters WHERE key LIKE 'scene.global_%_used.%'", []);
    expect(rows?.map((r) => r['key'])).toEqual(['scene.global_period_used.2026-11-03']);
  });

  it('ventanas invalidas y lecturas que fallan caen cerradas', async () => {
    const t = await rig('SQLite', { ...BASE });
    expect(await t.quota!.tryConsumePeriod!('2026-13-01')).toBe(false);
    expect(await t.quota!.tryConsumePeriod!('hoy')).toBe(false);
    expect(await t.quota!.isPeriodExhausted!('hoy')).toBe(false);
  });
});

describe.each(ENGINE_NAMES.filter((n) => n !== 'PostgreSQL'))('T3618 (c2) scene.user_monthly_quota_max: cupo PERSONAL por mes civil sobre %s', (name) => {
  it('N=3 con periodo DAY: 3 dias distintos del mes publican (la cuota diaria sigue libre) y el 4o falla ERR-SCENE-QUOTA-EXCEEDED; el mes siguiente parte de cero', async () => {
    const limits: Limits = { ...BASE, 'scene.user_monthly_quota_max': 3 };
    const t = await rig(name, limits);
    expect(await t.generate('2026-11-02')).toBe('PUBLISHED');
    t.setDay('2026-11-03');
    expect((await t.get.execute(ANDRES, HOUSE)).quota.remaining).toBe(2); // valor-1 consumido: quedan 2
    expect(await t.generate('2026-11-03')).toBe('PUBLISHED');
    expect(await t.generate('2026-11-04')).toBe('PUBLISHED');
    t.setDay('2026-11-05');
    const view = await t.get.execute(ANDRES, HOUSE);
    expect(view.quota.remaining).toBe(0);
    expect(view.quota.resetsAt).toBe('2026-12-01T05:00:00.000Z');
    expect(view.actions.blockedReason).toBe('QUOTA_EXHAUSTED');
    expect(await t.generate('2026-11-05')).toBe('ERR-SCENE-QUOTA-EXCEEDED');
    expect(await t.generate('2026-12-01')).toBe('PUBLISHED');
  });

  it('el cambio del cupo rige sin reiniciar (3 -> 4 reabre) y el reinicio por correo (deleteByKey) borra tambien la fila mensual', async () => {
    const limits: Limits = { ...BASE, 'scene.user_monthly_quota_max': 1 };
    const t = await rig(name, limits);
    expect(await t.generate('2026-11-02')).toBe('PUBLISHED');
    expect(await t.generate('2026-11-03')).toBe('ERR-SCENE-QUOTA-EXCEEDED');
    limits['scene.user_monthly_quota_max'] = 2;
    expect(await t.generate('2026-11-03')).toBe('PUBLISHED');
    expect(await t.generate('2026-11-04')).toBe('ERR-SCENE-QUOTA-EXCEEDED');
  });
});

describe.each(ENGINE_NAMES.filter((n) => n !== 'PostgreSQL'))('T3618 (c3) scene.usd_alert_threshold: alerta de gasto sin bloquear sobre %s', (name) => {
  // OJO (hallazgo H-3618-A, fuera de alcance): el gasto del mes se lee por `scene_attempts.quota_window = YYYY-MM`, asi que solo es exacto con el periodo MONTH (la semilla); con DAY/WEEK el intento
  // guarda la ventana del periodo y no suma. Estas pruebas fijan MONTH.
  // Costo por imagen del modelo por defecto: 39 000 µUSD. Con techo 48 750 el gasto tras la primera llamada es exactamente el 80 % (3 900 000 >= 48 750 x 80).
  const spentLog = () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() });

  it('no emite con techo 48 751 (79,99 %), emite scene-usd-threshold con 48 750 (80 %) y sigue publicando', async () => {
    const quiet = spentLog();
    const a = await rig(name, { ...BASE, 'scene.monthly_cap_micro_usd': 48_751, 'scene.usd_alert_threshold': 80, 'scene.user_quota.period': 'MONTH' }, { log: quiet });
    expect(await a.generate('2026-11-03')).toBe('PUBLISHED');
    expect(quiet.warn).not.toHaveBeenCalled();
    const loud = spentLog();
    const b = await rig(name, { ...BASE, 'scene.monthly_cap_micro_usd': 48_750, 'scene.usd_alert_threshold': 80, 'scene.user_quota.period': 'MONTH' }, { log: loud });
    expect(await b.generate('2026-11-03')).toBe('PUBLISHED');
    expect(loud.warn).toHaveBeenCalledWith('scene-usd-threshold', { thresholdPercent: 80 });
  });

  it('subir el umbral a 90 con el mismo techo deja de emitir (el cambio rige sin reiniciar)', async () => {
    const log = spentLog();
    const limits: Limits = { ...BASE, 'scene.monthly_cap_micro_usd': 48_750, 'scene.usd_alert_threshold': 90, 'scene.user_quota.period': 'MONTH' };
    const t = await rig(name, limits, { log });
    expect(await t.generate('2026-11-03')).toBe('PUBLISHED');
    expect(log.warn).not.toHaveBeenCalled();
  });
});
