import { describe, expect, it } from 'vitest';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS, effectiveParameter, type AdminParameterKey } from '../../../src/domain/platform/admin-parameter-catalog.ts';

/**
 * T3271 (022, Bloque E, #27): las 9 claves `ai.*` de la enmienda admin 1.8.0 (aprobada por Neo, 2026-12-07, decisiones 1-5) en el catalogo cerrado de `/admin`: tipos, defectos del codigo,
 * restricciones, texto canonico EXACTO, `writable` (tarifas editables, decision 2) y `ai.monthly_usd_cap` en USD ENTEROS (decision 5). `ai.max_output_tokens` queda fuera (decision 3).
 * Fila ausente o ilegible = defecto (INV-CFG9-003).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005, INV-CFG9-003, REQ-CFG9-001
 */
const AI_KEYS = [
  'ai.owner.enabled',
  'ai.owner.daily_quota',
  'ai.global_quota_max',
  'ai.global_quota_period',
  'ai.model',
  'ai.embedding_model',
  'ai.monthly_usd_cap',
  'ai.usd_alert_threshold',
  'ai.cost_input_micro_usd_per_mtok',
  'ai.cost_output_micro_usd_per_mtok',
] as const;
const spec = (key: string) => ADMIN_PARAMETER_CATALOG[key as AdminParameterKey];

describe('T3271 catalogo admin: claves ai.*', () => {
  it('[REQ-CFG9-001] las 10 claves (9 de 022 + el periodo global de 023) van tras las de 009/015, en el orden de la enmienda, sin ai.max_output_tokens', () => {
    expect(ADMIN_PARAMETER_KEYS.slice(9, 9 + AI_KEYS.length)).toEqual(AI_KEYS); // 022 (T3312): le siguen las 4 suggestions.*
    expect(ADMIN_PARAMETER_KEYS as readonly string[]).not.toContain('ai.max_output_tokens');
  });

  it('[INV-022-005] el interruptor nace APAGADO y solo admite true/false exactos', () => {
    expect(spec('ai.owner.enabled')).toMatchObject({ valueType: 'BOOLEAN', defaultValue: 'false', writable: true, constraints: { allowed: ['true', 'false'] } });
    expect(effectiveParameter(spec('ai.owner.enabled'), null)).toEqual({ value: 'false', source: 'DEFAULT' });
    for (const raw of ['TRUE', '1', '', ' true']) expect(spec('ai.owner.enabled').isCanonical(raw)).toBe(false);
  });

  it.each([
    ['ai.owner.daily_quota', '20', 1, 1000],
    ['ai.global_quota_max', '150', 1, 100000],
    ['ai.usd_alert_threshold', '80', 1, 100],
  ])('[D22-09] %s: entero, defecto %s, rango %i..%i, texto canonico exacto', (key, def, min, max) => {
    expect(spec(key)).toMatchObject({ valueType: 'INTEGER', defaultValue: def, writable: true, constraints: { min, max } });
    for (const raw of [String(min), String(max), def]) expect(spec(key).isCanonical(raw)).toBe(true);
    for (const raw of [String(min - 1), String(max + 1), '', '05', '+5', '5.0', ' 5', 'abc']) expect(spec(key).isCanonical(raw)).toBe(false);
    expect(effectiveParameter(spec(key), 'x')).toEqual({ value: def, source: 'DEFAULT' });
  });

  it('[D22-10] ai.model y ai.embedding_model nacen con el defecto de Neo (2026-12-09) y validan el patron anti-SSRF', () => {
    expect(spec('ai.model')).toMatchObject({ valueType: 'STRING', defaultValue: 'gemini-3.1-flash-lite', writable: true });
    expect(spec('ai.embedding_model')).toMatchObject({ valueType: 'STRING', defaultValue: 'text-multilingual-embedding-002', writable: true });
    for (const raw of ['gemini-3.1-flash-lite', 'gemini-2.5-flash']) expect(spec('ai.model').isCanonical(raw)).toBe(true);
    for (const raw of ['', 'gemini-..x', 'https://evil', 'GEMINI-1', 'gemini x', 'models/gemini-1']) expect(spec('ai.model').isCanonical(raw)).toBe(false);
    expect(spec('ai.embedding_model').isCanonical('text-embedding-005')).toBe(true);
    for (const raw of ['', 'a', 'Text', 'x y', 'http://x']) expect(spec('ai.embedding_model').isCanonical(raw)).toBe(false);
    expect(effectiveParameter(spec('ai.model'), null)).toEqual({ value: 'gemini-3.1-flash-lite', source: 'DEFAULT' });
  });

  it('[decision 5] ai.monthly_usd_cap: USD ENTEROS 1..100000, defecto 5', () => {
    expect(spec('ai.monthly_usd_cap')).toMatchObject({ valueType: 'INTEGER', defaultValue: '5', writable: true, constraints: { min: 1, max: 100000 } });
    for (const raw of ['1', '25', '100000']) expect(spec('ai.monthly_usd_cap').isCanonical(raw)).toBe(true);
    for (const raw of ['', '0', '100001', '2.5', '1e2', '$5', '-1']) expect(spec('ai.monthly_usd_cap').isCanonical(raw)).toBe(false);
    expect(effectiveParameter(spec('ai.monthly_usd_cap'), null)).toEqual({ value: '5', source: 'DEFAULT' });
  });

  it.each(['ai.cost_input_micro_usd_per_mtok', 'ai.cost_output_micro_usd_per_mtok'])('[decision 2] %s: tarifa editable 0..1000000000, defecto de Neo', (key) => {
    expect(spec(key)).toMatchObject({ valueType: 'INTEGER', defaultValue: key === 'ai.cost_input_micro_usd_per_mtok' ? '250000' : '1500000', writable: true, constraints: { min: 0, max: 1_000_000_000 } });
    for (const raw of ['0', '250000', '1000000000']) expect(spec(key).isCanonical(raw)).toBe(true);
    for (const raw of ['', '-1', '1000000001', '00', '1.5']) expect(spec(key).isCanonical(raw)).toBe(false);
  });
});
