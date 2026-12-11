import { describe, expect, it } from 'vitest';
import { readSceneLimits, effectiveCapOf } from '../../src/application/use-cases/scene-limits-runtime.ts';
import { ListSceneLimitsUseCase, PreviewSceneLimitUseCase, UpdateSceneLimitUseCase } from '../../src/application/use-cases/scene-limits-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { SCENE_LIMIT_INTEGER_KEYS } from '../../src/domain/platform/platform-parameters.ts';
import * as domain from '../../src/domain/scene/scene-limits.ts';
import { SCENE_LIMIT_CATALOG, SCENE_LIMITS_SEED, decideGenerationBlock, evaluateSceneSaveRule, isSpendCapReached } from '../../src/domain/scene/scene-limits.ts';
import type { MemoryState } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { canonicalState, createHarness } from '../fixtures/application-harness.ts';

/**
 * T2445 (Feature 017, Bloque I, punto B; PRUEBAS ROJAS hasta T2446/T2447; `/keymaker`): opcion U aprobada por Neo (Q17-I-01 = U; Enmienda 017-A, constitucion 3.12.0). Techo mensual UNICO de gasto
 * `scene.monthly_cap_micro_usd`, catalogo de 11 claves (se retira `scene.monthly_cap_absolute_micro_usd`), sin tope de politica de 5 USD en codigo (5 000 000 µUSD = semilla), cota tecnica de entero
 * seguro, fila absoluta de BD ignorada, regla `cupo x costo <= techo` y orden de bloqueo (AD-17-13/AD-17-14) intactos, auditoria sin valores e `If-Match` en cada cambio. Parte de cliente (texto y
 * confirmacion al superar 5 USD): `tests/unit/presentation/t2445-techo-unico-confirmacion-017.spec.ts`.
 * Contrato fijado para T2446/T2447: el dominio ya no exporta `SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD` ni usa `absoluteMicroUsd`; `SceneLimitValues` ya no tiene `absoluteMicroUsd`; el `max` del techo en el
 * catalogo es la cota tecnica `Number.MAX_SAFE_INTEGER`; `effectiveMonthlyCap` desaparece (el techo vigente es el valor de la fila).
 *
 * @implements REQ-ADM17-004, REQ-ADM17-005, REQ-ADM17-007, EDGE-017-022, EDGE-017-023, SC-017-024, AD-17-39, AD-17-40
 * Cubre SC-017-024
 */
const ADMIN = 'ad000000-0000-4000-8000-000000000001';
const WRITTEN = '2026-11-01T00:00:00.000Z';
const MODEL_25 = 'gemini-2.5-flash-image';
const CAP_KEY = 'scene.monthly_cap_micro_usd';
const ABS_KEY = 'scene.monthly_cap_absolute_micro_usd';
const QUOTA_KEY = 'scene.global_quota_max';
const COST_KEY = `scene.cost_micro_usd.${MODEL_25}`;
const HUNDRED_USD = 100_000_000;
const dmod = domain as unknown as Record<string, unknown>;

const setup = (rows: Record<string, string> = {}) => {
  const state: MemoryState = canonicalState();
  state.platformParameters = {
    'scene.provider_model': { value: MODEL_25, description: 'fixture', updatedAt: WRITTEN },
    // 023: el defecto de codigo de los costos pasa a 39 000 y 67 000; estas pruebas razonan con 45 000, asi que lo fijan por fila (como lo haria /admin).
    [COST_KEY]: { value: '45000', description: 'fixture', updatedAt: WRITTEN },
    ...Object.fromEntries(Object.entries(rows).map(([k, value]) => [k, { value, description: 'fixture', updatedAt: WRITTEN }])),
  };
  const h = createHarness(state);
  const deps: ApplicationDeps = h.deps;
  const list = () => new ListSceneLimitsUseCase(deps).execute();
  const put = async (key: string, value: unknown, ifMatch?: unknown) => new UpdateSceneLimitUseCase(deps).execute({ adminId: ADMIN, key, ifMatch: ifMatch ?? (await list()).etag, body: { value } });
  const preview = (key: string, value: number) => new PreviewSceneLimitUseCase(deps).execute({ body: { key, value } });
  const rowOf = async (key: string) => h.uow.runInTransaction((r) => r.adminParameters.find(key));
  const audits = () => (h.uow.snapshot().adminAudit ?? []).filter((a) => a.action === 'ADMIN_PARAMETER_UPDATE');
  return { list, put, preview, rowOf, audits };
};
const codeOf = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNKNOWN';
  }
};

