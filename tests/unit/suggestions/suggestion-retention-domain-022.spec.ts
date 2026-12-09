/**
 * T3316 (022, Bloque F, #34): rojos del dominio de retencion. Corte de 12 meses CALENDARIO desde `created_at` (constante, no parametro) y calculo de «grupo sin autores» con los autores de los
 * grupos fusionados contando de forma recursiva (D22-14, REQ-SUG22-012, INV-022-008).
 *
 * @implements REQ-SUG22-012, INV-022-008
 */
import { describe, expect, it } from 'vitest';
import { SUGGESTION_RETENTION_MONTHS } from '../../../src/domain/suggestions/suggestion-limits.ts';
import { groupsWithoutAuthors, retentionCutoffIso } from '../../../src/domain/suggestions/suggestion-retention.ts';

describe('T3316 corte de retencion de 12 meses [REQ-SUG22-012]', () => {
  it('la constante es 12 y el corte resta 12 meses calendario conservando la hora', () => {
    expect(SUGGESTION_RETENTION_MONTHS).toBe(12);
    expect(retentionCutoffIso('2026-12-07T10:30:00.000Z')).toBe('2025-12-07T10:30:00.000Z');
    expect(retentionCutoffIso('2028-02-29T00:00:00.000Z')).toBe('2027-02-28T00:00:00.000Z');
    expect(retentionCutoffIso('2026-01-01T05:00:00.000Z')).toBe('2025-01-01T05:00:00.000Z');
  });
});

describe('T3316 grupos sin autores (recursivo por fusiones) [REQ-SUG22-012, INV-022-008]', () => {
  const node = (id: string, mergedInto: string | null = null) => ({ id, mergedInto });
  it('un grupo sin sugerencias propias ni fuentes con autores esta sin autores', () => {
    expect(groupsWithoutAuthors([node('A'), node('B')], new Map([['A', 1]]))).toEqual(['B']);
  });
  it('un destino NO queda sin autores mientras una fuente fusionada (aun indirecta) conserve autores', () => {
    const groups = [node('C'), node('B', 'C'), node('A', 'B')];
    expect(groupsWithoutAuthors(groups, new Map([['A', 1]]))).toEqual([]);
    expect(groupsWithoutAuthors(groups, new Map()).sort()).toEqual(['A', 'B', 'C']);
  });
  it('los ciclos defensivos no cuelgan y los grupos fuera de la lista no se devuelven', () => {
    expect(groupsWithoutAuthors([node('A', 'B'), node('B', 'A')], new Map()).sort()).toEqual(['A', 'B']);
  });
});
