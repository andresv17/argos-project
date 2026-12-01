import { afterEach, describe, expect, it } from 'vitest';
import type { SceneGlobalQuotaPort } from '../../../src/application/ports/scene-global-quota.port.ts';
import type { SceneRecord } from '../../../src/application/ports/scene-repositories.port.ts';
import { RunSceneGenerationUseCase } from '../../../src/application/use-cases/scene-run-use-case.ts';
import { GetSceneUseCase, RequestSceneGenerationUseCase, type SceneTarget } from '../../../src/application/use-cases/scene-use-cases.ts';
import type { ApplicationDeps } from '../../../src/application/use-cases/use-case-support.ts';
import { quotaWindowOf } from '../../../src/domain/scene/quota-window.ts';
import { DomainError as DomainErrorV34 } from '../../../src/generated/v34/index.ts';
import { SqlSceneGlobalQuota } from '../../../src/infrastructure/persistence/scene-global-quota.ts';
import { ANDRES, HOUSEHOLD } from '../../fixtures/application-harness.ts';
import { ENGINE_NAMES, openEngine, stateWith, type EngineName, type IdentityEngine } from '../../fixtures/identity-engines.ts';
import { ControlledStorage } from '../../fixtures/media-harness.ts';
import { spendOwnQuota } from '../../fixtures/scene-email-quota-017.ts';
import { sceneFixture, withScene, type SceneFixture } from '../../fixtures/scene-services-fixtures.ts';

/**
 * T2310 (017, GH #119, Bloque A): pruebas ROJAS de la cuota de escenas (caso `diegov96`: la interfaz muestra «10 de 10» y luego el servidor responde cuota agotada). Motores:
 * UoW real en memoria y SQLite en memoria (PostgreSQL queda para `test:gate`; aqui no se exige). Fixtures sin PII (cuentas canonicas de pruebas).
 *
 * Causa demostrada (ver acta de T2310): el «restantes» de la vista es SOLO el contador por hogar (`quotaMax` = 10 en despliegue), mientras que el servidor ademas valida la
 * cuota GLOBAL mensual de la plataforma (`scene.global_quota_max`, 5 por defecto; el despliegue NO fija `ARGOS_SCENE_GLOBAL_QUOTA_MAX`). Con la global agotada por OTROS usuarios,
 * un usuario nuevo ve «10 de 10» y recibe `ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED`. Los casos rojos fijan el contrato esperado para T2311 (un solo calculo efectivo); los verdes
 * descartan las hipotesis de ventana, `consumedGenerations` incoherente y consumo al activar.
 *
 * @implements REQ-BUG17-001, SC-017-001
 */