describe('T2445 (1) techo de 100 USD sin cambios de codigo (REQ-ADM17-004, EDGE-017-022, SC-017-024)', () => {
  it('[1] evaluateSceneSaveRule acepta un techo de 100 000 000 µUSD con cupo 80 x 45 000 (sin tope duro)', () => {
    const r = evaluateSceneSaveRule({ monthlyCapMicroUsd: HUNDRED_USD, globalQuotaMax: 80, activeModel: MODEL_25, costs: { [MODEL_25]: 45_000 } });
    expect(r).toEqual({ accepted: true, fits: 2222, capacityMicroUsd: 3_600_000 });
  });

  it('[1] el PUT del techo a 100 000 000 se guarda (200), se lee igual en la lista y la lista muestra imagenes que caben contra ese techo', async () => {
    const t = setup();
    const saved = await t.put(CAP_KEY, HUNDRED_USD);
    expect(saved.item.value).toBe(HUNDRED_USD);
    const after = await t.list();
    expect(after.monthlyCapMicroUsd).toBe(HUNDRED_USD);
    expect(after.items.find((i) => i.key === CAP_KEY)?.value).toBe(HUNDRED_USD);
    expect(after.imagesFit.find((f) => f.model === MODEL_25)?.fits).toBe(2222);
  });

  it('[1] el item del techo no publica un maximo de politica: max = cota tecnica de entero seguro, nunca 5 000 000', async () => {
    const t = setup();
    const cap = (await t.list()).items.find((i) => i.key === CAP_KEY);
    expect(cap?.max).not.toBe(5_000_000);
    expect(cap?.max).toBe(Number.MAX_SAFE_INTEGER);
    expect(cap?.min).toBe(1);
  });

  it('[EDGE-017-017] [1] un techo de 5 000 001, 20 000 000 y 100 000 000 se acepta; ya no hay 422 por «supera el absoluto»', async () => {
    for (const value of [5_000_001, 20_000_000, HUNDRED_USD]) {
      const t = setup();
      expect(await codeOf(t.put(CAP_KEY, value)), String(value)).toBe('OK');
    }
  });

  it('[1] el runtime aplica el techo de 100 USD: readSceneLimits y effectiveCapOf devuelven 100 000 000 y el bloqueo por gasto usa ese techo', async () => {
    const limits = await readSceneLimits({} as never, { limits: { [CAP_KEY]: HUNDRED_USD } } as never);
    expect(limits.monthlyCapMicroUsd).toBe(HUNDRED_USD);
    expect(limits.invalidKeys).toEqual([]);
    expect(effectiveCapOf(limits)).toBe(HUNDRED_USD);
    expect(isSpendCapReached(5_000_000, effectiveCapOf(limits) as number, 45_000)).toBe(false);
    expect(isSpendCapReached(99_960_000, effectiveCapOf(limits) as number, 45_000)).toBe(true);
  });
});

