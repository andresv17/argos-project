import { describe, expect, it } from 'vitest';
import { canonicalBreedName } from '../../src/domain/scene/breed-names.ts';
import { parseInputsSnapshot } from '../../src/domain/scene/inputs-snapshot.ts';
import { speciesWord } from '../../src/domain/scene/pet-phrases.ts';
import { deriveLocation, resolveSceneProviderParameters, SceneParameterError } from '../../src/domain/scene/provider-parameters.ts';
import { evaluateSceneSaveRule, evaluateUserAttemptLimits } from '../../src/domain/scene/scene-limits.ts';
import { assertLifeStatusInvariant, isStoredPetProfile } from '../../src/domain/pet/pet-invariants.ts';
import { assertWeightWithinSpeciesLimits } from '../../src/domain/records/weight-limits.ts';

/**
 * Cobertura de ramas de dominio de escenas y mascotas (Feature 018, Bloque C, T2581; REQ-COV18-001, REQ-COV18-003).
 * @implements REQ-COV18-001, REQ-COV18-003
 */
describe('escena: nombres, especies y parámetros', () => {
  it('un código de raza desconocido, nulo o no textual no tiene nombre canónico y la especie desconocida se llama «animal»', () => {
    expect(canonicalBreedName(null)).toBeNull();
    expect(canonicalBreedName('NO_EXISTE')).toBeNull();
    expect(canonicalBreedName('constructor')).toBeNull();
    expect(speciesWord('OTHER')).toBe('other');
    expect(speciesWord('DRAGON')).toBe('animal');
  });
  it('la región solo existe para Vertex con un modelo con coste y una fila de modelo desconocida rechaza el arranque', () => {
    expect(deriveLocation('gemini-api', 'gemini-2.5-flash-image')).toBeNull();
    expect(deriveLocation('vertex', 'modelo-sin-coste')).toBeNull();
    const sources = (model: string | null, quota: string | null) => ({ db: { globalQuotaMax: quota, model }, env: { globalQuotaMax: null, model: null } });
    expect(() => resolveSceneProviderParameters(sources('modelo-sin-coste', null))).toThrow(SceneParameterError);
    expect(resolveSceneProviderParameters(sources(null, null)).location).toBe('us-central1');
  });
  it('la regla de guardado rechaza un modelo sin costo o con costo no entero', () => {
    const base = { monthlyCapMicroUsd: 1000, globalQuotaMax: 10, activeModel: 'm' };
    expect(evaluateSceneSaveRule({ ...base, costs: {} })).toEqual({ accepted: false, fits: 0, capacityMicroUsd: 0 });
    expect(evaluateSceneSaveRule({ ...base, costs: { m: 1.5 } }).accepted).toBe(false);
    expect(evaluateSceneSaveRule({ ...base, costs: { m: 0 } }).accepted).toBe(false);
    expect(evaluateSceneSaveRule({ ...base, costs: { m: 10 } })).toMatchObject({ accepted: true, fits: 100, capacityMicroUsd: 100 });
  });
  it('el reintento de la ventana sin intento previo es la ventana completa', () => {
    const limits = { now: '2026-11-26T10:00:00.000Z', cooldownSeconds: 0, lastStartedAt: null, lastOutcome: null, failed: { count: 0, oldestAt: null, max: 3 }, closedWithoutCall: { count: 0, oldestAt: null, max: 3 }, actor: { count: 5, oldestAt: null, max: 5 } };
    const verdict = evaluateUserAttemptLimits(limits);
    expect(verdict).toMatchObject({ allowed: false, code: 'ERR-SCENE-ACTOR-LIMIT' });
    const withOldest = evaluateUserAttemptLimits({ ...limits, actor: { count: 5, oldestAt: '2026-11-26T09:00:00.000Z', max: 5 } });
    expect(withOldest).toMatchObject({ allowed: false, code: 'ERR-SCENE-ACTOR-LIMIT' });
    expect((verdict as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan((withOldest as { retryAfterSeconds: number }).retryAfterSeconds);
  });
  it('un snapshot guardado con mascotas mal formadas o no objeto se descarta', () => {
    const snap = (pets: unknown) => JSON.stringify({ v: 2, household: null, pets });
    expect(parseInputsSnapshot(snap([{ id: 'p1', species: 'CANINE', breedCode: null, sex: 'MALE', photo: null }]))?.pets).toHaveLength(1);
    expect(parseInputsSnapshot(snap([null]))).toBeNull();
    expect(parseInputsSnapshot(snap(['texto']))).toBeNull();
    expect(parseInputsSnapshot(snap([{ id: 1, species: 'CANINE', breedCode: null, sex: 'MALE', photo: null }]))).toBeNull();
    expect(parseInputsSnapshot('no es json')).toBeNull();
  });
});

describe('mascota y registros', () => {
  it('el estado vital exige coherencia con la fecha de fallecimiento', () => {
    const base = { birthDate: '2020-01-01' };
    const code = (fn: () => void): string | null => {
      try {
        fn();
      } catch (error) {
        return (error as { field?: string }).field ?? 'sin-campo';
      }
      return null;
    };
    expect(code(() => assertLifeStatusInvariant({ ...base, lifeStatus: 'ALIVE', deceasedAt: '2025-01-01' }, '2026-11-26'))).toBe('deceasedAt');
    expect(code(() => assertLifeStatusInvariant({ ...base, lifeStatus: 'DECEASED', deceasedAt: null }, '2026-11-26'))).toBe('deceasedAt');
    expect(code(() => assertLifeStatusInvariant({ ...base, lifeStatus: 'DECEASED', deceasedAt: '2025-01-01' }, '2026-11-26'))).toBeNull();
  });
  it('un valor almacenado que no es objeto no es un perfil', () => {
    expect(isStoredPetProfile(null)).toBe(false);
    expect(isStoredPetProfile('texto')).toBe(false);
    expect(isStoredPetProfile({})).toBe(false);
  });
  it('un peso no finito o con más decimales de los admitidos se rechaza y uno válido devuelve sus gramos', () => {
    const failure = (fn: () => unknown): { code: string; field: string } => {
      try {
        fn();
      } catch (error) {
        return error as { code: string; field: string };
      }
      return { code: 'OK', field: '' };
    };
    expect(failure(() => assertWeightWithinSpeciesLimits('CANINE', Number.NaN))).toMatchObject({ code: 'ERR-REC-WEIGHT-OUT-OF-RANGE', field: 'weightKg' });
    expect(failure(() => assertWeightWithinSpeciesLimits('CANINE', Number.POSITIVE_INFINITY, 'peso'))).toMatchObject({ code: 'ERR-REC-WEIGHT-OUT-OF-RANGE', field: 'peso' });
    expect(assertWeightWithinSpeciesLimits('CANINE', 12.5)).toBe(12500);
  });
});
