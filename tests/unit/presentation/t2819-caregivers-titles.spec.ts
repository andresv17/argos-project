/** T2819 [REQ-CLI20-008] Cuidadores: títulos nuevos, subtítulo e InfoTip junto al aviso de acceso. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as care from '../../../src/presentation/web/care-view.ts';
import * as links from '../../../src/presentation/web/care-link-view.ts';

const panel = readFileSync('src/presentation/web/components/CarePanel.tsx', 'utf8');

describe('T2819 títulos de Cuidadores', () => {
  it('[REQ-CLI20-008] textos literales de Neo', () => {
    expect(care.CARE_ACCESS_TITLE).toBe('Cuidadores registrados en tu Manada');
    expect(care.CARE_ACCESS_SUBTITLE).toBe('Qué puede hacer cada cuidador');
    expect(links.CARE_LINKS_TITLE).toBe('Enlaces temporales para cuidadores no registrados');
    expect(care.CARE_ACCESS_INFOTIP).toBe('El cuidador debe tener cuenta creada en la plataforma y haber sido agregado antes a la Manada con rol Cuidador.');
    expect(care.CARE_ACCESS_REQUIREMENT).toBe('Para dar acceso, el cuidador debe ser miembro activo de una Manada con rol Cuidador y tener esta mascota asignada.');
  });
  it('[REQ-CLI20-008] la tarjeta usa el subtítulo como línea y el InfoTip acompaña al aviso', () => {
    expect(panel).toMatch(/title=\{CARE_ACCESS_TITLE\} line=\{CARE_ACCESS_SUBTITLE\}/);
    expect(panel).toMatch(/\{CARE_ACCESS_REQUIREMENT\}<\/p><InfoTip id=\{`care-access-tip-\$\{petId\}`\}[^>]*>\{CARE_ACCESS_INFOTIP\}<\/InfoTip>/);
  });
});
