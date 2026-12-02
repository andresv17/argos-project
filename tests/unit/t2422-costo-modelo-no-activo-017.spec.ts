import { describe, expect, it } from 'vitest';
import { isSceneGenerationUnavailable, type SceneLimitValues } from '../../src/application/use-cases/scene-limits-runtime.ts';

/**
 * T2422 (Feature 017, BAJA-2 del acta /oracle 2026-12-01; REQ-BUG17-005, REQ-BUG17-012): el costo invalido de un modelo bloquea la generacion SOLO si es el del modelo ACTIVO;
 * el de un modelo no activo lo deja no seleccionable sin bloquear al activo. Cualquier otra clave invalida (no de costo) sigue bloqueando (fallo cerrado).
 *
 * @implements REQ-BUG17-012
 * Cubre SC-017-021
 */
const withInvalid = (...invalidKeys: string[]): SceneLimitValues => ({ invalidKeys }) as unknown as SceneLimitValues;
const ACTIVE = 'gemini-2.5-flash-image';
const OTHER = 'gemini-3.1-flash-image';

describe('T2422 BAJA-2 isSceneGenerationUnavailable', () => {
  it('[REQ-BUG17-012] costo invalido del modelo activo: no disponible', () => {
    expect(isSceneGenerationUnavailable(withInvalid(`scene.cost_micro_usd.${ACTIVE}`), ACTIVE)).toBe(true);
  });

  it('[REQ-BUG17-005] costo invalido de un modelo NO activo: no bloquea al activo (ese modelo queda no seleccionable)', () => {
    expect(isSceneGenerationUnavailable(withInvalid(`scene.cost_micro_usd.${OTHER}`), ACTIVE)).toBe(false);
  });

  it('[REQ-BUG17-012] una clave que no es de costo invalida bloquea siempre, y sin claves invalidas no bloquea', () => {
    expect(isSceneGenerationUnavailable(withInvalid('scene.limit.max_pets'), ACTIVE)).toBe(true);
    expect(isSceneGenerationUnavailable(withInvalid(), ACTIVE)).toBe(false);
  });
});
