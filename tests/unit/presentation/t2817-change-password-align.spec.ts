/** T2817 [REQ-CLI20-005] «Cambiar contraseña»: etiquetas cortas de una línea y texto auxiliar fuera de la etiqueta; las cajas se alinean arriba. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PASSWORD_RULES_HELP } from '../../../src/presentation/web/pages/AccountPage.tsx';

const src = readFileSync('src/presentation/web/pages/AccountPage.tsx', 'utf8');

describe('T2817 Cambiar contraseña alineada', () => {
  it('[REQ-CLI20-005] ambas etiquetas son cortas (misma altura) y el texto auxiliar está fuera de ellas', () => {
    expect(src).toContain('label="Contraseña actual"');
    expect(src).toContain('label="Contraseña nueva"');
    expect(src).not.toMatch(/label="Contraseña nueva \(/);
    expect(PASSWORD_RULES_HELP).toMatch(/10 a 128/);
    expect(src).toMatch(/data-testid="password-fields" className="grid items-start/);
  });
});
