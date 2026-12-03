/**
 * T2712 (020, Bloque A): el aviso «Ficha de XXXX en Mis mascotas» se limpia al cambiar de pestana o de mascota. Inspeccion de fuente (sin jsdom).
 *
 * @implements REQ-UXM20-002
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
const between = (from: string, to: string): string => page.slice(page.indexOf(from), page.indexOf(to, page.indexOf(from)));

describe('T2712 el aviso de «Gestionar en Mis mascotas» no persiste [REQ-UXM20-002]', () => {
  it('[REQ-UXM20-002] se fija solo en manageInMine', () => {
    expect(page).toContain('setNotice(`Ficha de ${petName} en Mis mascotas.`)');
  });
  it('[REQ-UXM20-002] cambiar de pestana (onTabChange) limpia el aviso', () => {
    expect(between('const onTabChange', 'const householdChoices')).toContain('setNotice(null)');
  });
  it('[REQ-UXM20-002] elegir otra mascota en el riel limpia el aviso, y reseleccionar la misma no', () => {
    const select = between('onSelect={(id) =>', 'setActivePetId(id)');
    expect(select).toContain('if (id !== activePetId)');
    expect(select).toContain('setNotice(null)');
  });
});
