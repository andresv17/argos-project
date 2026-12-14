/**
 * T4031/T4037 (024, Bloque G, [GH:#175]): copy exacto de la fecha de nacimiento y ausencia de «Cualquier dominio sirve.» en registro y «Mi cuenta».
 *
 * @implements REQ-UXC24-002, REQ-UXC24-003
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BIRTH_DATE_HINT, BIRTH_DATE_OPTIONAL_LABEL } from '../../../src/presentation/web/birth-date.ts';

const read = (p: string): string => readFileSync(new URL(`../../../src/presentation/web/${p}`, import.meta.url), 'utf8');

describe('T4031 copy de cuenta y registro [REQ-UXC24-002, REQ-UXC24-003]', () => {
  it('[REQ-UXC24-003] la etiqueta y la ayuda de la fecha de nacimiento son exactas', () => {
    expect(BIRTH_DATE_OPTIONAL_LABEL).toBe('Fecha de nacimiento');
    expect(BIRTH_DATE_HINT).toBe('No se muestra a nadie. Debes tener 18 años o más.');
  });

  it('[REQ-UXC24-002] «Cualquier dominio sirve.» no existe en el código de registro ni de Mi cuenta', () => {
    for (const f of ['birth-date.ts', 'pages/AuthPages.tsx', 'pages/AccountPage.tsx', 'components/AccountBirthDate.tsx']) {
      expect(read(f), f).not.toContain('Cualquier dominio sirve');
      expect(read(f), f).not.toContain('EMAIL_HINT');
    }
  });
});
