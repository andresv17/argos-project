import { describe, expect, it } from 'vitest';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS, effectiveParameter, type AdminParameterKey } from '../../../src/domain/platform/admin-parameter-catalog.ts';

/**
 * T3312 (022, Bloque F, #34): las 4 claves `suggestions.*` de la enmienda admin 1.10.0 (APPROVED por Neo, 2026-12-08) en el catalogo cerrado de `/admin`: tipos, defectos, restricciones,
 * texto canonico EXACTO y `writable`. Fila ausente o ilegible = defecto (INV-CFG9-003). El interruptor nace APAGADO (INV-022-005) y es independiente de `ai.owner.enabled`.
 *
 * @implements REQ-SUG22-002, REQ-SUG22-008, REQ-SUG22-010, INV-022-005, INV-CFG9-003, REQ-CFG9-001
 */
const SUG_KEYS = ['suggestions.enabled', 'suggestions.daily_limit', 'suggestions.pending_cap', 'suggestions.header_text'] as const;
const spec = (key: string) => ADMIN_PARAMETER_CATALOG[key as AdminParameterKey];

describe('T3312 catalogo admin: claves suggestions.*', () => {
  it('[REQ-CFG9-001] las 4 claves cierran el catalogo (19 claves de la enmienda + las de 009/015), tras las 9 ai.*', () => {
    expect(ADMIN_PARAMETER_KEYS.slice(-SUG_KEYS.length - 29, -29)).toEqual(SUG_KEYS); // le siguen las 3 ai.vet.* (023: +tope por enlace), los 2 prompts (Bloque G, H), las 2 claves de historial (E1) y el cupo mensual (023)
    expect(ADMIN_PARAMETER_KEYS).toHaveLength(52); // 023 F (T3772, admin 1.16.0): +8 claves de modo de envio y limites del correo; 023 F (T3810): +2 claves de verificacion de correo; 023 F (T3630): +4 claves de invitaciones por correo; // 023 (T3618, admin 1.15.1): +7 claves al final
    expect(ADMIN_PARAMETER_KEYS.indexOf('ai.cost_output_micro_usd_per_mtok')).toBe(ADMIN_PARAMETER_KEYS.length - SUG_KEYS.length - 30);
  });

  it('[INV-022-005] el interruptor nace APAGADO y solo admite true/false exactos', () => {
    expect(spec('suggestions.enabled')).toMatchObject({ valueType: 'BOOLEAN', defaultValue: 'false', writable: true, constraints: { allowed: ['true', 'false'] } });
    expect(effectiveParameter(spec('suggestions.enabled'), null)).toEqual({ value: 'false', source: 'DEFAULT' });
    for (const raw of ['TRUE', '1', '', ' true']) expect(spec('suggestions.enabled').isCanonical(raw)).toBe(false);
  });

  it.each([
    ['suggestions.daily_limit', '2', 1, 20],
    ['suggestions.pending_cap', '5', 1, 50],
  ])('[REQ-SUG22-008] %s: entero, defecto %s, rango %i..%i, texto canonico exacto', (key, def, min, max) => {
    expect(spec(key)).toMatchObject({ valueType: 'INTEGER', defaultValue: def, writable: true, constraints: { min, max } });
    for (const raw of [String(min), String(max), def]) expect(spec(key).isCanonical(raw)).toBe(true);
    for (const raw of [String(min - 1), String(max + 1), '', '05', '+5', '5.0', ' 5', 'abc']) expect(spec(key).isCanonical(raw)).toBe(false);
    expect(effectiveParameter(spec(key), 'x')).toEqual({ value: def, source: 'DEFAULT' });
  });

  it('[REQ-SUG22-003] suggestions.header_text: STRING, defecto vacio, <= 600 caracteres, texto plano sin control', () => {
    expect(spec('suggestions.header_text')).toMatchObject({ valueType: 'STRING', defaultValue: '', writable: true, constraints: {} }); // AdminParameterConstraints (additionalProperties:false) no tiene maxLength: el limite de 600 lo aplica el servidor (isCanonical)
    for (const raw of ['', 'Cuéntanos qué te falta', 'a'.repeat(600)]) expect(spec('suggestions.header_text').isCanonical(raw)).toBe(true);
    for (const raw of ['a'.repeat(601), 'x\u0000y', 'x\u0007y']) expect(spec('suggestions.header_text').isCanonical(raw)).toBe(false);
    expect(effectiveParameter(spec('suggestions.header_text'), null)).toEqual({ value: '', source: 'DEFAULT' });
  });
});
