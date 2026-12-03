/**
 * T2715 (020, Bloque A): insignia «Beta» en el cascaron compartido de todas las paginas (portal autenticado, acceso, vistas publicas/legales y /admin), con texto unico en `brand.ts`
 * (web y admin), nombre accesible y sin interaccion. Sin jsdom: renderToStaticMarkup e inspeccion de fuente.
 *
 * @implements REQ-UXM20-004
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BetaBadge } from '../../../src/presentation/web/components/BetaBadge.tsx';
import { LegalLayout } from '../../../src/presentation/web/components/LegalLayout.tsx';
import { PublicHeader } from '../../../src/presentation/web/components/PublicHeader.tsx';
import { AuthLayout } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { BETA_ARIA_LABEL as ADMIN_ARIA, BETA_LABEL as ADMIN_LABEL } from '../../../src/presentation/admin/brand.ts';
import { BETA_ARIA_LABEL, BETA_LABEL } from '../../../src/presentation/web/brand.ts';

const src = (p: string): string => readFileSync(`src/presentation/${p}`, 'utf8');
const count = (html: string): number => html.match(/data-testid="beta-badge"/g)?.length ?? 0;

describe('T2715 insignia Beta [REQ-UXM20-004]', () => {
  it('[REQ-UXM20-004] texto unico «Beta» y nombre accesible, iguales en web y admin', () => {
    expect(BETA_LABEL).toBe('Beta');
    expect(BETA_ARIA_LABEL).toBe('Plataforma en fase Beta');
    expect(ADMIN_LABEL).toBe(BETA_LABEL);
    expect(ADMIN_ARIA).toBe(BETA_ARIA_LABEL);
  });
  it('[REQ-UXM20-004] la insignia no es interactiva: sin boton, enlace, tabindex ni onClick', () => {
    const html = renderToStaticMarkup(h(BetaBadge, {}));
    expect(html).toContain('aria-label="Plataforma en fase Beta"');
    expect(html).toContain('>Beta<');
    expect(html).not.toMatch(/<(button|a)\b|tabindex|onclick/i);
    for (const f of ['web/components/BetaBadge.tsx', 'admin/BetaBadge.tsx']) expect(src(f)).not.toMatch(/onClick|tabIndex|<button|<a\b/);
  });
  it('[REQ-UXM20-004] vistas publicas y legales muestran la insignia', () => {
    expect(count(renderToStaticMarkup(h(PublicHeader, {})))).toBe(1);
    expect(count(renderToStaticMarkup(h(MemoryRouter, {}, h(LegalLayout, { title: 'T', updated: '2026-01-01', children: h('p', {}, 'x') }))))).toBe(1);
  });
  it('[REQ-UXM20-004] acceso/registro: la insignia sale en la mitad oscura y en el pie movil', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, {}, h(AuthLayout, { title: 'Entrar', children: h('p', {}, 'x') })));
    expect(count(html)).toBe(2);
    expect(html).toContain('lg:hidden');
  });
  it('[REQ-UXM20-004] AppShell y los dos cascarones de /admin (acceso y cabecera) montan la insignia', () => {
    expect(src('web/pages/AppShell.tsx').match(/<BetaBadge\b/g)).toHaveLength(1);
    expect(src('admin/AdminPortal.tsx').match(/<BetaBadge\b/g)).toHaveLength(2);
  });
});
