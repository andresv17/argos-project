/** T2813 [REQ-CLI20-002] solo el rótulo de la pestaña pasa de «Parámetros» a «Salud»; el id del módulo no cambia. */
import { describe, expect, it } from 'vitest';
import { RECORD_MODULES } from '../../../src/presentation/web/records.ts';

describe('T2813 pestaña «Salud»', () => {
  it('[REQ-CLI20-002] el módulo customParameters se rotula «Salud» y conserva su id y su formulario', () => {
    const m = RECORD_MODULES.find((x) => x.id === 'customParameters')!;
    expect([m.tabLabel, m.formTitle]).toEqual(['Salud', 'Registrar parámetro']);
    expect(RECORD_MODULES.map((x) => x.tabLabel)).not.toContain('Parámetros');
  });
});
