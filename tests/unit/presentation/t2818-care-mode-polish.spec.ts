/** T2818 [REQ-CLI20-006][REQ-CLI20-007] Modo cuidador: sin «Hora de Bogotá · fecha» y sin huecos extra entre «Historial de rutinas» y «Rutinas de cuidado». */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync('src/presentation/web/components/CarePanel.tsx', 'utf8');
const tipi = readFileSync('src/presentation/web/components/HouseholdCarePanel.tsx', 'utf8');

describe('T2818 pulido del Modo cuidador', () => {
  it('[REQ-CLI20-006] ninguna ficha ni Tipi pinta TIMEZONE_LABEL con la fecha', () => {
    expect(panel).not.toContain('TIMEZONE_LABEL');
    expect(tipi).not.toContain('TIMEZONE_LABEL');
  });
  it('[REQ-CLI20-007] las regiones vivas vacías quedan fuera del flujo de la rejilla (no suman gap) entre Historial y Rutinas', () => {
    const between = /<RoutineHistoryBlock[\s\S]*?<RoutinesSection/.exec(panel)?.[0] ?? '';
    expect(between).toMatch(/historyNotice === null \? 'sr-only'/);
    expect(between).toContain('<LiveRegions error={null} notice={historyNotice} />'); // la región viva sigue en el DOM (WCAG 4.1.3)
  });
});
