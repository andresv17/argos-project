import { describe, expect, it } from 'vitest';
import { nextPeriodStartDay, periodStartDay } from '../../../src/domain/ai/ai-days.ts';

/**
 * T3615 (023, Bloque D, #165; D23-25 b, REQ-ADM23-011): ventana del tope global POR PERIODO del asistente del usuario (DAY, WEEK de lunes a domingo, MONTH civil); su primer dia es el `day` de la fila GLOBAL.
 *
 * @implements REQ-ADM23-011
 */
describe('T3615 ventanas del tope global por periodo', () => {
  it.each([
    ['DAY', '2026-12-10', '2026-12-10', '2026-12-11'],
    ['WEEK', '2026-12-10', '2026-12-07', '2026-12-14'], // jueves -> lunes 7 / lunes 14
    ['WEEK', '2026-12-07', '2026-12-07', '2026-12-14'],
    ['WEEK', '2026-12-13', '2026-12-07', '2026-12-14'], // domingo
    ['WEEK', '2026-01-01', '2025-12-29', '2026-01-05'], // cruza el año
    ['MONTH', '2026-12-10', '2026-12-01', '2027-01-01'],
    ['MONTH', '2026-02-28', '2026-02-01', '2026-03-01'],
    ['MONTH', '2028-02-29', '2028-02-01', '2028-03-01'],
  ] as const)('%s en %s: empieza %s y se renueva %s', (period, today, start, next) => {
    expect(periodStartDay(period, today)).toBe(start);
    expect(nextPeriodStartDay(period, today)).toBe(next);
  });
});
