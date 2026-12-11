import { describe, expect, it } from 'vitest';
import { BLOCK_ORDER, LIMIT_KEYS, LIMIT_SCOPE, SCENE_LIMITS_MODULE as M, SEED_VALUES, constant, fn, loadModule } from '../fixtures/scene-limits-a2-017.ts';

/**
 * T2403 (Feature 017, Bloque A2, GH #119; PRUEBAS ROJAS hasta T2410; `/keymaker`): dominio puro `domain/scene/scene-limits` (a crear en T2410): catalogo cerrado de 11 claves con rango, defecto y alcance;
 * `T_GEN`/`T_LEASE` ausentes; techo unico sin tope de politica (T2447: cota tecnica de entero seguro); REGLA DE GUARDADO `cupo x costo del modelo activo <= techo` con los tres valores; ventanas de la cuota propia y renovacion; orden de verificacion
 * techo -> cupo global -> cuota propia -> antiabuso (un codigo por causa); gasto del mes solo de costos por intento con la referencia del Anexo A para intentos previos. Oraculo: `scene-limits.schema.json`
 * (`LimitKey`, `LimitScope`, `LimitPreviewResult`) y `error-catalog.json` (A2). Rojas por modulo ausente (`scene-limits.ts` no existe).
 *
 * @implements REQ-BUG17-004, REQ-BUG17-005, REQ-BUG17-006, REQ-BUG17-007, REQ-BUG17-008, REQ-BUG17-009, REQ-BUG17-010, INV-BUG17-004, INV-BUG17-006, EDGE-017-008, EDGE-017-010, EDGE-017-011, EDGE-017-013
 * Cubre SC-017-012, SC-017-015, SC-017-020; ERR-SCENE-SPEND-CAP-REACHED, ERR-SCENE-COOLDOWN-ACTIVE, ERR-SCENE-FAILED-LIMIT, ERR-SCENE-CLOSED-LIMIT, ERR-SCENE-ACTOR-LIMIT
 */
interface CatalogEntry { key: string; unit: string; scope: string; defaultValue: number | string; min: number | null; max: number | null }
interface SaveRule { accepted: boolean; fits: number; capacityMicroUsd: number }
type SaveRuleInput = { monthlyCapMicroUsd: number; globalQuotaMax: number; activeModel: string; costs: Record<string, number> };

const COSTS = { 'gemini-2.5-flash-image': 45_000, 'gemini-3.1-flash-image': 75_000 };
const saveRule = async (input: SaveRuleInput): Promise<SaveRule> => (await fn<SaveRule>(M, 'evaluateSceneSaveRule'))(input as never);
const base: SaveRuleInput = { monthlyCapMicroUsd: 5_000_000, globalQuotaMax: 80, activeModel: 'gemini-2.5-flash-image', costs: COSTS };

/** Semilla vigente del codigo desde 023 (admin-parameters 1.15.1 (g)): los costos pasan a 0,039 y 0,067 USD y el cupo global a 74 (1.15.2); el fixture conserva 45 000 y 75 000 para las pruebas de generacion. */
const CODE_SEED = { ...SEED_VALUES, 'scene.global_quota_max': 74, 'scene.cost_micro_usd.gemini-2.5-flash-image': 39_000, 'scene.cost_micro_usd.gemini-3.1-flash-image': 67_000 };

