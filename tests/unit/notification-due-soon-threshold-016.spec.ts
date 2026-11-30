import { describe, expect, it } from 'vitest';
import { evaluateSanitaryAlertState } from '../../src/domain/alerts/sanitary-alert-evaluator.ts';
import { NOTIFICATION_DUE_SOON_THRESHOLD_DAYS, NOTIFICATION_SWEEP_LOOKBACK_DAYS, NOTIFICATION_SWEEP_PROTECT_DAYS } from '../../src/domain/platform/feature-016-limits.ts';

/**
 * T2243 (Feature 016, Bloque D, GH #95; `/keymaker`): el umbral de antelación de `VACCINE_DUE_SOON`/`DEWORMING_DUE_SOON` es el del evaluador sanitario vigente (`Q16-09` = A, sin regla clínica nueva).
 * Si el evaluador cambiara su umbral, esta prueba falla y obliga a revisar la ventana del barrido y `NOTIFICATION_SWEEP_PROTECT_DAYS`.
 *
 * @implements REQ-EMI16-005, REQ-EMI16-008, REQ-EMI16-010
 */
describe('T2243 umbral DUE_SOON del barrido = umbral del evaluador sanitario', () => {
  it('[REQ-EMI16-005] a NOTIFICATION_DUE_SOON_THRESHOLD_DAYS el evaluador dice DUE_SOON y un día más allá, UP_TO_DATE', () => {
    expect(evaluateSanitaryAlertState('2026-12-11', '2026-11-26', false).status).toBe('DUE_SOON');
    expect(evaluateSanitaryAlertState('2026-12-12', '2026-11-26', false).status).toBe('UP_TO_DATE');
    expect(NOTIFICATION_DUE_SOON_THRESHOLD_DAYS).toBe(15);
    expect(evaluateSanitaryAlertState('2026-11-26', '2026-11-26', false).status).toBe('DUE_SOON');
    expect(evaluateSanitaryAlertState('2026-11-25', '2026-11-26', false).status).toBe('OVERDUE');
  });

  it('[REQ-EMI16-010] la protección del tope (29 d) es ventana + antelación y queda por debajo de la retención mínima de 30 d', () => {
    expect(NOTIFICATION_SWEEP_PROTECT_DAYS).toBe(NOTIFICATION_SWEEP_LOOKBACK_DAYS + NOTIFICATION_DUE_SOON_THRESHOLD_DAYS);
    expect(NOTIFICATION_SWEEP_PROTECT_DAYS).toBeLessThan(30);
  });
});
