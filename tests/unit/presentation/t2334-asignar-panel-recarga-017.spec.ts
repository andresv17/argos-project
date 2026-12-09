/**
 * T2334 / MEDIA-1 de T2333 (Feature 017, `/keymaker`): recargar las mascotas de la Manada tras «Asignar a la Manada» NO desmonta el panel «Asignar mis mascotas» (conserva el mensaje de exito y el foco del h4).
 * La causa era `setPets(null)` en cada recarga de `useHouseholdPets`: el panel solo se dibuja con `pets !== null`. `REQ-MPT17-003`, `NFR-017-004` (acta oracle T2333, MEDIA-1; acta sati T2330 §3.5).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { petsStateOnReload, type HouseholdPetsState } from '../../../src/presentation/web/tipi-pets.ts';

const PAGE = readFileSync('src/presentation/web/pages/HouseholdsPage.tsx', 'utf8');
const loaded: HouseholdPetsState<string> = { householdId: 'h1', pets: ['Argos', 'Luna'], failed: false };

describe('MEDIA-1 recarga de mascotas de la Manada sin pasar por null (REQ-MPT17-003, NFR-017-004)', () => {
  it('recargar el misma Manada conserva la lista (el panel sigue montado, con su foco y su mensaje)', () => {
    expect(petsStateOnReload(loaded, 'h1')).toEqual({ householdId: 'h1', pets: ['Argos', 'Luna'], failed: false });
  });

  it('recargar el misma Manada tras un fallo limpia `failed` pero conserva la lista', () => {
    expect(petsStateOnReload({ ...loaded, failed: true }, 'h1')).toEqual({ householdId: 'h1', pets: ['Argos', 'Luna'], failed: false });
  });

  it('cambiar de Tipi vuelve a null: nunca se muestran mascotas de la Manada anterior', () => {
    expect(petsStateOnReload(loaded, 'h2')).toEqual({ householdId: 'h2', pets: null, failed: false });
  });

  it('el hook usa la transicion pura y ya no hace setPets(null) en cada recarga; el panel sigue montado mientras `pets` no sea null', () => {
    const hook = PAGE.slice(PAGE.indexOf('function useHouseholdPets'), PAGE.indexOf('const PET_TONE_CLASS'));
    expect(hook).toContain('petsStateOnReload(cur, householdId)');
    expect(hook).not.toMatch(/setPets\(null\)/);
    expect(hook).toContain('state.householdId === householdId');
  });

  it('el panel conserva el mensaje de exito y enfoca el h4 tras asignar (el desmontaje era la causa)', () => {
    const panel = PAGE.slice(PAGE.indexOf('export function AssignMyPetsPanel'), PAGE.indexOf('function HouseholdDetail('));
    expect(panel).toContain("setDone(selected.length === 1 ? `1 mascota asignada a ${HP.esta}.` : `${selected.length} mascotas asignadas a ${HP.esta}.`)");
    expect(panel).toContain('headingRef.current?.focus()');
    expect(panel).toMatch(/candidates\.length === 0 && done === ''/); // con todas asignadas el panel sigue visible mientras haya mensaje de exito
  });
});
