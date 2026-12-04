/**
 * T2754 (020, Bloque B, `[GH:#134]`): «Vista previa del resumen» gana jerarquia visual (boton de acento) sin cambiar su destino.
 *
 * @implements REQ-QRF20-005
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SRC = readFileSync('src/presentation/web/components/ShareLinks.tsx', 'utf8');
const FIELD = readFileSync('src/presentation/web/components/Field.tsx', 'utf8');
const block = SRC.slice(SRC.indexOf('data-testid="summary-preview-cta"'), SRC.indexOf('data-testid="summary-preview-cta"') + 400);

describe('T2754 CTA de vista previa [REQ-QRF20-005]', () => {
  it('[REQ-QRF20-005] usa el Button de acento (jerarquia destacada), no un enlace subrayado', () => {
    expect(block).toContain('<Button variant="accent" onClick={props.onPreview}>');
    expect(block).toContain('Ver vista previa del resumen');
    expect(SRC).not.toContain('text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota">\n            Ver vista previa');
    expect(FIELD).toContain("accent: 'bg-lime text-forest");
  });
  it('[REQ-QRF20-005] el destino no cambia: onPreview sigue siendo la misma funcion que navega a la vista previa', () => {
    expect(SRC).toContain('onPreview={preview}');
    const preview = SRC.slice(SRC.indexOf('const preview = (): void =>'), SRC.indexOf('const preview = (): void =>') + 900);
    expect(preview).toMatch(/navigate\(/);
    expect(preview).toContain('resumen');
  });
  it('[REQ-QRF20-005] el control sigue siendo un unico boton accesible de al menos 44 px', () => {
    expect(SRC.match(/Ver vista previa del resumen/g)).toHaveLength(1);
    expect(FIELD).toContain("md: 'min-h-12 px-5 text-sm'");
  });
});