describe('T2403 catalogo cerrado de 14 claves (INV-BUG17-006 enmendada por admin-parameters 1.15.1, SC-017-012)', () => {
  it('[INV-BUG17-006][REQ-BUG17-009] el catalogo tiene EXACTAMENTE las 14 claves del contrato (11 originales + 3 de 1.15.1), sin T_GEN ni T_LEASE, cada una con unidad, alcance, defecto y rango', async () => {
    const catalog = await constant<readonly CatalogEntry[]>(M, 'SCENE_LIMIT_CATALOG');
    expect(catalog.map((e) => e.key).sort()).toEqual([...LIMIT_KEYS].sort());
    expect(catalog.map((e) => e.key).filter((k) => /t_gen|t_lease|gen_timeout|lease/i.test(k))).toEqual([]);
    for (const entry of catalog) {
      expect(entry.scope, entry.key).toBe(LIMIT_SCOPE[entry.key as keyof typeof LIMIT_SCOPE]);
      expect(entry.defaultValue, entry.key).toEqual(CODE_SEED[entry.key as keyof typeof CODE_SEED]);
    }
  });

  it('[REQ-BUG17-005][REQ-BUG17-008] rangos del contrato: costo por modelo 1..1 000 000, techo 1..MAX_SAFE_INTEGER (T2447, sin tope de politica), cuota por usuario 1..50, periodo DAY|WEEK|MONTH', async () => {
    const catalog = await constant<readonly CatalogEntry[]>(M, 'SCENE_LIMIT_CATALOG');
    const by = (k: string) => catalog.find((e) => e.key === k);
    expect([by('scene.cost_micro_usd.gemini-2.5-flash-image')?.min, by('scene.cost_micro_usd.gemini-2.5-flash-image')?.max]).toEqual([1, 1_000_000]);
    expect([by('scene.cost_micro_usd.gemini-3.1-flash-image')?.min, by('scene.cost_micro_usd.gemini-3.1-flash-image')?.max]).toEqual([1, 1_000_000]);
    expect([by('scene.monthly_cap_micro_usd')?.min, by('scene.monthly_cap_micro_usd')?.max]).toEqual([1, Number.MAX_SAFE_INTEGER]);
    expect(by('scene.monthly_cap_absolute_micro_usd')).toBeUndefined();
    expect([by('scene.user_quota.max')?.min, by('scene.user_quota.max')?.max]).toEqual([1, 50]);
    expect(by('scene.user_quota.period')?.unit).toBe('PERIOD');
  });

  it('[AD-17-39] ya no existe el techo absoluto de codigo (T2447, Enmienda 017-A): 5 000 000 µUSD es solo la semilla', async () => {
    const mod = await loadModule<Record<string, unknown>>(M);
    expect(mod['SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD']).toBeUndefined();
  });

  it('[EDGE-017-008][REQ-BUG17-006] la semilla unica SCENE_LIMITS_SEED es la de Neo (cupo 74, techo 5 USD, costos 39 000 y 67 000 desde 023) y cumple la propia regla de guardado', async () => {
    const seed = await constant<Record<string, number | string>>(M, 'SCENE_LIMITS_SEED');
    expect(seed).toEqual(CODE_SEED);
    const result = await saveRule({ monthlyCapMicroUsd: 5_000_000, globalQuotaMax: Number(seed['scene.global_quota_max']), activeModel: 'gemini-2.5-flash-image', costs: { 'gemini-2.5-flash-image': 39_000, 'gemini-3.1-flash-image': 67_000 } });
    expect(result).toMatchObject({ accepted: true, capacityMicroUsd: 2_886_000 });
  });
});

describe('T2403 regla de guardado con los tres valores (REQ-BUG17-007, SC-017-015)', () => {
  it('[SC-017-015] la semilla (80 x 45 000 = 3 600 000 <= 5 000 000) se acepta y caben floor(5 000 000 / 45 000) = 111 imagenes', async () => {
    expect(await saveRule(base)).toEqual(expect.objectContaining({ accepted: true, fits: 111, capacityMicroUsd: 3_600_000 }));
  });

  it('[SC-017-015][EDGE-017-008] el 250 pedido originalmente (250 x 45 000 = 11 250 000 > 5 000 000) se RECHAZA y el aviso dice cuantas caben (111)', async () => {
    expect(await saveRule({ ...base, globalQuotaMax: 250 })).toEqual(expect.objectContaining({ accepted: false, fits: 111, capacityMicroUsd: 11_250_000 }));
  });

  it('[SC-017-015] frontera exacta: cupo x costo == techo se acepta; un cupo mas se rechaza (cupo 100 x 50 000 = 5 000 000)', async () => {
    const edge = { ...base, costs: { ...COSTS, 'gemini-2.5-flash-image': 50_000 } };
    expect(await saveRule({ ...edge, globalQuotaMax: 100 })).toEqual(expect.objectContaining({ accepted: true, fits: 100, capacityMicroUsd: 5_000_000 }));
    expect(await saveRule({ ...edge, globalQuotaMax: 101 })).toEqual(expect.objectContaining({ accepted: false, fits: 100 }));
  });

  it('[SC-017-015] bajar el techo por debajo de cupo x costo se rechaza; subir el costo del modelo ACTIVO hasta superar el techo se rechaza', async () => {
    expect((await saveRule({ ...base, monthlyCapMicroUsd: 3_599_999 })).accepted).toBe(false);
    expect((await saveRule({ ...base, monthlyCapMicroUsd: 3_600_000 })).accepted).toBe(true);
    expect((await saveRule({ ...base, costs: { ...COSTS, 'gemini-2.5-flash-image': 62_501 } })).accepted).toBe(false);
  });

  it('[SC-017-015][Q17-A2-06] cambio de modelo activo: con 80 imagenes, el modelo de 75 000 (6 000 000) se rechaza y el de 45 000 se acepta; el costo del modelo NO activo no interviene', async () => {
    expect((await saveRule({ ...base, activeModel: 'gemini-3.1-flash-image' })).accepted).toBe(false);
    expect(await saveRule({ ...base, activeModel: 'gemini-3.1-flash-image', globalQuotaMax: 66 })).toEqual(expect.objectContaining({ accepted: true, fits: 66, capacityMicroUsd: 4_950_000 }));
    expect((await saveRule({ ...base, costs: { ...COSTS, 'gemini-3.1-flash-image': 900_000 } })).accepted).toBe(true);
  });

  it('[AD-17-39] un techo propuesto sobre 5 000 000 se ACEPTA si cupo x costo lo cumple (sin tope de politica); 0 sigue rechazado', async () => {
    expect((await saveRule({ ...base, monthlyCapMicroUsd: 5_000_001 })).accepted).toBe(true);
    expect((await saveRule({ ...base, monthlyCapMicroUsd: 0 })).accepted).toBe(false);
  });
});

