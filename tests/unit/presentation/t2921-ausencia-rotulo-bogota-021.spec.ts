/**
 * T2921 [REQ-CUI21-001][REQ-CUI21-002][REQ-CUI21-003][REQ-CUI21-004] D1 (feature 021): el rótulo «hora de Bogotá» no aparece en «Hoy», «Vigente hasta»,
 * la vista pública del cuidador ni en los helpers compartidos. Q21-05: solo se quita el rótulo; el cálculo del día civil y las horas de pared no cambian.
 * Inventario del rótulo (rojo primero): CarePanel.tsx (cabecera de «Hoy», etiqueta «Vigente hasta»), care-view.ts (TIMEZONE_INLINE, conflictText, nextRoutineText),
 * care-link-view.ts (expiryText, expiryPreviewText), HouseholdCarePanel.tsx (hora por grupo). CareLinkPublic.tsx hereda por los helpers.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as careView from '../../../src/presentation/web/care-view.ts';
import { expiryPreviewText, expiryText } from '../../../src/presentation/web/care-link-view.ts';

const SURFACES = [
  'src/presentation/web/components/CarePanel.tsx',
  'src/presentation/web/components/CareLinkPublic.tsx',
  'src/presentation/web/components/HouseholdCarePanel.tsx',
  'src/presentation/web/care-view.ts',
  'src/presentation/web/care-link-view.ts',
  'src/presentation/web/care-link-public-view.ts',
] as const;
// Subcadenas prohibidas en el código visible de cada superficie (se ignoran comentarios JSDoc/bloque y de línea).
const FORBIDDEN = [/hora de Bogot/i, /TIMEZONE_INLINE/, /TIMEZONE_LABEL/];
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('T2921 D1: ausencia del rótulo de zona en las superficies de cuidado', () => {
  for (const file of SURFACES) {
    it(`[REQ-CUI21-001..003] ${file} no pinta el rótulo`, () => {
      const code = stripComments(readFileSync(file, 'utf8'));
      for (const re of FORBIDDEN) expect(code, `${file} ${String(re)}`).not.toMatch(re);
    });
  }
  it('[REQ-CUI21-002] la etiqueta «Vigente hasta» queda sin rótulo de zona', () => {
    const code = readFileSync('src/presentation/web/components/CarePanel.tsx', 'utf8');
    expect(code).toContain('label="Vigente hasta (opcional, inclusive)"');
  });
  it('[REQ-CUI21-003] los helpers compartidos no emiten el rótulo y conservan la hora de pared (Q21-05)', () => {
    const conflict = careView.conflictText({ performedByDisplayName: 'María', performedAt: '2026-11-28T13:30:00.000Z', status: 'DONE' });
    expect(conflict).toBe('Ya la registró María a las 08:30 como hecha. Revisa el registro antes de darla de nuevo.');
    expect(careView.nextRoutineText({ title: 'Paseo', date: '2026-11-30', time: '17:30', daysAhead: 1 })).toBe('Próxima: Paseo · mañana, 30 nov, a las 17:30');
    expect(expiryText('2026-12-02T15:00:00.000Z')).toBe('Vence el miércoles 2 dic a las 10:00.');
    expect(expiryPreviewText(Date.parse('2026-11-29T15:00:00.000Z'), 24)).toBe('Vence el lunes 30 nov a las 10:00.');
    expect('TIMEZONE_INLINE' in careView).toBe(false);
  });
});
