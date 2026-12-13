/**
 * T3437 (022, Bloque I, admin 1.13.0): claves `ai.owner.history_max_turns` (defecto 10, 1..50) y `ai.owner.history_retention_days` (defecto 30, 1..365): catalogo cerrado, interpretacion con defecto ante fila ausente,
 * ilegible o fuera de rango (INV-CFG9-003) y reglas de escritura (enteros canonicos).
 *
 * @implements REQ-IAD22-019, EDGE-022-019, INV-CFG9-003
 */
import { describe, expect, it } from 'vitest';
import { interpretAiParameters } from '../../../src/domain/ai/ai-parameters.ts';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS } from '../../../src/domain/platform/admin-parameter-catalog.ts';

const read = (rows: Record<string, string>) => interpretAiParameters((key) => rows[key] ?? null);

describe('T3437 parametros del historial [REQ-IAD22-019]', () => {
  it('el catalogo cerrado tiene 28 claves e incluye las dos nuevas con sus rangos y defectos', () => {
    expect(ADMIN_PARAMETER_KEYS).toHaveLength(52); // 023 F (T3772, admin 1.16.0): +8 claves de modo de envio y limites del correo; 023 F (T3810): +2 claves de verificacion de correo; 023 F (T3630): +4 claves de invitaciones por correo; // 023 (T3618, admin 1.15.1): +7 claves; 023 (T3615/T3616): +ai.global_quota_period y +ai.vet.link_total_cap (ai.global_daily_cap pasa a ai.global_quota_max); 26 anteriores + las 2 claves del historial + ai.owner.monthly_quota (023, T3533) (el enum del contrato admin cuenta solo 23 + 2; el catalogo incluye ademas care.* y public.*)
    expect(ADMIN_PARAMETER_KEYS.slice(-24, -21)).toEqual(['ai.owner.history_max_turns', 'ai.owner.history_retention_days', 'ai.owner.monthly_quota']);
    expect(ADMIN_PARAMETER_CATALOG['ai.owner.history_max_turns']).toMatchObject({ valueType: 'INTEGER', defaultValue: '10', constraints: { min: 1, max: 50 }, writable: true });
    expect(ADMIN_PARAMETER_CATALOG['ai.owner.history_retention_days']).toMatchObject({ valueType: 'INTEGER', defaultValue: '30', constraints: { min: 1, max: 365 }, writable: true });
  });
  it('fila ausente, ilegible o fuera de rango = defecto 10 y 30; valores validos rigen', () => {
    expect(read({})).toMatchObject({ historyMaxTurns: 10, historyRetentionDays: 30 });
    expect(read({ 'ai.owner.history_max_turns': '0', 'ai.owner.history_retention_days': '366' })).toMatchObject({ historyMaxTurns: 10, historyRetentionDays: 30 });
    expect(read({ 'ai.owner.history_max_turns': 'abc', 'ai.owner.history_retention_days': '07' })).toMatchObject({ historyMaxTurns: 10, historyRetentionDays: 30 });
    expect(read({ 'ai.owner.history_max_turns': '51' })).toMatchObject({ historyMaxTurns: 10 });
    expect(read({ 'ai.owner.history_max_turns': '50', 'ai.owner.history_retention_days': '1' })).toMatchObject({ historyMaxTurns: 50, historyRetentionDays: 1 });
  });
  it('la escritura exige entero canonico dentro del rango', () => {
    const turns = ADMIN_PARAMETER_CATALOG['ai.owner.history_max_turns'];
    const days = ADMIN_PARAMETER_CATALOG['ai.owner.history_retention_days'];
    expect(['1', '10', '50'].every(turns.isCanonical)).toBe(true);
    expect(['0', '51', '01', '1.5', '', ' 5'].some(turns.isCanonical)).toBe(false);
    expect(['1', '30', '365'].every(days.isCanonical)).toBe(true);
    expect(['0', '366', '030', '-1'].some(days.isCanonical)).toBe(false);
  });
});
