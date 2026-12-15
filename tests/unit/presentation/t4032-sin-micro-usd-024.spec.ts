/**
 * T4032/T4037 (024, Bloque G, [GH:#175], INV-024-007, SC-024-007): ninguna etiqueta visible usa micro-USD; la interfaz muestra USD y el código convierte (claves y contrato siguen en micro-USD).
 *
 * @implements REQ-UXC24-004, INV-024-007, SC-024-007
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AI_FIELD, AI_UNIT, aiShownValue } from '../../../src/presentation/admin/ai-parameters-view.ts';
import { usdAmount } from '../../../src/presentation/admin/scene-limits-view.ts';

const DIR = new URL('../../../src/presentation/admin/', import.meta.url);
/** Rótulos humanos («micro-USD», «micro USD», «micro-dólares»); los identificadores (`capacityMicroUsd`, claves `_micro_usd_`) no se ven y no cuentan. */
const MICRO_WORDING = /micro[\s-](usd|d[oó]lar)/i;

describe('T4032 cero «micro» visible en /admin [REQ-UXC24-004, INV-024-007]', () => {
  it('las etiquetas, ayudas y unidades de los parámetros de IA hablan en USD [REQ-UXC24-004] [SC-024-007]', () => {
    for (const [key, field] of Object.entries(AI_FIELD)) {
      expect(`${field.heading} ${field.label} ${field.help}`, key).not.toMatch(MICRO_WORDING);
    }
    expect(AI_FIELD['ai.cost_input_micro_usd_per_mtok'].label).toBe('Tarifa de entrada (USD por millón de tokens)');
    expect(AI_FIELD['ai.cost_output_micro_usd_per_mtok'].label).toBe('Tarifa de salida (USD por millón de tokens)');
    for (const unit of Object.values(AI_UNIT)) expect(unit).not.toMatch(MICRO_WORDING);
  });

  it('el valor guardado en micro-USD se muestra convertido, sin coma flotante', () => {
    expect(aiShownValue('ai.cost_input_micro_usd_per_mtok', '250000')).toBe(usdAmount(250_000));
    expect(aiShownValue('ai.cost_input_micro_usd_per_mtok', '250000')).not.toBe('250000');
    expect(usdAmount(1_500_000)).toBe('1,50');
  });

  it('ningún literal visible de src/presentation/admin menciona «micro-USD» (los comentarios no cuentan)', () => {
    for (const file of readdirSync(DIR).filter((f) => /\.(ts|tsx)$/.test(f))) {
      const code = readFileSync(new URL(file, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const literals = code.match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|"(?:[^"\\\n]|\\.)*"/g) ?? [];
      for (const lit of literals) expect(lit, file).not.toMatch(MICRO_WORDING);
    }
  });
});