describe('T2403 ventanas de la cuota propia (REQ-BUG17-008, EDGE-017-013)', () => {
  type Win = { windowKey: string; resetsAt: string };
  const win = async (period: string, today: string): Promise<Win> => (await fn<Win>(M, 'userQuotaWindow'))(period as never, today as never, -300 as never);

  it('[REQ-BUG17-008] DAY, WEEK y MONTH (America/Bogota): clave de periodo y renovacion al inicio del siguiente (00:00 local = 05:00Z)', async () => {
    expect(await win('DAY', '2026-11-30')).toEqual({ windowKey: '2026-11-30', resetsAt: '2026-12-01T05:00:00.000Z' });
    expect(await win('WEEK', '2026-11-30')).toEqual({ windowKey: '2026-W49', resetsAt: '2026-12-07T05:00:00.000Z' });
    expect(await win('MONTH', '2026-11-30')).toEqual({ windowKey: '2026-11', resetsAt: '2026-12-01T05:00:00.000Z' });
  });

  it('[EDGE-017-013] cambiar el periodo a mitad de ventana da otra clave: el contador efectivo parte de cero', async () => {
    expect((await win('MONTH', '2026-11-15')).windowKey).not.toBe((await win('DAY', '2026-11-15')).windowKey);
  });
});

