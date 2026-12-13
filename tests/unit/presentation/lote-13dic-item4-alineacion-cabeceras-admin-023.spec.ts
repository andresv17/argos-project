import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Lote 2026-12-13, ítem 4 (023): la tarjeta principal de cada pestaña de /admin arranca a la misma altura (`mt-6` bajo el título «Administración»); Solicitudes y Usuarios no lo tenían y saltaban
 * 24 px respecto de las demás al cambiar de pestaña. Escaneo de fuentes (el repo no tiene DOM).
 * @implements REQ-USR23-006
 */
const ROOT: Record<string, string> = {
  'RegistrationsPanel.tsx': 'aria-labelledby="registrations-heading"',
  'UsersPanel.tsx': 'aria-labelledby="users-heading"',
  'AdministratorsPanel.tsx': 'aria-labelledby="administrators-heading"',
  'PromoPanel.tsx': 'aria-labelledby="promo-heading"',
  'SuggestionsPanel.tsx': 'aria-labelledby="suggestions-heading"',
  'ParametersPanel.tsx': 'aria-labelledby="parameters-heading"',
  'LegalReferencePanel.tsx': 'aria-labelledby="legal-reference-heading"',
  'AboutPanel.tsx': 'aria-labelledby="about-heading"',
};

describe('cabecera de cada pestaña de /admin con el mismo margen superior', () => {
  it.each(Object.entries(ROOT))('%s: la tarjeta raíz lleva mt-6', (file, marker) => {
    const line = readFileSync(`src/presentation/admin/${file}`, 'utf8')
      .split('\n')
      .find((l) => l.includes('<section') && l.includes(marker));
    expect(line, `${file} sin <section ${marker}>`).toContain(marker);
    expect(line).toMatch(/className="[^"]*\bmt-6\b/);
  });
});