const ENGINES: EngineName[] = ENGINE_NAMES.filter((n) => n !== 'PostgreSQL');
const HOUSE: SceneTarget = { kind: 'HOUSEHOLD', householdId: HOUSEHOLD.id };
const KEY = (n: number): string => `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const GLOBAL_MAX = 5;

/** Doble en memoria con la misma semantica que `SqlSceneGlobalQuota` (descuento atomico `usado < max`, lectura sin consumo). */
class CountingGlobalQuota implements SceneGlobalQuotaPort {
  readonly used = new Map<string, number>();
  constructor(private readonly max: number) {}
  async tryConsume(window: string): Promise<boolean> {
    const current = this.used.get(window) ?? 0;
    if (current >= this.max) return false;
    this.used.set(window, current + 1);
    return true;
  }
  async refund(window: string): Promise<void> {
    this.used.set(window, Math.max(0, (this.used.get(window) ?? 0) - 1));
  }
  async isExhausted(window: string): Promise<boolean> {
    return (this.used.get(window) ?? 0) >= this.max;
  }
}

interface Rig {
  readonly engine: IdentityEngine;
  readonly fixture: SceneFixture;
  readonly deps: ApplicationDeps;
  readonly window: string;
  readonly quota: SceneGlobalQuotaPort;
  readonly get: GetSceneUseCase;
  readonly request: RequestSceneGenerationUseCase;
  readonly run: RunSceneGenerationUseCase;
  /** Consume `n` unidades globales como si las hubieran gastado OTROS usuarios de la plataforma. */
  spendGlobal(n: number): Promise<void>;
  globalUsed(): Promise<number>;
}

const open: IdentityEngine[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.dispose();
});

async function rig(name: EngineName, globalMax = GLOBAL_MAX): Promise<Rig> {
  const engine = await openEngine(name, stateWith([]));
  open.push(engine);
  const window = quotaWindowOf(engine.clock.todayIsoDate());
  const quota: SceneGlobalQuotaPort =
    engine.sqlite === null ? new CountingGlobalQuota(globalMax) : SqlSceneGlobalQuota.forSqlite(engine.sqlite, { readMax: async () => globalMax, now: () => engine.clock.nowIsoTimestamp() });
  const fixture = sceneFixture();
  const base = withScene(engine.deps, fixture);
  const deps: ApplicationDeps = {
    ...base,
    scene: { ...base.scene!, globalQuota: quota },
    media: { storage: new ControlledStorage(() => new Date(engine.clock.nowIsoTimestamp())), limits: { maxBytes: 10_485_760, maxBytesPerOwner: 1_073_741_824, maxConcurrentUploads: 4, signedUrlTtlSeconds: 300 } },
  };
  const globalUsed = async (): Promise<number> => {
    if (engine.sqlite === null) return (quota as CountingGlobalQuota).used.get(window) ?? 0;
    const rows = await engine.rawQuery('SELECT value FROM platform_parameters WHERE key = ?', [`scene.global_quota_used.${window}`]);
    return Number(rows?.[0]?.['value'] ?? '0');
  };
  return {
    engine, fixture, deps, window, quota,
    get: new GetSceneUseCase(deps), request: new RequestSceneGenerationUseCase(deps), run: new RunSceneGenerationUseCase(deps),
    spendGlobal: async (n) => {
      for (let i = 0; i < n; i += 1) await quota.tryConsume(window);
    },
    globalUsed,
  };
}

const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    if (error instanceof DomainErrorV34) return error.code;
    throw error;
  }
};

const seedScene = (t: Rig, over: Partial<SceneRecord>): Promise<void> =>
  t.engine.uow.runInTransaction(async (r) => {
    await r.scenes.insert({
      id: 'a1000000-0000-4000-8000-000000002310', householdId: HOUSEHOLD.id, ownerUserId: null, runState: null, currentAttemptId: null, leaseExpiresAt: null, image: null, imageDegraded: false,
      consumedGenerations: 0, quotaWindow: t.window, createdAt: t.engine.clock.nowIsoTimestamp(), updatedAt: t.engine.clock.nowIsoTimestamp(), ...over,
    });
  });

const attemptsOf = async (t: Rig) => (await t.engine.uow.runInTransaction((r) => r.scenes.findByHouseholdId(HOUSEHOLD.id))) ?? null;
const jobOf = async (t: Rig) => {
  const scene = await attemptsOf(t);
  const attempt = scene === null || scene.currentAttemptId === null ? null : await t.engine.uow.runInTransaction((r) => r.scenes.findAttemptById(scene.currentAttemptId ?? ''));
  return { sceneId: scene?.id ?? '', attemptId: attempt?.id ?? '' };
};

describe.each(ENGINES)('T2310 [REQ-BUG17-001][SC-017-001] cuota de escenas sobre %s', (name) => {
  describe('(1) usuario/hogar nuevo con «10 de 10»', () => {
    it('[SC-017-001] con cupo global disponible genera sin ERR-SCENE-*-QUOTA y queda «9 de 10» (control verde: el camino feliz de codigo funciona)', async () => {
      const t = await rig(name);
      const before = await t.get.execute(ANDRES, HOUSE);
      expect(before.quota).toMatchObject({ max: 10, remaining: 10 });
      const result = await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(1));
      expect(result.accepted).toBe(true);
      expect(await t.run.execute(await jobOf(t), new AbortController().signal)).toBe('PUBLISHED');
      const after = await t.get.execute(ANDRES, HOUSE);
      expect(after.quota).toMatchObject({ max: 10, remaining: 9 });
      expect(await t.globalUsed()).toBe(1);
    });

    it('[SC-017-001] con la cuota global agotada por OTROS usuarios, la vista NO ofrece generar (canRegenerate falso, GLOBAL_QUOTA_EXHAUSTED) y el servidor rechaza con ESA misma causa (coherencia UI/servidor bajo A2: la cuota propia no se mezcla con la global)', async () => {
      const t = await rig(name);
      await t.spendGlobal(GLOBAL_MAX); // otros usuarios agotaron el cupo global mensual (5 por defecto)
      const view = await t.get.execute(ANDRES, HOUSE);
      const rejection = await codeOf(t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(2)));
      // Invariante (017 T2417, SC-017-021): si el servidor rechaza por cuota, la vista ya lo marca como bloqueado con la MISMA causa; no existe «10 de 10 y luego rechazo» sin aviso.
      expect({ canRegenerate: view.actions.canRegenerate, blockedReason: view.actions.blockedReason, rejection }, `vista: ${view.quota.remaining} de ${view.quota.max}`).toEqual({ canRegenerate: false, blockedReason: 'GLOBAL_QUOTA_EXHAUSTED', rejection: 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED' });
    });
  });

  describe('(2) el «restantes» de la vista es el mismo calculo que valida el servidor', () => {
    it('[SC-017-001] con cupo global 0, quota.remaining es el de la cuota PROPIA del usuario (10, sin min(hogar, global): SC-017-021) y el bloqueo de la vista es GLOBAL_QUOTA_EXHAUSTED', async () => {
      const t = await rig(name);
      await t.spendGlobal(GLOBAL_MAX);
      const view = await t.get.execute(ANDRES, HOUSE);
      expect(view.actions.blockedReason).toBe('GLOBAL_QUOTA_EXHAUSTED');
      expect(view.quota.remaining).toBe(10);
    });

    it('[SC-017-001] con cupo global parcial (2 de 5 restantes) la vista conserva la cuota PROPIA (10, sin min(hogar, global): SC-017-021) y el servidor deja generar', async () => {
      const t = await rig(name);
      await t.spendGlobal(GLOBAL_MAX - 2);
      const view = await t.get.execute(ANDRES, HOUSE);
      expect(view.quota.remaining).toBe(10);
      expect((await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(10))).accepted).toBe(true);
    });

    it('[SC-017-001] max, ventana y consumo propio (tabla por correo) dan el mismo restante en la vista y en la validacion del servidor', async () => {
      const t = await rig(name);
      await seedScene(t, { consumedGenerations: 4 });
      await spendOwnQuota(t.deps, ANDRES, t.window, t.engine.clock.nowIsoTimestamp(), 4);
      const view = await t.get.execute(ANDRES, HOUSE);
      expect(view.quota).toMatchObject({ max: 10, remaining: 10 - 4, window: t.window });
      expect(view.quota.remaining).toBe(6);
      expect((await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(3))).accepted).toBe(true);
    });
  });

  describe('(3) cuota global y de hogar con maximos y ventanas distintos', () => {
    it('[SC-017-001] verde: un gasto global de la ventana ANTERIOR no agota la ventana vigente (sin falso «sin cuota»)', async () => {
      const t = await rig(name);
      // 5 unidades en la ventana previa; la vigente queda en 0.
      for (let i = 0; i < GLOBAL_MAX; i += 1) await t.quota.tryConsume('2026-10');
      expect(await t.quota.isExhausted('2026-10')).toBe(true);
      expect(await t.quota.isExhausted(t.window)).toBe(false);
      const view = await t.get.execute(ANDRES, HOUSE);
      expect(view.quota.remaining).toBe(10);
      expect(view.actions.blockedReason).not.toBe('GLOBAL_QUOTA_EXHAUSTED');
    });

    it('[SC-017-001] global 5 < propia 10: tras 5 generaciones globales de OTROS, la vista del usuario nuevo y el servidor coinciden: ambos bloquean por la causa GLOBAL y la cuota propia sigue en 10 (sin min)', async () => {
      const t = await rig(name);
      await t.spendGlobal(GLOBAL_MAX);
      const view = await t.get.execute(ANDRES, HOUSE);
      const rejected = await codeOf(t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(4)));
      expect([rejected, view.actions.blockedReason, view.actions.canRegenerate, view.quota.remaining]).toEqual(['ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED', 'GLOBAL_QUOTA_EXHAUSTED', false, 10]);
    });
  });

  describe('(3b) consumo al GENERAR y no al activar', () => {
    it('[SC-017-001] verde: leer la vista y pedir la generacion no consumen cuota (hogar ni global); solo la publicacion descuenta una unidad', async () => {
      const t = await rig(name);
      await t.get.execute(ANDRES, HOUSE);
      expect((await attemptsOf(t))?.consumedGenerations).toBe(0);
      expect(await t.globalUsed()).toBe(0);
      await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(5));
      expect((await attemptsOf(t))?.consumedGenerations).toBe(0);
      expect(await t.globalUsed()).toBe(0);
      expect(await t.run.execute(await jobOf(t), new AbortController().signal)).toBe('PUBLISHED');
      expect((await attemptsOf(t))?.consumedGenerations).toBe(1);
      expect(await t.globalUsed()).toBe(1);
    });

    it('[SC-017-001] verde: un intento que falla en el proveedor NO descuenta cuota del hogar', async () => {
      const t = await rig(name);
      await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(6));
      const job = await jobOf(t);
      // Cuota global agotada justo antes del worker: el intento falla sin llamada y sin consumir el contador del hogar.
      await t.spendGlobal(GLOBAL_MAX);
      expect(await t.run.execute(job, new AbortController().signal)).toBe('FAILED');
      expect((await attemptsOf(t))?.consumedGenerations).toBe(0);
    });
  });

  describe('(4) caso diegov96: registros con consumedGenerations / quotaWindow inconsistentes (¿codigo o datos?)', () => {
    it('[REQ-BUG17-001] verde: contador de OTRA ventana (mes anterior, 10 consumidas) no cuenta: «10 de 10» y el servidor deja generar', async () => {
      const t = await rig(name);
      await seedScene(t, { consumedGenerations: 10, quotaWindow: '2026-10' });
      await spendOwnQuota(t.deps, ANDRES, '2026-10', t.engine.clock.nowIsoTimestamp(), 10); // 017 AD-17-30: el consumo propio es la fila por correo de ESA ventana
      const view = await t.get.execute(ANDRES, HOUSE);
      expect(view.quota.remaining).toBe(10);
      expect((await t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(7))).accepted).toBe(true);
    });

    it('[REQ-BUG17-001] verde: ventana mal formada («YYYY-MM-DD») se trata como otra ventana, igual en vista y servidor (el codigo no es la causa)', async () => {
      const t = await rig(name);
      await seedScene(t, { consumedGenerations: 10, quotaWindow: `${t.window}-05` });
      await spendOwnQuota(t.deps, ANDRES, `${t.window}-05`, t.engine.clock.nowIsoTimestamp(), 10); // 017: una clave de ventana de otro formato (dia) no es la ventana mensual vigente
      const view = await t.get.execute(ANDRES, HOUSE);
      const code = await codeOf(t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(8)));
      expect({ remaining: view.quota.remaining, code }).toEqual({ remaining: 10, code: 'OK' });
    });

    it('[REQ-BUG17-001] verde: consumedGenerations >= max en la ventana vigente: vista «0 de 10» y servidor ERR-SCENE-QUOTA-EXCEEDED (coherentes; seria un dato, no un defecto de codigo)', async () => {
      const t = await rig(name);
      await seedScene(t, { consumedGenerations: 12 });
      await spendOwnQuota(t.deps, ANDRES, t.window, t.engine.clock.nowIsoTimestamp(), 10); // 017 AD-17-30: 10 de 10 en la fila por correo de la ventana vigente
      const view = await t.get.execute(ANDRES, HOUSE);
      expect(view.quota.remaining).toBe(0);
      expect(view.actions.blockedReason).toBe('QUOTA_EXHAUSTED');
      expect(await codeOf(t.request.execute(ANDRES, HOUSE, { action: 'UPDATE' }, KEY(9)))).toBe('ERR-SCENE-QUOTA-EXCEEDED');
    });
  });
});
