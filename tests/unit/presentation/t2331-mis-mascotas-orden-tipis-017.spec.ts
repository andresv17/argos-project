/**
 * T2331 (Feature 017, Bloque C, GH #120; PRUEBAS ROJAS hasta T2332; `/keymaker`): (1) «Mis mascotas» muestra SOLO mascotas propias (titular o co-propietario `ACTIVE`) y (2) orden de Tipis
 * (principal primero, resto alfabetico `es` estable). `REQ-MPT17-001`, `REQ-MPT17-002`, `SC-017-005`.
 *
 * Contrato que fijan estas pruebas para T2332 (nombres a respetar o a renegociar con /architect; ambos en `src/presentation/web/view-model.ts`, funciones puras, sin React ni red):
 *  - `ownedPetCards(cards)`: conserva solo las tarjetas con `myRole === 'OWNER'` (rol efectivo OWNER = titular o co-propietario ACTIVE, `REQ-OWN12-007`); orden y objetos intactos, sin mutar la entrada.
 *    La lista del contexto Tipi (`/households/{id}/pets`) NO se filtra: las compartidas ajenas se ven solo bajo `[NOMBRE-TIPI]`.
 *  - `orderHouseholds(households)`: el Tipi principal (el mas antiguo, `principalHouseholdId` de `scene-view.ts`) primero y el resto por `localeCompare('es')` del nombre, estable ante empates; no muta.
 *  - `contextOptions(households)` usa ese orden tras la opcion fija «Mis mascotas».
 * Los modulos se cargan con `import()` dentro de cada prueba para contar rojo por caso (no por archivo). Sin jsdom: reglas puras e inspeccion de fuentes.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contextOptions, MINE_CONTEXT_ID } from '../../../src/presentation/web/view-model.ts';
import type { HouseholdView, PetCardView } from '../../../src/presentation/web/view-model.ts';
import { OTHER, card, household } from './presentation-fixtures.ts';

const PETS_PAGE = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
type VM = {
  ownedPetCards: (cards: readonly PetCardView[]) => PetCardView[];
  orderHouseholds: (households: readonly HouseholdView[]) => HouseholdView[];
};
const vm = async (): Promise<VM> => (await import('../../../src/presentation/web/view-model.ts')) as unknown as VM;

const idsOf = (cards: readonly PetCardView[]): string[] => cards.map((c) => c.profile.id);
const named = (id: string, name: string, createdAt: string): HouseholdView => {
  const base = household('OWNER');
  return { ...base, household: { ...base.household, id, name, createdAt } } as HouseholdView;
};
const names = (hs: readonly HouseholdView[]): string[] => hs.map((h) => h.household.name);

describe('T2331 (1) «Mis mascotas» solo titular o co-propietario ACTIVE (REQ-MPT17-001)', () => {
  const titular = card('p-titular', 'Argos');
  const coOwner = card('p-co', 'Kira', { owner: OTHER, ownerName: 'María', role: 'OWNER' });
  const sharedAdmin = card('p-admin', 'Luna', { owner: OTHER, role: 'ADMIN' });
  const sharedCaregiver = card('p-care', 'Milo', { owner: OTHER, role: 'CAREGIVER' });
  const sharedReader = card('p-read', 'Nyx', { owner: OTHER, role: 'READER' });

  it('[SC-017-005] conserva la propia y la co-poseida ACTIVE (OWNER de mascota ajena) y descarta las compartidas por Tipis ajenos, cualquiera sea su rol', async () => {
    const all = [sharedReader, titular, sharedAdmin, coOwner, sharedCaregiver];
    expect(idsOf((await vm()).ownedPetCards(all))).toEqual(['p-titular', 'p-co']);
  });

  it('conserva el orden recibido y los mismos objetos; no muta la entrada', async () => {
    const all = [coOwner, sharedReader, titular];
    const snapshot = [...all];
    const result = (await vm()).ownedPetCards(all);
    expect(result).toEqual([coOwner, titular]);
    expect(result[0]).toBe(coOwner);
    expect(all).toEqual(snapshot);
  });

  it('lista vacia o sin propias: lista vacia (el estado vacio lo explica la pagina, no un control muerto)', async () => {
    const { ownedPetCards } = await vm();
    expect(ownedPetCards([])).toEqual([]);
    expect(ownedPetCards([sharedAdmin, sharedReader])).toEqual([]);
  });

  it('[REQ-MPT17-001] el filtro vive en la lista del ViewModel que consume PetsPage, solo en el contexto «Mis mascotas»: PetsPage importa y aplica ownedPetCards; el contexto Tipi no lo aplica', () => {
    expect(PETS_PAGE).toMatch(/\bownedPetCards\b/);
    const context = /context\.kind === 'MINE'\s*\?\s*([\s\S]*?)\n\s*:\s*([\s\S]*?)\.pets;/.exec(PETS_PAGE);
    expect(context?.length).toBe(3);
    expect(context![1]).toMatch(/ownedPetCards\(/);
    expect(context![2]).not.toMatch(/ownedPetCards\(/);
  });
});

describe('T2331 (2) orden de Tipis: principal primero, resto alfabetico estable (REQ-MPT17-002)', () => {
  const principal = named('h-z', 'Zeta (principal)', '2026-01-01T10:00:00.000Z');
  const casa = named('h-c', 'casa Norte', '2026-03-01T10:00:00.000Z');
  const alfa = named('h-a', 'Árbol', '2026-04-01T10:00:00.000Z');
  const beta = named('h-b', 'Beta', '2026-02-01T10:00:00.000Z');

  it('el Tipi principal (el mas antiguo) va primero aunque su nombre sea el ultimo; el resto por orden alfabetico `es`', async () => {
    const { orderHouseholds } = await vm();
    expect(names(orderHouseholds([casa, alfa, principal, beta]))).toEqual(['Zeta (principal)', 'Árbol', 'Beta', 'casa Norte']);
  });

  it('es estable: nombres iguales conservan el orden de entrada; no muta el arreglo recibido', async () => {
    const { orderHouseholds } = await vm();
    const dupA = named('h-1', 'Casa', '2026-05-01T10:00:00.000Z');
    const dupB = named('h-2', 'Casa', '2026-06-01T10:00:00.000Z');
    const input = [dupB, principal, dupA];
    const copy = [...input];
    expect(orderHouseholds(input).map((h) => h.household.id)).toEqual(['h-z', 'h-2', 'h-1']);
    expect(input).toEqual(copy);
  });

  it('un solo Tipi o ninguno: sin cambios; el principal no se duplica', async () => {
    const { orderHouseholds } = await vm();
    expect(orderHouseholds([])).toEqual([]);
    expect(orderHouseholds([casa])).toEqual([casa]);
    expect(orderHouseholds([principal, casa]).filter((h) => h.household.id === 'h-z')).toHaveLength(1);
  });

  it('contextOptions deja «Mis mascotas» fija al inicio y luego los Tipis en ese orden', async () => {
    await vm();
    const options = contextOptions([casa, alfa, principal, beta]);
    expect(options[0]!.id).toBe(MINE_CONTEXT_ID);
    expect(options.slice(1).map((o) => o.label)).toEqual(['Zeta (principal)', 'Árbol', 'Beta', 'casa Norte']);
  });

  it('la lista de Tipis de la pagina «Tipis» tambien se ordena con la misma regla (fuente unica, no un sort propio)', () => {
    const page = readFileSync('src/presentation/web/pages/HouseholdsPage.tsx', 'utf8');
    expect(page).toMatch(/\borderHouseholds\b/);
  });
});
