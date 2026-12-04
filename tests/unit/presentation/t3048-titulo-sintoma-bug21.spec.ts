/**
 * T3048 [TEST] (GH:#147, REQ-BUG21-001, REQ-BUG21-002, EDGE-021-019, DD-21-10): al salir de SYMPTOM el título autogenerado se limpia;
 * un título escrito a mano se conserva, incluso si coincide con un rótulo; cambiar entre síntomas sigue sincronizando el título.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clearAutoSymptomTitle, SYMPTOM_TYPE_LABEL, syncSymptomTitle } from '../../../src/presentation/web/symptoms.ts';

describe('t3048 limpiar el título autogenerado al salir de SYMPTOM', () => {
  it('[REQ-BUG21-001] el rótulo autogenerado («Vómito») se limpia si no hubo edición manual', () => {
    for (const label of Object.values(SYMPTOM_TYPE_LABEL)) expect(clearAutoSymptomTitle(label, false)).toBe('');
  });
  it('[REQ-BUG21-002, EDGE-021-019] un título escrito a mano se conserva, incluso si coincide con un rótulo', () => {
    expect(clearAutoSymptomTitle('Vómito', true)).toBe('Vómito');
    expect(clearAutoSymptomTitle('Cambio a croquetas', true)).toBe('Cambio a croquetas');
  });
  it('[REQ-BUG21-002] un texto que no es rótulo se conserva aunque no conste edición', () => {
    expect(clearAutoSymptomTitle('Cambio a croquetas', false)).toBe('Cambio a croquetas');
    expect(clearAutoSymptomTitle('', false)).toBe('');
  });
  it('cambiar entre síntomas sigue sincronizando el título (sin cambio de contrato)', () => {
    expect(syncSymptomTitle('VOMIT', 'ENERGY', 'Vómito')).toBe('Energía disminuida');
    expect(syncSymptomTitle('VOMIT', 'ENERGY', 'Mío')).toBe('Mío');
  });
  it('[REQ-BUG21-001] RecordForm aplica la limpieza al salir de SYMPTOM y marca la edición manual del título', () => {
    const source = readFileSync('src/presentation/web/components/RecordForm.tsx', 'utf8');
    expect(source).toContain('clearAutoSymptomTitle(');
    expect(source).toMatch(/titleEdited/);
  });
});
