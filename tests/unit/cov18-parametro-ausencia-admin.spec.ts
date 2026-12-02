import { afterEach, describe, expect, it } from 'vitest';
import { UpdateAdminParameterUseCase, parameterEtag } from '../../src/application/use-cases/admin-parameter-use-cases.ts';
import { ABSENCE_MIN_INACTIVE_DAYS_KEY } from '../../src/domain/platform/platform-parameters.ts';
import { ENGINE_FACTORIES, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de admin-parameter-use-cases (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): cuerpo y precondición del parámetro de ausencia.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const ADMIN = 'a0000000-0000-4000-8000-000000000001';
async function failure(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    const e = error as { code?: string; field?: string };
    return `${e.code}:${e.field ?? ''}`;
  }
}

describe('parámetro de días mínimos de ausencia', () => {
  it('valida el cuerpo, exige motivo al bajar el umbral y la precondición del etag', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    engine.setNow('2026-11-26T10:00:00.000Z');
    const use = new UpdateAdminParameterUseCase(engine.deps);
    const etag = parameterEtag(ABSENCE_MIN_INACTIVE_DAYS_KEY, null);
    const call = (body: unknown, ifMatch: unknown = etag) => use.execute({ adminId: ADMIN, key: ABSENCE_MIN_INACTIVE_DAYS_KEY, ifMatch, body });
    expect(await failure(use.execute({ adminId: ADMIN, key: 'no.existe', ifMatch: etag, body: {} }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:key');
    expect(await failure(call({ value: 40 }, 'sin-comillas'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:If-Match');
    expect(await failure(call([40]))).toBe('ERR-SCHEMA-VALIDATION-FAILED:value');
    expect(await failure(call({ value: 40, otro: 1 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:value');
    expect(await failure(call({ value: 40, reason: 7 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:reason');
    expect(await failure(call({ value: 40, reason: 'r'.repeat(501) }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:reason');
    expect(await failure(call({ value: 'cuarenta' }))).toBe('ERR-ADM15-PARAM-OUT-OF-RANGE:');
    expect(await failure(call({ value: 1 }))).toBe('ERR-ADM15-PARAM-OUT-OF-RANGE:');
    expect(await failure(call({ value: 20 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:reason');
    expect(await failure(call({ value: 40 }, '"00000000000000000000000000000000"'))).toBe('ERR-ADMIN-PARAMETER-PRECONDITION-FAILED:');
    const view = await call({ value: 40, reason: '   ' });
    expect(view).toMatchObject({ key: ABSENCE_MIN_INACTIVE_DAYS_KEY, value: '40' });
    const stored = await engine.run((r) => r.adminParameters.find(ABSENCE_MIN_INACTIVE_DAYS_KEY));
    expect(stored?.value).toBe('40');
    const lowered = await use.execute({ adminId: ADMIN, key: ABSENCE_MIN_INACTIVE_DAYS_KEY, ifMatch: parameterEtag(ABSENCE_MIN_INACTIVE_DAYS_KEY, stored!), body: { value: 20, reason: 'ajuste operativo' } });
    expect(lowered).toMatchObject({ value: '20' });
  });
});
