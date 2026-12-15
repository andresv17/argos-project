/**
 * T2651 (019, Bloque C): Portal web secundario segun los drafts 3..8 y 10. Sin jsdom: renderToStaticMarkup e inspeccion de fuente. Cubre: cabecera con burbuja (Comunidad, Seguridad, Ajustes),
 * escena solo en Hogares, «Volver» unico, iconos locales (sin CDN), sin mayusculas por codigo y textos legales / de Acerca de intactos (los de Superdesign son solo muestra).
 *
 * @implements REQ-SEC19-001, REQ-VER19-003, REQ-VIS19-004, REQ-VIS19-005, REQ-MAS19-003
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { GLASS_CARD, HERO_BUBBLE, HERO_TITLE, PortalHero } from '../../../src/presentation/web/components/PortalHero.tsx';
import { ExportSection } from '../../../src/presentation/web/pages/BackupPage.tsx';
import { TipiInvitationsNotice } from '../../../src/presentation/web/pages/HouseholdsPage.tsx';
import { PrivacyPolicyPage } from '../../../src/presentation/web/pages/PrivacyPolicyPage.tsx';
import { TermsPage } from '../../../src/presentation/web/pages/TermsPage.tsx';
import { TipiPetsSelector } from '../../../src/presentation/web/components/TipiPetsSelector.tsx';

const src = (p: string): string => readFileSync(p, 'utf8');
const page = (name: string): string => src(`src/presentation/web/pages/${name}.tsx`);
const render = (el: Parameters<typeof renderToStaticMarkup>[0]): string => renderToStaticMarkup(h(MemoryRouter, null, el));

describe('T2651 cabecera con degradado y burbujas [REQ-SEC19-001]', () => {
  it('[REQ-SEC19-001] PortalHero pinta h1 (el de la pantalla), burbuja lime y descripcion', () => {
    const html = render(h(PortalHero, { heading: h('h1', { className: HERO_TITLE }, 'Manadas'), bubble: h('span', { className: HERO_BUBBLE }, 'Comunidad'), description: 'Texto' }));
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('bg-hero-gradient-radial');
    expect(html).toContain('bg-lime');
    expect(html).toContain('Comunidad');
  });
  it('[REQ-SEC19-001] Hogares «Comunidad», Respaldo «Seguridad» y Perfil «Ajustes» usan la burbuja del draft', () => {
    expect(page('HouseholdsPage')).toMatch(/HERO_BUBBLE\}>Comunidad</);
    expect(page('BackupPage')).toMatch(/HERO_BUBBLE\}>Seguridad</);
    expect(page('AccountPage')).toMatch(/HERO_BUBBLE\}>Ajustes</);
    // 023 (Neo): las burbujas de banner van sin icono.
    expect(page('BackupPage')).not.toMatch(/name="shield-check"/);
  });
  it('las seis pantallas empiezan con «Volver» (posicion unica) y conservan su h1 real', () => {
    for (const [file, h1] of [['HouseholdsPage', '{HP.p}'], ['BackupPage', 'Respaldo'], ['AccountPage', 'Perfil'], ['SolicitudesPage', 'Solicitudes']] as const) {
      const text = page(file);
      expect(text, file).toContain('<BackLink to="/">Volver a Mascotas</BackLink>');
      expect(text, file).toContain(`>${h1}</h1>`);
    }
    expect(src('src/presentation/web/components/PhotoAlbum.tsx')).toContain('Volver a la ficha');
    expect(page('SummaryPreviewPage')).toContain('>Volver</BackButton>');
  });
});

describe('T2651 Hogares: escena intacta y formulario oscuro [REQ-MAS19-003]', () => {
  it('HomeScene sigue montada en Hogares (pestana y escena propia) y PetsPage no la monta', () => {
    expect(page('HouseholdsPage').match(/<HomeScene\b/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(page('PetsPage')).not.toMatch(/HomeScene/);
  });
  it('el aviso de invitaciones es una tarjeta de vidrio sin region live y sin Manadas no pinta nada', () => {
    expect(render(h(TipiInvitationsNotice, { count: 0 }))).toBe('');
    const html = render(h(TipiInvitationsNotice, { count: 2 }));
    expect(html).toContain('Invitaciones de Manada');
    expect(html).toContain('href="/solicitudes#tipi"');
    expect(html).not.toMatch(/aria-live|role="status"/);
  });
  it('el selector de mascotas oscuro conserva casillas nativas y textos reales', () => {
    const html = render(h(TipiPetsSelector, { pets: [], failed: false, selected: [], onToggle: () => undefined, tone: 'dark' }));
    expect(html).toContain('Aún no tienes mascotas propias para asignar');
    expect(html).toContain('text-white');
  });
});

describe('T2651 Respaldo y estilos compartidos [REQ-SEC19-001]', () => {
  it('[REQ-SEC19-001] Exportar conserva el boton «Descargar respaldo», la leyenda de sintomas y la lista de contenido', () => {
    const html = render(h(ExportSection, { onDownload: () => undefined }));
    expect(html).toContain('>Descargar respaldo<');
    expect(html).toContain('Este registro no sustituye la consulta veterinaria');
    expect(html).toContain('Perfiles de mascotas');
    expect(html).toContain(GLASS_CARD.split(' ')[0] as string);
  });
  it('[EDGE-019-005] ninguna pantalla del bloque carga recursos externos ni iconos por CDN', () => {
    for (const f of ['HouseholdsPage', 'BackupPage', 'AccountPage', 'SolicitudesPage', 'AlbumPage', 'SummaryPreviewPage', 'ChooseUsernamePage', 'AccountStatusPage', 'AboutPage']) {
      expect(page(f), f).not.toMatch(/https?:\/\/|iconify|unsplash|dicebear|pravatar/i);
    }
    expect(src('src/presentation/web/components/PortalHero.tsx')).not.toMatch(/https?:\/\//);
  });
  it('sin `uppercase` ni `text-transform` en el bloque (Q19-04)', () => {
    for (const f of ['pages/HouseholdsPage', 'pages/BackupPage', 'pages/AccountPage', 'pages/SolicitudesPage', 'components/PortalHero', 'components/PhotoAlbum']) {
      expect(src(`src/presentation/web/${f}.tsx`), f).not.toMatch(/uppercase|text-transform/);
    }
  });
});

describe('T2651 textos legales y de Acerca de intactos [REQ-VER19-003]', () => {
  it('[REQ-VER19-003] /terminos y /privacidad renderizan exactamente la fixture vigente (los textos de Superdesign no se copian)', () => {
    expect(render(h(TermsPage))).toBe(src('tests/fixtures/legal-013/terms-baseline.html'));
    expect(render(h(PrivacyPolicyPage))).toBe(src('tests/fixtures/legal-013/privacy-baseline.html'));
  });
  it('[REQ-VER19-003] el texto de Acerca de viene del markdown publicado, no del draft', () => {
    const about = page('AboutPage');
    expect(about).toContain('AboutMarkdownView');
    expect(about).not.toMatch(/refugio digital|Nuestra misión|Cookies/);
  });
});
