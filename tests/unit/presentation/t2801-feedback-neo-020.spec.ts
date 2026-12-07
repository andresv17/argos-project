/** 020 feedback de Neo tras probar C y D (F4..F6): regresiones dirigidas sobre el cableado de la vista. */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';
import { ContextSelector } from '../../../src/presentation/web/components/ContextSelector.tsx';
import { MINE_CONTEXT_ID, petsTabOptions, TIPIS_TAB_ID, tipiSelectorOptions, type HouseholdView } from '../../../src/presentation/web/view-model.ts';
import { household } from './presentation-fixtures.ts';

const src = (p: string): string => readFileSync(`src/presentation/web/${p}`, 'utf8');

describe('F4: botón Compartir del hero con tooltip «Próximamente»', () => {
  const s = src('components/ShareSoonTip.tsx');
  it('el botón es enfocable (aria-disabled, no disabled), sin acción propia y descrito por el tooltip', () => {
    expect(s).toContain('aria-disabled="true"');
    expect(s).not.toMatch(/\sdisabled\s/);
    expect(s).toContain("'aria-describedby': 'pet-hero-share-tip'");
  });
  it('el tooltip dice «Próximamente» con role=tooltip', () => {
    expect(s).toContain('id="pet-hero-share-tip"');
    expect(s).toContain('role="tooltip"');
    expect(s).toContain('Próximamente');
  });
});

describe('F5: textos de ayuda de Solicitudes (versiones de sati)', () => {
  it('las cuatro versiones propuestas por sati', async () => {
    const { GROUP_TIP } = await import('../../../src/presentation/web/pages/SolicitudesPage.tsx');
    expect(GROUP_TIP.aprobaciones).toBe('Pedidos para cambiar el propietario de una mascota. Nada cambia hasta que quien debe responder lo aprueba; si se rechaza o se cancela, la mascota queda como estaba.');
    expect(GROUP_TIP['co-propiedad']).toBe('Alguien te invita a ser también propietario de una mascota. Si aceptas, comparten su cuidado y las decisiones sobre ella; si rechazas, no cambia nada.');
    expect(GROUP_TIP.tipi).toBe('Una Manada es un hogar compartido donde varias personas cuidan las mismas mascotas. Aquí ves las invitaciones para unirte a uno; al aceptar, verás las mascotas que te asignen según tu rol.');
    expect(GROUP_TIP.disputas).toBe('Casos que se abren cuando dos personas reclaman el mismo microchip o la propiedad de una mascota. Aquí ves el estado de cada caso y, si te lo piden, respondes.');
  });
});

describe('F6: «Gestionar Manadas» en la cabecera y botón «Mis Manadas» en Mascotas', () => {
  const withId = (v: HouseholdView, id: string, name: string, owner: boolean): HouseholdView => ({ ...v, household: { ...v.household, id, name }, isHouseholdOwner: owner });
  const own = withId(household('OWNER'), 'h-own', 'Zeta', true);
  const joinedA = withId(household('CAREGIVER'), 'h-a', 'Alfa', false);
  const joinedB = withId(household('READER'), 'h-b', 'Beta', false);

  it('la cabecera dice «Gestionar Manadas» conservando la insignia y la ruta /households', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/'] }, h(ShellHeader, { displayName: 'Ana', pendingRequests: 0, householdCount: 2, onLogout: () => undefined } as never)));
    expect(html).toContain('Gestionar Manadas');
    expect(html).toContain('data-household-count="2"');
    expect(html).toContain('href="/households"');
    expect(html).not.toMatch(/<\/svg>Manadas</);
  });
  it('sin Manadas solo hay «Mis mascotas»; con Manadas se añade UN botón «Mis Manadas» y ninguna Manada suelto', () => {
    expect(petsTabOptions([]).map((o) => o.label)).toEqual(['Mis mascotas']);
    expect(petsTabOptions([own, joinedA]).map((o) => o.label)).toEqual(['Mis mascotas', 'Mis Manadas']);
    expect(petsTabOptions([own, joinedA]).map((o) => o.id)).toEqual([MINE_CONTEXT_ID, TIPIS_TAB_ID]);
  });
  it('Manadas del selector: propios primero y luego unidos, cada grupo por nombre; con dos Manadas el segundo es elegible', () => {
    const opts = tipiSelectorOptions([joinedB, own, joinedA]);
    expect(opts.map((o) => o.label)).toEqual(['Zeta', 'Alfa', 'Beta']);
    expect(opts.map((o) => o.id)).toEqual(['h-own', 'h-a', 'h-b']);
  });
  it('el selector de manadas reutiliza ContextSelector (tablist con un botón por Tipi, el activo seleccionado) y no hay enlace «Abrir» a Gestionar', () => {
    const html = renderToStaticMarkup(h(ContextSelector, { label: 'Tus Manadas', options: tipiSelectorOptions([own, joinedA]), activeId: 'h-a', onSelect: () => undefined }));
    expect(html).toContain('aria-label="Tus Manadas"');
    expect(html).toMatch(/id="context-tab-h-own"[^>]*aria-selected="false"/);
    expect(html).toMatch(/id="context-tab-h-a"[^>]*aria-selected="true"/);
    expect(html).not.toContain('Abrir');
    expect(html).not.toContain('/households');
  });
  it('/households acepta ?tipi= para abrir esa Manada y PetsPage cablea «Mis Manadas» con selector de Tipi en el formato normal (sin redirigir)', () => {
    expect(src('pages/HouseholdsPage.tsx')).toMatch(/searchParams\.get\('tipi'\)/);
    const p = src('pages/PetsPage.tsx');
    expect(p).toContain('petsTabOptions(');
    expect(p).toContain('tipiSelectorOptions(');
    expect(p).not.toContain('TipiCards');
    expect(p).not.toMatch(/<Link|navigate\(|\?tipi=/);
    expect(p).not.toMatch(/<ContextSelector options=\{options\}/);
  });
});

describe('F7: tooltips con hover solo para ratón', () => {
  it('infoTipHoverOpens: solo pointerType mouse', async () => {
    const { infoTipHoverOpens } = await import('../../../src/presentation/web/info-tip.ts');
    expect([infoTipHoverOpens('mouse'), infoTipHoverOpens('touch'), infoTipHoverOpens('pen'), infoTipHoverOpens('')]).toEqual([true, false, false, false]);
  });
  it('InfoTip y el tooltip de Compartir enlazan pointerenter/leave con esa regla, Esc y clic fuera', () => {
    for (const f of ['components/InfoTip.tsx', 'components/ShareSoonTip.tsx']) {
      const s = src(f);
      expect(s, f).toContain('onPointerEnter');
      expect(s, f).toContain('onPointerLeave');
      expect(s, f).toContain('infoTipHoverOpens');
      expect(s, f).toContain('infoTipKeyCloses');
      expect(s, f).toContain('infoTipOutsideCloses');
    }
    const d = src('components/PetDashboard.tsx');
    expect(d).toContain('<ShareSoonTip');
    expect(d).not.toContain('group-hover:visible');
  });
  it('el tooltip de Compartir renderiza cerrado con aria-expanded=false y abierto no por defecto', async () => {
    const { createElement: h } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { ShareSoonTip } = await import('../../../src/presentation/web/components/ShareSoonTip.tsx');
    const html = renderToStaticMarkup(h(ShareSoonTip));
    expect(html).toContain('data-testid="pet-hero-share"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="tooltip"');
  });
});
