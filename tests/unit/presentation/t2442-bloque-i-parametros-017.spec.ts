import { describe, expect, it } from 'vitest';
import * as view from '../../../src/presentation/admin/scene-limits-view.ts';
import { LIMIT_KEYS } from '../../fixtures/scene-limits-a2-017.ts';

/**
 * T2442 (Feature 017, Bloque I): copy del cliente por clave del catalogo (`LIMIT_DESCRIPTION`). En 023 (T3618) se retiraron los bloques antiguos (`LIMIT_BLOCKS`, `blockSummary`, `LimitBlock`, `LimitCard`,
 * `SceneLimitsPanel`) y las pruebas que solo los cubrian; esta conserva lo que sigue vivo en la vista pura.
 *
 * @implements REQ-ADM17-006
 */
const mod = view as unknown as Record<string, unknown>;

describe('T2442 (2) copy del cliente y pista de «Periodo» (REQ-ADM17-006, H-17-I2)', () => {
  it('[REQ-ADM17-006] [2] LIMIT_DESCRIPTION: copy del cliente por clave, sin jerga DAY/WEEK/MONTH ni «Periodo» sin tilde', () => {
    const d = mod['LIMIT_DESCRIPTION'] as Record<string, string>;
    expect(Object.keys(d).sort()).toEqual([...LIMIT_KEYS].sort());
    expect(d['scene.user_quota.period']).toBe('Cada cuánto se reinicia el número de generaciones que puede crear cada persona. Al reiniciarse, todos vuelven a tener su cupo completo.');
    expect(d['scene.user_quota.max']).toBe('Cuántas generaciones puede crear cada persona en un período. Cuando las usa todas, espera a que el período se reinicie.');
    expect(d['scene.limit.max_pets']).toBe('Cuántas mascotas pueden aparecer juntas en una misma escena.');
    for (const text of Object.values(d)) expect(text).not.toMatch(/\b(DAY|WEEK|MONTH)\b|PLATFORM_|micro/);
  });

});
