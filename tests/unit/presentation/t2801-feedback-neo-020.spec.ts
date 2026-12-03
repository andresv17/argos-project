/** 020 feedback de Neo tras probar C y D (F4..F6): regresiones dirigidas sobre el cableado de la vista. */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';
import { TipiCards } from '../../../src/presentation/web/components/TipiCards.tsx';
import { MINE_CONTEXT_ID, petsTabOptions, TIPIS_TAB_ID, tipiCardOrder, type HouseholdView } from '../../../src/presentation/web/view-model.ts';
import { household } from './presentation-fixtures.ts';

const src = (p: string): string => readFileSync(`src/presentation/web/${p}`, 'utf8');

describe('F4: botón Compartir del hero con tooltip «Próximamente»', () => {
  const s = src('components/PetDashboard.tsx');
  const block = s.slice(s.indexOf('data-testid="pet-hero-share"') - 400, s.indexOf('data-testid="pet-hero-share"') + 1400);
  it('el botón es enfocable (aria-disabled, no disabled), sin acción y descrito por el tooltip', () => {
    expect(block).toContain('aria-disabled="true"');
    expect(block).not.toMatch(/\sdisabled\s/);
    expect(block).toContain('aria-describedby="pet-hero-share-tip"');
    expect(block).not.toMatch(/data-testid="pet-hero-share"[^>]*onClick/);
  });
  it('el tooltip dice «Próximamente», role=tooltip, visible al pasar el cursor y al recibir foco', () => {
    expect(block).toContain('id="pet-hero-share-tip"');
    expect(block).toContain('role="tooltip"');
    expect(block).toContain('Próximamente');
    expect(block).toContain('group-hover:visible');
    expect(block).toContain('group-focus-within:visible');
  });
});

describe('F5: textos de ayuda de Solicitudes (versiones de sati)', () => {
  it('las cuatro versiones propuestas por sati', async () => {
    const { GROUP_TIP } = await import('../../../src/presentation/web/pages/SolicitudesPage.tsx');
    expect(GROUP_TIP.aprobaciones).toBe('Pedidos para cambiar el propietario de una mascota. Nada cambia hasta que quien debe responder lo aprueba; si se rechaza o se cancela, la mascota queda como estaba.');
    expect(GROUP_TIP['co-propiedad']).toBe('Alguien te invita a ser también propietario de una mascota. Si aceptas, comparten su cuidado y las decisiones sobre ella; si rechazas, no cambia nada.');
    expect(GROUP_TIP.tipi).toBe('Un Tipi es un hogar compartido donde varias personas cuidan las mismas mascotas. Aquí ves las invitaciones para unirte a uno; al aceptar, verás las mascotas que te asignen según tu rol.');
    expect(GROUP_TIP.disputas).toBe('Casos que se abren cuando dos personas reclaman el mismo microchip o la propiedad de una mascota. Aquí ves el estado de cada caso y, si te lo piden, respondes.');
  });
});

describe('F6: «Gestionar Tipis» en la cabecera y botón «Mis Tipis» en Mascotas', () => {
  const withId = (v: HouseholdView, id: string, name: string, owner: boolean): HouseholdView => ({ ...v, household: { ...v.household, id, name }, isHouseholdOwner: owner });
  const own = withId(household('OWNER'), 'h-own', 'Zeta', true);
  const joinedA = withId(household('CAREGIVER'), 'h-a', 'Alfa', false);
  const joinedB = withId(household('READER'), 'h-b', 'Beta', false);

  it('la cabecera dice «Gestionar Tipis» conservando la insignia y la ruta /households', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/'] }, h(ShellHeader, { displayName: 'Ana', pendingRequests: 0, householdCount: 2, onLogout: () => undefined } as never)));
    expect(html).toContain('Gestionar Tipis');
    expect(html).toContain('data-household-count="2"');
    expect(html).toContain('href="/households"');
    expect(html).not.toMatch(/<\/svg>Tipis</);
  });
  it('sin Tipis solo hay «Mis mascotas»; con Tipis se añade UN botón «Mis Tipis» y ningún Tipi suelto', () => {
    expect(petsTabOptions([], MINE_CONTEXT_ID).map((o) => o.label)).toEqual(['Mis mascotas']);
    expect(petsTabOptions([own, joinedA], MINE_CONTEXT_ID).map((o) => o.label)).toEqual(['Mis mascotas', 'Mis Tipis']);
    expect(petsTabOptions([own, joinedA], MINE_CONTEXT_ID).map((o) => o.id)).toEqual([MINE_CONTEXT_ID, TIPIS_TAB_ID]);
  });
  it('tarjetas: propios primero y luego unidos, cada grupo por nombre', () => {
    expect(tipiCardOrder([joinedB, own, joinedA]).map((v) => v.household.name)).toEqual(['Zeta', 'Alfa', 'Beta']);
  });
  it('cada tarjeta trae «Abrir» (con nombre accesible) hacia el detalle actual /households?tipi=<id>', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/'] }, h(TipiCards, { households: [own, joinedA] })));
    expect(html).toContain('href="/households?tipi=h-own"');
    expect(html).toContain('href="/households?tipi=h-a"');
    expect(html.match(/>Abrir</g)?.length).toBe(2);
    expect(html).toContain('sr-only');
    expect(html).toContain('Zeta');
  });
  it('/households acepta ?tipi= para abrir ese Tipi y PetsPage cablea el botón sin pestañas por Tipi', () => {
    expect(src('pages/HouseholdsPage.tsx')).toMatch(/searchParams\.get\('tipi'\)/);
    const p = src('pages/PetsPage.tsx');
    expect(p).toContain('petsTabOptions(');
    expect(p).toContain('<TipiCards');
    expect(p).not.toMatch(/<ContextSelector options=\{options\}/);
  });
});
