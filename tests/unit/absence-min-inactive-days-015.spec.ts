import { describe, expect, it } from 'vitest';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS, effectiveParameter, type AdminParameterKey } from '../../src/domain/platform/admin-parameter-catalog.ts';
import { evaluateAbsenceTrigger, type AbsenceTriggerRequest } from '../../src/domain/pet/absence-trigger.ts';
import { ABSENCE_KEY } from '../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBAS ROJAS hasta T2074; `/keymaker`): parámetro `care.absence_min_inactive_days` en el catálogo cerrado (rango `[14, 180]`, defecto 30 por Q15-09 = A, entero estricto) y su
 * inyección en `evaluateAbsenceTrigger` (el valor llega del caso de uso; la constante `ABSENCE_MIN_INACTIVE_DAYS = 14` queda solo como defecto de código). Rojas: la clave no está en el catálogo y el evaluador ignora el
 * valor inyectado (hoy usa siempre 14). Los efectos HTTP (roles, auditoría, motivo) están en `admin-governance-parameter-015.api.spec.ts`.
 *
 * @implements REQ-ADM15-001, INV-ADM15-001, TRI-F-31, TRI-F-32, TRI-F-33, ADR-015-08
 * Cubre SC-015-031, SC-015-032
 */
const KEY = ABSENCE_KEY as AdminParameterKey;
const spec = () => ADMIN_PARAMETER_CATALOG[KEY];

describe('T2073 catálogo: care.absence_min_inactive_days (REQ-ADM15-001, INV-ADM15-001)', () => {
  it('[REQ-ADM15-001] la clave está en el catálogo cerrado, después de las existentes (orden fijo), como entero escribible con rango [14, 180] y defecto 30', () => {
    expect(ADMIN_PARAMETER_KEYS).toContain(ABSENCE_KEY);
    expect(ADMIN_PARAMETER_KEYS.at(-46)).toBe(ABSENCE_KEY); // 023 (T3618, T3630, T3772, T3810): le siguen ademas las 7 claves de admin 1.15.1 y las posteriores de correo/invitaciones (offset -46 al 2026-12-13); 022 (T3271, T3312): le siguen las 9 claves ai.*, las 4 suggestions.* y las 2 ai.vet.*; 015 Bloque G (D-G1): le siguen public.stats_threshold y public.promo_sources (antes at(-1))
    expect(spec()).toMatchObject({ key: ABSENCE_KEY, valueType: 'INTEGER', defaultValue: '30', writable: true, constraints: { min: 14, max: 180 } });
  });

  it.each(['14', '30', '180', '99'])('[TRI-F-31] el valor canónico %s es aceptado como escribible y efectivo', (raw) => {
    expect(ADMIN_PARAMETER_KEYS).toContain(ABSENCE_KEY);
    expect(spec().isCanonical(raw)).toBe(true);
    expect(effectiveParameter(spec(), raw)).toEqual({ value: raw, source: 'DATABASE' });
  });

  it.each(['13', '181', '30.5', '1e1', '0x1e', '030', '+30', ' 30', '30 ', '', '-14', 'NaN', 'abc', '99999999999999999999', '٣٠'])(
    '[TRI-F-31] el texto %j NO es canónico (entero estricto) y, si estuviera en la fila, el efectivo cae al defecto 30',
    (raw) => {
      expect(ADMIN_PARAMETER_KEYS).toContain(ABSENCE_KEY);
      expect(spec().isCanonical(raw)).toBe(false);
      expect(effectiveParameter(spec(), raw)).toEqual({ value: '30', source: 'DEFAULT' });
    },
  );

  it('[TRI-F-32][INV-ADM15-001] fila ausente = defecto 30; nunca por debajo de 14 aunque la fila esté corrupta', () => {
    expect(ADMIN_PARAMETER_KEYS).toContain(ABSENCE_KEY);
    expect(effectiveParameter(spec(), null)).toEqual({ value: '30', source: 'DEFAULT' });
    for (const corrupt of ['0', '1', '13', '-5']) expect(Number(effectiveParameter(spec(), corrupt).value), corrupt).toBeGreaterThanOrEqual(14);
  });
});

describe('T2073 absence-trigger: el umbral de inactividad llega inyectado (REQ-ADM15-001, TRI-F-33)', () => {
  const TARGET = 'a0000000-0000-4000-8000-000000000002';
  const DAY = 86_400_000;
  const NOW = '2027-03-01T00:00:00.000Z';
  const ago = (days: number): string => new Date(Date.parse(NOW) - days * DAY).toISOString();
  const request = (n: number, createdDaysAgo: number, action: AbsenceTriggerRequest['action']): AbsenceTriggerRequest => ({
    id: `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    action,
    status: 'EXPIRED',
    createdAt: ago(createdDaysAgo),
    expiresAt: ago(createdDaysAgo - 7),
    approverSet: [TARGET],
    approvals: [],
    rejectedBy: null,
    staleReason: null,
  });
  /** Dos solicitudes secuenciales vencidas por TTL: la más antigua nace hace `first` días y la segunda justo al vencer la primera. */
  const pair = (first: number): AbsenceTriggerRequest[] => [request(1, first, 'INVITE_CO_OWNER'), request(2, first - 7, 'TRANSFER_PRINCIPAL')];
  /** La entrada con el campo nuevo se arma fuera del literal: `tsc` no conoce todavía `minInactiveDays` (T2074). */
  const evaluate = (targetLastActiveAt: string | null, minInactiveDays?: number, requests: AbsenceTriggerRequest[] = pair(20)) => {
    const input = { targetUserId: TARGET, now: NOW, requests, targetLastActiveAt, ...(minInactiveDays === undefined ? {} : { minInactiveDays }) };
    return evaluateAbsenceTrigger(input as Parameters<typeof evaluateAbsenceTrigger>[0]);
  };

  it('[REQ-ADM15-001] sin valor inyectado rige el defecto de código (14): la condición más estricta es la de la solicitud más antigua (hace 20 días) y 25 días de inactividad cumple', () => {
    expect(evaluate(ago(25)).eligible).toBe(true);
  });

  it('[REQ-ADM15-001] con 30 inyectado, la misma inactividad de 25 días NO cumple (el valor del parámetro rige de inmediato) y con 14 inyectado sí', () => {
    expect(evaluate(ago(25), 14).eligible).toBe(true);
    expect(evaluate(ago(25), 30)).toEqual({ eligible: false });
  });

  it('[REQ-ADM15-001] el borde es exacto: inactivo desde hace exactamente N días cumple con N inyectado; hace N-1 no', () => {
    expect(evaluate(ago(30), 30).eligible).toBe(true);
    expect(evaluate(ago(29), 30)).toEqual({ eligible: false });
    expect(evaluate(ago(180), 180).eligible).toBe(true);
    expect(evaluate(ago(179), 180)).toEqual({ eligible: false });
  });

  it('[INV-ADM15-001] un valor inyectado por debajo de 14 se sujeta a 14 (piso inamovible: defensa en profundidad del evaluador)', () => {
    const recent = pair(13); // la solicitud más antigua nació hace 13 días: sin piso, 3 días bastarían
    expect(evaluate(ago(13), 3, recent)).toEqual({ eligible: false });
    expect(evaluate(ago(14), 3, recent).eligible).toBe(true);
  });
});