describe('T2445 (2) catalogo de 14 claves (11 + 3 de admin 1.15.1) sin el techo absoluto (REQ-ADM17-005, AD-17-40)', () => {
  it('[2] SCENE_LIMIT_CATALOG tiene 14 claves y ninguna es scene.monthly_cap_absolute_micro_usd', () => {
    expect(SCENE_LIMIT_CATALOG).toHaveLength(14);
    expect(SCENE_LIMIT_CATALOG.map((e) => e.key)).not.toContain(ABS_KEY);
    expect(SCENE_LIMIT_CATALOG.some((e) => e.scope === 'PLATFORM_INSTANT' && e.unit === 'MICRO_USD')).toBe(false);
  });

  it('[2] la semilla tiene 14 claves, sin el absoluto, y el techo sembrado sigue en 5 000 000 (semilla, no maximo)', () => {
    expect(Object.keys(SCENE_LIMITS_SEED)).toHaveLength(14);
    expect(SCENE_LIMITS_SEED).not.toHaveProperty(ABS_KEY);
    expect(SCENE_LIMITS_SEED[CAP_KEY]).toBe(5_000_000);
  });

  it('[2] el dominio ya no exporta SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD ni effectiveMonthlyCap', () => {
    expect(dmod['SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD']).toBeUndefined();
    expect(dmod['effectiveMonthlyCap']).toBeUndefined();
  });

  it('[2] ListSceneLimits devuelve 14 items, sin la clave absoluta', async () => {
    const t = setup();
    const keys = (await t.list()).items.map((i) => i.key);
    expect(keys).toHaveLength(14);
    expect(keys).not.toContain(ABS_KEY);
  });

  it('[2] el PUT a la clave retirada es 422 (fuera de catalogo) sin escribir ni auditar', async () => {
    const t = setup();
    expect(await codeOf(t.put(ABS_KEY, 5_000_000))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await t.rowOf(ABS_KEY)).toBeNull();
    expect(t.audits()).toHaveLength(0);
  });
});

describe('T2445 (2b) las capas que listan claves enteras tambien quedan en 13 enteras + 1 periodo', () => {
  it('[2] SCENE_LIMIT_INTEGER_KEYS (platform-parameters, getInt) = 13 claves enteras y sin el absoluto', () => {
    expect(SCENE_LIMIT_INTEGER_KEYS).toHaveLength(13);
    expect(SCENE_LIMIT_INTEGER_KEYS as readonly string[]).not.toContain(ABS_KEY);
    expect(SCENE_LIMIT_INTEGER_KEYS as readonly string[]).toContain(CAP_KEY);
  });
});

describe('T2445 (3) la fila absoluta en BD se ignora (EDGE-017-023)', () => {
  it('[3] con la fila absoluta = 1 000 000 en BD, la lista no la lee: techo vigente 5 000 000 y 11 items', async () => {
    const t = setup({ [ABS_KEY]: '1000000' });
    const l = await t.list();
    expect(l.monthlyCapMicroUsd).toBe(5_000_000);
    expect(l.items.map((i) => i.key)).not.toContain(ABS_KEY);
  });

  it('[EDGE-017-019] [3] con la fila absoluta = 1 000 000 en BD se puede subir el techo a 100 USD y no hay invariante techo <= absoluto', async () => {
    const t = setup({ [ABS_KEY]: '1000000' });
    expect(await codeOf(t.put(CAP_KEY, HUNDRED_USD))).toBe('OK');
    expect((await t.list()).monthlyCapMicroUsd).toBe(HUNDRED_USD);
    expect((await t.rowOf(ABS_KEY))?.value).toBe('1000000'); // inerte: ni se lee ni se borra
  });

  it('[EDGE-017-018] [3] el runtime ignora la fila absoluta: ni la expone (sin absoluteMicroUsd) ni la cuenta como invalida, aunque sea basura', async () => {
    for (const raw of [1_000_000, 'basura', -5, 999_999_999_999]) {
      const limits = await readSceneLimits({} as never, { limits: { [CAP_KEY]: 3_000_000, [ABS_KEY]: raw } } as never);
      expect(limits, String(raw)).not.toHaveProperty('absoluteMicroUsd');
      expect(limits.invalidKeys, String(raw)).toEqual([]);
      expect(effectiveCapOf(limits), String(raw)).toBe(3_000_000);
    }
  });
});

