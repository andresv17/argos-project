import { describe, expect, it } from 'vitest';
import { assertCareLinkCapacity, assertCareLinkTtl, computeCareLinkExpiry, deriveCareLinkState } from '../../src/domain/care/care-link.ts';

/**
 * T2052 (Feature 015, Bloque E, GH #90; PRUEBAS ROJAS hasta T2054; `/keymaker`): dominio puro del enlace temporal `src/domain/care/care-link.ts`.
 * Fallan hoy porque el módulo no existe (T2054 lo crea). Firma SUPUESTA por este archivo; si T2054 necesita otra se ajusta aquí con el mismo comportamiento.
 * Constantes literales (Q15-05 = 3 activos por mascota; Q15-06 = 168 h; opciones 24/48/72/168): no se importan de contratos 0.4.0.
 *
 * @implements REQ-ENL15-001, REQ-ENL15-005, INV-ENL15-003, ADR-015-07, NFR-015-004
 * Cubre SC-015-017, SC-015-019, EDGE-015-048 (parte de dominio: reloj inyectado).
 */
const passes = (action: () => unknown): boolean => {
  action();
  return true;
};
const codeOf = (action: () => unknown): { code: string; status: number } => {
  try {
    action();
  } catch (error) {
    const e = error as { name?: string; code?: unknown; status?: unknown };
    if (e.name === 'DomainError' && typeof e.code === 'string' && typeof e.status === 'number') return { code: e.code, status: e.status };
    throw error;
  }
  throw new Error('no lanzó ningún DomainError');
};
const CREATED = '2026-11-29T15:00:00.000Z';
const link = (extra: Record<string, unknown> = {}) => ({ expiresAt: '2026-12-02T15:00:00.000Z', revokedAt: null, ...extra });

describe('estado derivado del enlace (ADR-015-07)', () => {
  it('ACTIVE mientras no esté revocado y now < expiresAt', () => {
    expect(deriveCareLinkState(link(), '2026-11-30T00:00:00.000Z')).toBe('ACTIVE');
  });
  it('[EDGE-015-026] now == expiresAt ya está vencido (EXPIRED), con reloj inyectado', () => {
    expect(deriveCareLinkState(link(), '2026-12-02T15:00:00.000Z')).toBe('EXPIRED');
    expect(deriveCareLinkState(link(), '2026-12-02T14:59:59.999Z')).toBe('ACTIVE');
  });
  it('revocado manda sobre vigente y sobre vencido', () => {
    expect(deriveCareLinkState(link({ revokedAt: '2026-11-30T00:00:00.000Z' }), '2026-11-30T01:00:00.000Z')).toBe('REVOKED');
    expect(deriveCareLinkState(link({ revokedAt: '2026-11-30T00:00:00.000Z' }), '2027-01-01T00:00:00.000Z')).toBe('REVOKED');
  });
});

describe('vigencia máxima y lista cerrada (Q15-06)', () => {
  it.each([24, 48, 72, 168])('acepta %i h', (hours) => {
    expect(passes(() => assertCareLinkTtl(hours))).toBe(true);
  });
  it.each([0, -24, 1, 25, 169, 336, 24.5, Number.NaN])('rechaza %s h con 422 ERR-SCHEMA-VALIDATION-FAILED', (hours) => {
    expect(codeOf(() => assertCareLinkTtl(hours))).toEqual({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422 });
  });
  it('expiresAt = createdAt + ttl; 7 días exactos nunca superan el máximo', () => {
    expect(computeCareLinkExpiry(CREATED, 168)).toBe('2026-12-06T15:00:00.000Z');
    expect(computeCareLinkExpiry(CREATED, 72)).toBe('2026-12-02T15:00:00.000Z');
  });
});

describe('tope de enlaces activos por mascota (Q15-05, INV-ENL15-003)', () => {
  it.each([0, 1, 2])('con %i activos permite crear', (activeCount) => {
    expect(passes(() => assertCareLinkCapacity({ activeCount }))).toBe(true);
  });
  it.each([3, 4])('[ERR-ENL15-LINK-LIMIT][SC-015-019] con %i activos responde 409 ERR-ENL15-LINK-LIMIT', (activeCount) => {
    expect(codeOf(() => assertCareLinkCapacity({ activeCount }))).toEqual({ code: 'ERR-ENL15-LINK-LIMIT', status: 409 });
  });
});