describe('T2403 orden de verificacion y un codigo por causa (REQ-BUG17-010, SC-017-013)', () => {
  type Block = { code: string; status: number } | null;
  const free = { spendCapReached: false, globalExhausted: false, userQuotaRemaining: 3, cooldownActive: false, failedLimit: false, closedLimit: false, actorLimit: false };
  const decide = async (input: Record<string, unknown>): Promise<Block> => (await fn<Block>(M, 'decideGenerationBlock'))({ ...free, ...input } as never);

  it('[SC-017-013] sin ninguna causa no hay bloqueo', async () => {
    expect(await decide({})).toBeNull();
  });

  it('[SC-017-013] cada causa devuelve su propio codigo; 409 para techo/cupo/cuota y 429 para las cuatro de antiabuso (ERR-SCENE-SPEND-CAP-REACHED, COOLDOWN-ACTIVE, FAILED-LIMIT, CLOSED-LIMIT, ACTOR-LIMIT)', async () => {
    expect(await decide({ spendCapReached: true })).toMatchObject({ code: 'ERR-SCENE-SPEND-CAP-REACHED', status: 409 });
    expect(await decide({ globalExhausted: true })).toMatchObject({ code: 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED', status: 409 });
    expect(await decide({ userQuotaRemaining: 0 })).toMatchObject({ code: 'ERR-SCENE-QUOTA-EXCEEDED', status: 409 });
    expect(await decide({ cooldownActive: true })).toMatchObject({ code: 'ERR-SCENE-COOLDOWN-ACTIVE', status: 429 });
    expect(await decide({ failedLimit: true })).toMatchObject({ code: 'ERR-SCENE-FAILED-LIMIT', status: 429 });
    expect(await decide({ closedLimit: true })).toMatchObject({ code: 'ERR-SCENE-CLOSED-LIMIT', status: 429 });
    expect(await decide({ actorLimit: true })).toMatchObject({ code: 'ERR-SCENE-ACTOR-LIMIT', status: 429 });
  });

  it('[REQ-BUG17-010][AD-17-13] con todas las causas a la vez gana cada una en su orden: techo -> cupo global -> cuota propia -> antiabuso (cooldown, fallos, cerrados, actor)', async () => {
    const all = { spendCapReached: true, globalExhausted: true, userQuotaRemaining: 0, cooldownActive: true, failedLimit: true, closedLimit: true, actorLimit: true };
    const seen: string[] = [];
    const current: Record<string, unknown> = { ...all };
    const drop: Array<[string, unknown]> = [['spendCapReached', false], ['globalExhausted', false], ['userQuotaRemaining', 3], ['cooldownActive', false], ['failedLimit', false], ['closedLimit', false], ['actorLimit', false]];
    for (const [field, off] of drop) {
      seen.push(((await decide(current)) as { code: string } | null)?.code ?? 'NONE');
      current[field] = off;
    }
    expect(seen).toEqual([...BLOCK_ORDER]);
  });
});

describe('T2403 gasto del mes solo de costos por intento (INV-BUG17-004, EDGE-017-010, EDGE-017-011, SC-017-020)', () => {
  type Attempt = { providerModel: string | null; providerCallStartedAt: string | null; providerCostMicroUsd: number | null };
  const spend = async (attempts: Attempt[]): Promise<number> => (await fn<number>(M, 'sceneMonthSpend'))(attempts as never, COSTS as never);
  const call = (model: string, cost: number | null): Attempt => ({ providerModel: model, providerCallStartedAt: '2026-11-10T10:00:00.000Z', providerCostMicroUsd: cost });

  it('[EDGE-017-011][SC-017-020] el costo cambia entre dos intentos: cada uno suma el que guardo (45 000 + 50 000), no el vigente', async () => {
    expect(await spend([call('gemini-2.5-flash-image', 45_000), call('gemini-2.5-flash-image', 50_000)])).toBe(95_000);
  });

  it('[INV-BUG17-004] un intento previo a la migracion (costo NULL) se lee con la referencia del Anexo A de SU modelo; los intentos sin llamada no suman', async () => {
    const noCall: Attempt = { providerModel: 'gemini-3.1-flash-image', providerCallStartedAt: null, providerCostMicroUsd: null };
    expect(await spend([call('gemini-3.1-flash-image', null), call('gemini-2.5-flash-image', null), noCall])).toBe(67_000 + 39_000);
  });

  it('[EDGE-017-010] bajar el techo bajo el gasto acumulado es valido para guardar (la regla usa cupo x costo) y deja el techo alcanzado: gasto + costo > techo => spendCapReached', async () => {
    const reached = (await fn<boolean>(M, 'isSpendCapReached'))(95_000 as never, 90_000 as never, 45_000 as never);
    expect(reached).toBe(true);
    expect((await fn<boolean>(M, 'isSpendCapReached'))(0 as never, 90_000 as never, 45_000 as never)).toBe(false);
  });

  it('[REQ-BUG17-004][EDGE-017-010] frontera exacta de la regla gasto + costo > techo (args: gasto, techo, costo): gasto + costo == techo se ACEPTA; gasto + costo == techo + 1 se RECHAZA', async () => {
    const reached = await fn<boolean>(M, 'isSpendCapReached');
    expect(reached(45_000 as never, 90_000 as never, 45_000 as never)).toBe(false);
    expect(reached(45_001 as never, 90_000 as never, 45_000 as never)).toBe(true);
    expect(reached(4_955_000 as never, 5_000_000 as never, 45_000 as never)).toBe(false);
    expect(reached(4_955_001 as never, 5_000_000 as never, 45_000 as never)).toBe(true);
  });
});

describe('T2403 techo unico sin absoluto operativo (AD-17-39/40, reemplaza AD-17-27 de A2)', () => {
  it('[AD-17-40] effectiveMonthlyCap desaparece: el techo vigente es el valor de la fila', async () => {
    const mod = await loadModule<Record<string, unknown>>(M);
    expect(mod['effectiveMonthlyCap']).toBeUndefined();
  });

  it('[AD-17-39] la regla de guardado ignora un absoluteMicroUsd heredado: techo 4 000 000 con cupo 80 x 45 000 se acepta', async () => {
    expect((await saveRule({ ...base, monthlyCapMicroUsd: 4_000_000, absoluteMicroUsd: 3_600_000 } as never)).accepted).toBe(true);
  });
});
