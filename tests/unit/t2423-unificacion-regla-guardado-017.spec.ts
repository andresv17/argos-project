import { describe, expect, it } from 'vitest';
import { UpdateAdminParameterUseCase, parameterEtag } from '../../src/application/use-cases/admin-parameter-use-cases.ts';
import { ListSceneLimitsUseCase, UpdateSceneLimitUseCase } from '../../src/application/use-cases/scene-limits-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import type { MemoryState } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { canonicalState, createHarness } from '../fixtures/application-harness.ts';

/**
 * T2423 (Feature 017, MEDIA-2 de /oracle A2, AD-17-32, AD-17-14, AD-17-29): la ruta 009 (`/api/admin/parameters`, `scene.global_quota_max`) y la ruta A2 (`/api/admin/scene-limits`)
 * evaluan la MISMA regla `evaluateSceneSaveRule` con costos del modelo activo y techo efectivo leidos de la BD. Prueba de cruce: con techo 2 000 000 fijado por A2, un cupo 100 enviado
 * por 009 se rechaza (422 ERR-ADMIN-SCENE-COST-CAP-EXCEEDED) sin escribir ni auditar, y las dos rutas dan el mismo veredicto para una matriz de valores.
 *
 * @implements REQ-BUG17-006, REQ-BUG17-007, AD-17-14, AD-17-29, AD-17-32
 * Cubre SC-017-015
 */
const ADMIN = 'ad000000-0000-4000-8000-000000000001';
const WRITTEN = '2026-11-01T00:00:00.000Z';
const MODEL_25 = 'gemini-2.5-flash-image'; // costo semilla 45 000 µUSD
const CAP_KEY = 'scene.monthly_cap_micro_usd';
const QUOTA_KEY = 'scene.global_quota_max';

const setup = () => {
  const state: MemoryState = canonicalState();
  // 023: el defecto de codigo de los costos pasa a 39 000 y 67 000; estas pruebas razonan con 45 000 y 75 000, asi que los fijan por fila (como lo haria /admin).
  state.platformParameters = {
    'scene.provider_model': { value: MODEL_25, description: 'fixture', updatedAt: WRITTEN },
    'scene.cost_micro_usd.gemini-2.5-flash-image': { value: '45000', description: 'fixture', updatedAt: WRITTEN },
    'scene.cost_micro_usd.gemini-3.1-flash-image': { value: '75000', description: 'fixture', updatedAt: WRITTEN },
  };
  const h = createHarness(state);
  const deps: ApplicationDeps = h.deps;
  const rowOf = async (key: string) => h.uow.runInTransaction((r) => r.adminParameters.find(key));
  const via009 = async (key: string, value: string) => new UpdateAdminParameterUseCase(deps).execute({ adminId: ADMIN, key, ifMatch: parameterEtag(key, await rowOf(key)), body: { value } });
  const viaA2 = async (key: string, value: number) => {
    const { etag } = await new ListSceneLimitsUseCase(deps).execute();
    return new UpdateSceneLimitUseCase(deps).execute({ adminId: ADMIN, key, ifMatch: etag, body: { value } });
  };
  const audits = () => (h.uow.snapshot().adminAudit ?? []).filter((a) => a.action === 'ADMIN_PARAMETER_UPDATE');
  return { via009, viaA2, rowOf, audits };
};
const codeOf = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNKNOWN';
  }
};
/** Deja el techo en 2 000 000 por la ruta A2 (antes baja el cupo para que la propia regla lo admita). */
const capAt2M = async (t: ReturnType<typeof setup>): Promise<void> => {
  await t.viaA2(QUOTA_KEY, 20);
  await t.viaA2(CAP_KEY, 2_000_000);
};

describe('T2423 unificacion de la regla de guardado del cupo global (AD-17-32)', () => {
  it('[REQ-BUG17-006][SC-017-015] con techo 2 000 000 fijado por A2, un cupo 100 por 009 se rechaza con 422 ERR-ADMIN-SCENE-COST-CAP-EXCEEDED sin escribir ni auditar', async () => {
    const t = setup();
    await capAt2M(t);
    const before = await t.rowOf(QUOTA_KEY);
    const auditsBefore = t.audits().length;
    expect(await codeOf(t.via009(QUOTA_KEY, '100'))).toBe('ERR-ADMIN-SCENE-COST-CAP-EXCEEDED');
    expect(await t.rowOf(QUOTA_KEY)).toEqual(before);
    expect(t.audits()).toHaveLength(auditsBefore);
  });

  it('[REQ-BUG17-006] el techo editable de BD manda: con el techo en 5 000 000 el mismo cupo 100 por 009 se acepta (la tabla fija ya no es la regla)', async () => {
    const t = setup();
    expect((await t.via009(QUOTA_KEY, '100')).value).toBe('100'); // 100 x 45 000 = 4 500 000 <= 5 000 000
  });

  it('[AD-17-32] el costo editable de BD manda: subir el costo del modelo activo por A2 hace que 009 rechace un cupo que antes cabia', async () => {
    const t = setup();
    await t.viaA2(QUOTA_KEY, 20);
    await t.viaA2(`scene.cost_micro_usd.${MODEL_25}`, 100_000);
    expect(await codeOf(t.via009(QUOTA_KEY, '51'))).toBe('ERR-ADMIN-SCENE-COST-CAP-EXCEEDED'); // 51 x 100 000 = 5 100 000
    expect((await t.via009(QUOTA_KEY, '50')).value).toBe('50');
  });

  it('[AD-17-29] las dos rutas dan el mismo veredicto para una matriz de valores con techo 2 000 000 (44 caben, 45 no)', async () => {
    for (const value of [1, 20, 44, 45, 100, 111, 5_000_000]) {
      const a = setup();
      await capAt2M(a);
      const b = setup();
      await capAt2M(b);
      const r009 = await codeOf(a.via009(QUOTA_KEY, String(value)));
      const rA2 = await codeOf(b.viaA2(QUOTA_KEY, value));
      expect({ value, code: r009 }).toEqual({ value, code: rA2 });
      expect(r009).toBe(value <= 44 ? 'OK' : 'ERR-ADMIN-SCENE-COST-CAP-EXCEEDED');
    }
  });

  it('[AD-17-29] el rango sintactico sigue antes que la regla en 009: 0 y 5 000 001 son ERR-SCHEMA-VALIDATION-FAILED, no COST-CAP', async () => {
    const t = setup();
    await capAt2M(t);
    expect(await codeOf(t.via009(QUOTA_KEY, '0'))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await codeOf(t.via009(QUOTA_KEY, '5000001'))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });

  it('[AD-17-32] el error de 009 no filtra cifras (techo, costo ni cupo)', async () => {
    const t = setup();
    await capAt2M(t);
    let text = '';
    try {
      await t.via009(QUOTA_KEY, '100');
    } catch (e) {
      text = JSON.stringify({ m: (e as Error).message, d: (e as { detail?: unknown }).detail });
    }
    expect(text).not.toMatch(/\d{5,}/);
  });
});
