import { afterEach, describe, expect, it } from 'vitest';
import { PreviewSceneLimitUseCase, effectiveSceneLimit } from '../../src/application/use-cases/scene-limits-use-cases.ts';
import { SCENE_LIMIT_CATALOG } from '../../src/domain/scene/scene-limits.ts';
import { ENGINE_FACTORIES, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de scene-limits-use-cases (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): valor efectivo ante filas crudas inválidas y validación de la vista previa.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
async function failure(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    const e = error as { code?: string; field?: string };
    return `${e.code}:${e.field ?? ''}`;
  }
}
const period = SCENE_LIMIT_CATALOG.find((e) => e.unit === 'PERIOD')!;
const integer = SCENE_LIMIT_CATALOG.find((e) => e.unit !== 'PERIOD')!;

describe('valor efectivo de un límite de escena', () => {
  it('una fila ausente, mal formada o fuera de rango cae al valor por defecto y una válida se respeta', () => {
    expect(effectiveSceneLimit(period, null)).toBe(period.defaultValue);
    expect(effectiveSceneLimit(period, 'YEAR')).toBe(period.defaultValue);
    expect(effectiveSceneLimit(period, 'WEEK')).toBe('WEEK');
    expect(effectiveSceneLimit(integer, '007')).toBe(integer.defaultValue);
    expect(effectiveSceneLimit(integer, String((integer.max as number) + 1))).toBe(integer.defaultValue);
    expect(effectiveSceneLimit(integer, String((integer.min as number) - 1))).toBe(integer.defaultValue);
    expect(effectiveSceneLimit(integer, String(integer.min as number))).toBe(integer.min);
  });
});

describe('vista previa de un límite', () => {
  it('rechaza cuerpos que no son objeto, claves no textuales o inexistentes y valores fuera de tipo o rango', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    const use = new PreviewSceneLimitUseCase(engine.deps);
    const call = (body: unknown) => use.execute({ body });
    expect(await failure(call([1]))).toBe('ERR-SCHEMA-VALIDATION-FAILED:value');
    expect(await failure(call({ value: 1, key: 5 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:key');
    expect(await failure(call({ value: 1, key: 'no.existe' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:key');
    expect(await failure(call({ value: 'DAY', key: integer.key }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:value');
    expect(await failure(call({ value: 'YEAR', key: period.key }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:value');
    expect(await failure(call({ value: (integer.max as number) + 1, key: integer.key }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:value');
    expect(await failure(call({ value: integer.min, key: integer.key, otro: 1 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:value');
    const ok = await call({ value: integer.min, key: integer.key });
    expect(ok).toMatchObject({ accepted: expect.any(Boolean), fits: expect.any(Number) });
  });
});
