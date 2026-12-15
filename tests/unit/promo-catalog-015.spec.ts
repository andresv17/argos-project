import { describe, expect, it } from 'vitest';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS, effectiveParameter, type AdminParameterKey } from '../../src/domain/platform/admin-parameter-catalog.ts';

/**
 * T2091 (Feature 015, Bloque G, GH #111; PRUEBAS ROJAS hasta T2093; `/keymaker`): claves `public.stats_threshold` y `public.promo_sources` del catálogo cerrado de `/admin` (D-G1 = SÍ de Neo):
 * orden fijo tras `care.absence_min_inactive_days`, tipos, defectos del código, restricciones y texto canónico EXACTO; fila ausente o ilegible = defecto (INV-CFG9-003); sin siembra.
 *
 * @implements REQ-PUB15-002, REQ-PUB15-003, REQ-PUB15-004, INV-CFG9-003
 * Cubre SC-015-047, SC-015-049
 */
const THRESHOLD = 'public.stats_threshold' as AdminParameterKey;
const SOURCES = 'public.promo_sources' as AdminParameterKey;
const DEFAULT_SOURCES = 'instagram,facebook,whatsapp,folleto,veterinaria';
const spec = (key: AdminParameterKey) => ADMIN_PARAMETER_CATALOG[key];

describe('T2091 catálogo: public.stats_threshold', () => {
  it('[D-G1] están al final, en este orden, tras care.absence_min_inactive_days (nueve claves)', () => {
    // 022 (T3271): las 9 claves `ai.*` se añaden al final; las 9 claves anteriores conservan su orden.
    expect(ADMIN_PARAMETER_KEYS).toHaveLength(53); // 023 F (T3772, admin 1.16.0): +8 claves de modo de envio y limites del correo; 023 F (T3810): +2 claves de verificacion de correo; 023 F (T3630): +4 claves de invitaciones por correo; // 023 (T3618, admin 1.15.1): +7 claves; 023 (T3615/T3616): +ai.global_quota_period, +ai.vet.link_total_cap; 022 E1: +2 claves de historial; 023 (T3533): +ai.owner.monthly_quota
    expect(ADMIN_PARAMETER_KEYS.slice(6, 9)).toEqual(['care.absence_min_inactive_days', THRESHOLD, SOURCES]);
  });

  it('[REQ-PUB15-002] entero escribible, defecto 50, rango 10..10000', () => {
    expect(spec(THRESHOLD)).toMatchObject({ key: THRESHOLD, valueType: 'INTEGER', defaultValue: '50', writable: true, constraints: { min: 10, max: 10000 } });
  });

  it.each(['10', '50', '9999', '10000'])('el texto canónico %j es aceptado y efectivo', (raw) => {
    expect(spec(THRESHOLD).isCanonical(raw)).toBe(true);
    expect(effectiveParameter(spec(THRESHOLD), raw)).toEqual({ value: raw, source: 'DATABASE' });
  });

  it.each(['9', '10001', '0', '-10', '+50', '050', '5.0', '1e2', ' 50', '50 ', '', 'abc', '٥٠'])('el texto %j NO es canónico y el efectivo cae al defecto 50', (raw) => {
    expect(spec(THRESHOLD).isCanonical(raw)).toBe(false);
    expect(effectiveParameter(spec(THRESHOLD), raw)).toEqual({ value: '50', source: 'DEFAULT' });
  });

  it('[INV-CFG9-003] fila ausente = defecto 50', () => {
    expect(effectiveParameter(spec(THRESHOLD), null)).toEqual({ value: '50', source: 'DEFAULT' });
  });
});

describe('T2091 catálogo: public.promo_sources', () => {
  it('[REQ-PUB15-003] texto escribible con el defecto de 5 fuentes y sin restricciones numéricas', () => {
    expect(spec(SOURCES)).toMatchObject({ key: SOURCES, valueType: 'STRING', defaultValue: DEFAULT_SOURCES, writable: true, constraints: {} });
  });

  it.each([DEFAULT_SOURCES, 'a', 'tiktok,instagram', 'a_b-c1', 'x'.repeat(24), Array.from({ length: 20 }, (_, i) => `s${i}`).join(',')])('la lista %j es canónica y efectiva', (raw) => {
    expect(spec(SOURCES).isCanonical(raw)).toBe(true);
    expect(effectiveParameter(spec(SOURCES), raw)).toEqual({ value: raw, source: 'DATABASE' });
  });

  it.each([
    ['vacía', ''],
    ['con espacios', 'instagram, facebook'],
    ['mayúsculas', 'Instagram'],
    ['coma final', 'instagram,'],
    ['duplicada', 'a,a'],
    ['OTRAS reservada', 'a,otras'],
    ['otras reservada (mayúsculas no normalizadas)', 'OTRAS'],
    ['21 fuentes', Array.from({ length: 21 }, (_, i) => `s${i}`).join(',')],
    ['fuente de 25 caracteres', 'x'.repeat(25)],
    ['carácter fuera del formato', 'a.b'],
    ['nombre con arroba', 'maria@x'],
  ])('la lista inválida (%s) no es canónica y rige el defecto', (_name, raw) => {
    expect(spec(SOURCES).isCanonical(raw)).toBe(false);
    expect(effectiveParameter(spec(SOURCES), raw)).toEqual({ value: DEFAULT_SOURCES, source: 'DEFAULT' });
  });

  it('[INV-CFG9-003] fila ausente = defecto de 5 fuentes', () => {
    expect(effectiveParameter(spec(SOURCES), null)).toEqual({ value: DEFAULT_SOURCES, source: 'DEFAULT' });
  });
});