describe('T2445 (5) cota tecnica de entero seguro, sin tope de politica (REQ-ADM17-004)', () => {
  it('[5] el catalogo fija max del techo = Number.MAX_SAFE_INTEGER y min = 1; ninguna entrada MICRO_USD de techo usa 5 000 000 como max', () => {
    const cap = SCENE_LIMIT_CATALOG.find((e) => e.key === CAP_KEY);
    expect(cap).toMatchObject({ min: 1, max: Number.MAX_SAFE_INTEGER, unit: 'MICRO_USD', scope: 'PLATFORM_MONTH' });
    expect(SCENE_LIMIT_CATALOG.filter((e) => e.max === 5_000_000).map((e) => e.key)).toEqual([QUOTA_KEY, 'scene.global_period_quota_max']); // los cupos globales (mensual y por periodo, 023) conservan el rango 1..5 000 000 (AD-17-26)
  });

  it('[5] el servidor rechaza 0, negativo, decimal, texto y mas alla del entero seguro con 422; acepta exactamente MAX_SAFE_INTEGER solo si la regla lo permite', async () => {
    for (const bad of [0, -1, 1.5, '100', null, Number.MAX_SAFE_INTEGER + 1, Infinity]) {
      const t = setup();
      expect(await codeOf(t.put(CAP_KEY, bad)), String(bad)).toBe('ERR-SCHEMA-VALIDATION-FAILED');
      expect(t.audits()).toHaveLength(0);
    }
    const ok = setup();
    expect(await codeOf(ok.put(CAP_KEY, Number.MAX_SAFE_INTEGER))).toBe('OK');
  });
});

describe('T2445 (6) regla cupo x costo <= techo y orden de bloqueo conservados (REQ-ADM17-007, AD-17-13, AD-17-14)', () => {
  it('[6] con techo 100 USD, un cupo 2222 x 45 000 = 99 990 000 cabe y 2223 no (422 COST-CAP con fits 2222); el cupo sigue limitado a 5 000 000', async () => {
    const t = setup();
    await t.put(CAP_KEY, HUNDRED_USD);
    expect(await codeOf(t.put(QUOTA_KEY, 2222))).toBe('OK');
    expect(await codeOf(t.put(QUOTA_KEY, 2223))).toBe('ERR-ADMIN-SCENE-COST-CAP-EXCEEDED');
    expect(await codeOf(t.put(QUOTA_KEY, 5_000_001))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });

  it('[6] bajar el techo por debajo de cupo x costo se rechaza (422 COST-CAP) sin escribir ni auditar; subir el costo del modelo activo tambien', async () => {
    const t = setup();
    await t.put(CAP_KEY, HUNDRED_USD);
    await t.put(QUOTA_KEY, 2000); // 2000 x 45 000 = 90 000 000
    const audits = t.audits().length;
    expect(await codeOf(t.put(CAP_KEY, 89_999_999))).toBe('ERR-ADMIN-SCENE-COST-CAP-EXCEEDED');
    expect((await t.rowOf(CAP_KEY))?.value).toBe(String(HUNDRED_USD));
    expect(await codeOf(t.put(COST_KEY, 50_001))).toBe('ERR-ADMIN-SCENE-COST-CAP-EXCEEDED'); // 2000 x 50 001 > 100 000 000
    expect(t.audits()).toHaveLength(audits);
  });

  it('[6] evaluateSceneSaveRule: frontera exacta cupo x costo == techo se acepta; +1 no; el costo de un modelo no activo no interviene', () => {
    const base = { globalQuotaMax: 80, activeModel: MODEL_25, costs: { [MODEL_25]: 45_000, 'gemini-3.1-flash-image': 900_000 } };
    expect(evaluateSceneSaveRule({ ...base, monthlyCapMicroUsd: 3_600_000 }).accepted).toBe(true);
    expect(evaluateSceneSaveRule({ ...base, monthlyCapMicroUsd: 3_599_999 }).accepted).toBe(false);
    expect(evaluateSceneSaveRule({ ...base, monthlyCapMicroUsd: 0 }).accepted).toBe(false);
  });

  it('[6] el orden de bloqueo no cambia: techo USD -> cupo global -> cuota propia -> cooldown -> fallos -> cerrados -> actor', () => {
    const all = { spendCapReached: true, globalExhausted: true, userQuotaRemaining: 0, cooldownActive: true, failedLimit: true, closedLimit: true, actorLimit: true };
    const order: [string, Partial<typeof all>][] = [
      ['ERR-SCENE-SPEND-CAP-REACHED', {}],
      ['ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED', { spendCapReached: false }],
      ['ERR-SCENE-QUOTA-EXCEEDED', { spendCapReached: false, globalExhausted: false }],
      ['ERR-SCENE-COOLDOWN-ACTIVE', { spendCapReached: false, globalExhausted: false, userQuotaRemaining: 1 }],
      ['ERR-SCENE-FAILED-LIMIT', { spendCapReached: false, globalExhausted: false, userQuotaRemaining: 1, cooldownActive: false }],
      ['ERR-SCENE-CLOSED-LIMIT', { spendCapReached: false, globalExhausted: false, userQuotaRemaining: 1, cooldownActive: false, failedLimit: false }],
      ['ERR-SCENE-ACTOR-LIMIT', { spendCapReached: false, globalExhausted: false, userQuotaRemaining: 1, cooldownActive: false, failedLimit: false, closedLimit: false }],
    ];
    for (const [code, over] of order) expect(decideGenerationBlock({ ...all, ...over })?.code).toBe(code);
  });

  it('[6] la vista previa usa el techo de BD sin absoluto: con la fila absoluta en 1 000 000 y techo 100 USD, 2000 imagenes se aceptan', async () => {
    const t = setup({ [ABS_KEY]: '1000000', [CAP_KEY]: String(HUNDRED_USD) });
    const p = await t.preview(QUOTA_KEY, 2000);
    expect(p).toMatchObject({ accepted: true, monthlyCapMicroUsd: HUNDRED_USD, capacityMicroUsd: 90_000_000 });
  });
});

describe('T2445 auditoria e If-Match en el cambio del techo (REQ-ADM17-007; salvaguardas a..f)', () => {
  it('[audit] subir el techo a 100 USD audita UNA entrada ADMIN_PARAMETER_UPDATE con id del admin y clave, sin el valor', async () => {
    const t = setup();
    await t.put(CAP_KEY, HUNDRED_USD);
    const entries = t.audits();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ adminId: ADMIN, objectRef: CAP_KEY, action: 'ADMIN_PARAMETER_UPDATE' });
    expect(JSON.stringify(entries[0])).not.toMatch(/100000000|100,00/);
  });

  it('[audit] If-Match viejo (412) o mal formado (422): sin escribir ni auditar el techo', async () => {
    const t = setup();
    const stale = (await t.list()).etag;
    await t.put('scene.limit.max_pets', 6); // cambia el etag
    const audits = t.audits().length;
    expect(await codeOf(t.put(CAP_KEY, HUNDRED_USD, stale))).toBe('ERR-ADMIN-PARAMETER-PRECONDITION-FAILED');
    expect(await codeOf(t.put(CAP_KEY, HUNDRED_USD, 'sin-comillas'))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect((await t.rowOf(CAP_KEY)) ?? null).toBeNull();
    expect(t.audits()).toHaveLength(audits);
  });

  it('[audit] el etag de la lista no depende de la fila absoluta retirada: cambiar solo esa fila no invalida el If-Match del techo', async () => {
    const a = setup();
    const b = setup({ [ABS_KEY]: '1000000' });
    expect((await a.list()).etag).toBe((await b.list()).etag);
  });
});
