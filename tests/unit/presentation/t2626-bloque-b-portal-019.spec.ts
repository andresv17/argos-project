/**
 * T2626 (019, Bloque B): Portal web principal. Mascotas (riel, hero con y sin foto, escena oculta frente a Hogares), acceso (solo Google, sin Apple, logo al final,
 * cifras con umbral intacto) y vistas publicas con textos reales. Sin jsdom: renderToStaticMarkup e inspeccion de fuente.
 *
 * @implements REQ-MAS19-001, REQ-MAS19-002, REQ-MAS19-003, REQ-ACC19-001, REQ-PUB19-001, EDGE-019-001, EDGE-019-002
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PetCardList } from '../../../src/presentation/web/components/PetCards.tsx';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { PublicStatsBlock } from '../../../src/presentation/web/components/PublicStatsBlock.tsx';
import { EmergencyPublicDocument } from '../../../src/presentation/web/pages/EmergencyPublicPage.tsx';
import { AuthLayout } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { card, dashboard } from './presentation-fixtures.ts';

const src = (p: string): string => readFileSync(p, 'utf8');
const noop = (): void => undefined;
const asyncNoop = async (): Promise<void> => undefined;
const renderDash = (avatarVersion: number | null): string => {
  const base = dashboard('OWNER');
  const view = { ...base, profile: { ...base.profile, ...(avatarVersion === null ? {} : { avatarVersion }) } } as typeof base;
  return renderToStaticMarkup(h(PetDashboard, { dashboard: view, activeTab: 'weights', onTabChange: noop, onAddRecord: asyncNoop, onEdit: noop, onDelete: noop }));
};

describe('T2626 Mascotas: escena oculta y Hogares intacto [REQ-MAS19-003]', () => {
  it('[REQ-MAS19-003][SC-019-004] PetsPage no importa ni monta HomeSceneImage; los modulos de escena siguen existiendo', () => {
    const pets = src('src/presentation/web/pages/PetsPage.tsx');
    expect(pets).not.toMatch(/HomeSceneImage/);
    for (const f of ['components/HomeScene.tsx', 'components/HomeSceneImage.tsx', 'scene-api.ts', 'scene-view.ts']) expect(src(`src/presentation/web/${f}`).length, f).toBeGreaterThan(100);
  });
  it('[REQ-MAS19-003][SC-019-004] HouseholdsPage conserva HomeScene montada (pestana escena y escena propia)', () => {
    const hh = src('src/presentation/web/pages/HouseholdsPage.tsx');
    expect(hh.match(/<HomeScene\b/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });
});

describe('T2626 Mascotas: riel y hero [REQ-MAS19-001][REQ-MAS19-002][EDGE-019-001]', () => {
  it('[REQ-MAS19-001] el riel es un listbox horizontal de pildoras con opciones reales y un unico «Nueva mascota» en PetsPage', () => {
    const html = renderToStaticMarkup(h(PetCardList, { cards: [card('p1', 'Luna'), card('p2', 'Toby')], activePetId: 'p1', onSelect: noop }));
    expect(html).toContain('role="listbox"');
    expect(html.match(/role="option"/g)).toHaveLength(2);
    expect(html).toContain('aria-selected="true"');
    expect(html).not.toContain('lg:flex-col');
    expect(html).toContain('bg-midnight');
    // T2711 (020): el «+» pasa a PetsRailAddButton (alterna con aria-expanded); PetsPage lo monta una sola vez.
    expect(src('src/presentation/web/components/PetsRailAddButton.tsx').match(/>Nueva mascota<\/span>/g)).toHaveLength(1);
    expect(src('src/presentation/web/pages/PetsPage.tsx').match(/<PetsRailAddButton\b/g)).toHaveLength(1);
  });
  it('[REQ-MAS19-002][REQ-MAS19-001] con foto: cuadro principal y la misma foto difuminada como fondo, ambas rutas locales', () => {
    const html = renderDash(2);
    expect(html).toContain('data-testid="pet-hero"');
    expect(html).toContain('data-testid="pet-hero-backdrop"');
    expect(html).toContain('blur-2xl');
    const paths = [...html.matchAll(/src="(\/api\/pets\/[^"]+\/avatar\?v=2)"/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThanOrEqual(2);
    expect(new Set(paths).size).toBe(1);
    expect(html).not.toMatch(/src="https?:/);
  });
  it('sin foto (EDGE-019-001): degradado sin fondo difuminado y avatar actual (iniciales) en el cuadro', () => {
    const html = renderDash(null);
    expect(html).toContain('data-testid="pet-hero"');
    expect(html).not.toContain('pet-hero-backdrop');
    expect(html).not.toContain('<img');
    expect(html).toContain('bg-hero-gradient');
  });
});

describe('T2626 Acceso [REQ-ACC19-001][EDGE-019-002]', () => {
  const auth = src('src/presentation/web/pages/AuthPages.tsx');
  it('[REQ-ACC19-001][SC-019-005] solo Google: ninguna mencion a Apple y un unico enlace «Continuar con Google» por pantalla', () => {
    expect(auth).not.toMatch(/apple/i);
    expect(auth.match(/^\s+Continuar con Google$/gm)).toHaveLength(1);
  });
  it('el icono de Google es local (SVG en linea), sin recursos externos', () => {
    expect(auth).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    expect(auth).not.toMatch(/iconify|logos:google/);
  });
  it('[REQ-ACC19-001][SC-019-005] logo Tipi al final de la columna del formulario y cifras en la mitad oscura', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(AuthLayout, { title: 'Entrar', tabs: 'login', aside: h(PublicStatsBlock, { stats: { owners: 1234, pets: 2345 } }), children: [h('p', { key: 'a' }, 'cuerpo')] })));
    expect(html.indexOf('cuerpo')).toBeLessThan(html.indexOf('data-testid="auth-logo-footer"'));
    expect(html).toContain('data-testid="public-stats"');
    expect(html).toContain('aria-label="Tipi en cifras"');
    expect(html).toMatch(/dueños confían en nosotros/);
    expect(html).not.toContain('aria-live');
    expect(html).toContain('alt="Tipi"');
  });
  it('[EDGE-019-002][REQ-ACC19-001] el umbral +50 sigue decidido por usePublicStats y las cifras solo se piden en /login', () => {
    expect(auth.match(/usePublicStats\(\)/g)).toHaveLength(1);
    expect(src('src/presentation/web/components/PublicStatsBlock.tsx')).not.toMatch(/fetch|usePublicStats|threshold/); // solo presenta; el umbral vive en el servidor
  });
});

describe('T2626 Vistas publicas con textos reales [REQ-PUB19-001]', () => {
  it('[REQ-PUB19-001] emergencia: tarjeta oscura con textos del contrato, sin enlaces tel: ni imagenes', () => {
    const html = renderToStaticMarkup(h(EmergencyPublicDocument, { state: { kind: 'READY', view: { petName: 'Luna', criticalAllergies: ['Penicilina'], contactPhones: [{ phone: '+573001234567' }] } as never } }));
    expect(html).toContain('bg-midnight');
    expect(html).toContain('rounded-[32px]');
    expect(html).toContain('Penicilina');
    expect(html).toContain('+573001234567');
    expect(html).not.toMatch(/href="tel:|<img/);
  });
  it('[REQ-PUB19-001] cuidador y ficha compartida usan bandas midnight y forest sin controles nuevos', () => {
    expect(src('src/presentation/web/components/CareLinkPublic.tsx')).toMatch(/rounded-\[32px\]/);
    const shared = src('src/presentation/web/components/SharedSummary.tsx');
    expect(shared).toContain('bg-forest');
    expect(shared).toContain('print:bg-white');
    expect((shared.match(/<button\b/g) ?? []).length).toBeLessThanOrEqual(2);
  });
});

describe('T2626 reapertura (Neo, Logos 164): logos como imagen, iconos locales y draft 2 completo', () => {
  it('[D-A] ningun encabezado escribe «tipi» como texto: AppShell, LegalLayout y AboutPage usan la imagen horizontal', () => {
    expect(src('src/presentation/web/pages/AppShell.tsx')).toMatch(/tipi-logo-horizontal-crema\.svg/);
    expect(src('src/presentation/web/pages/AppShell.tsx')).not.toMatch(/BRAND_NAME\.toLowerCase\(\)/);
    // 019 (feedback de Neo): AboutPage pública usa PublicHeader (logo horizontal como fondo local) y con sesión va dentro de AppShell.
    expect(src('src/presentation/web/pages/AboutPage.tsx')).toMatch(/PublicHeader/);
    for (const f of ['src/presentation/web/components/LegalLayout.tsx', 'src/presentation/web/components/PublicHeader.tsx']) {
      expect(src(f), f).toMatch(/tipi-logo-horizontal\.svg/);
      expect(src(f), f).not.toMatch(/BRAND_NAME\.toLowerCase\(\)/);
    }
    expect(src('src/presentation/admin/AdminPortal.tsx')).toMatch(/tipi-logo-horizontal-crema\.svg/);
  });
  it('[D-C] la barra superior usa iconos SVG locales (sin iconify ni CDN) para Mascotas, Solicitudes, Tipis y Respaldo', () => {
    const shell = src('src/presentation/web/pages/AppShell.tsx');
    for (const icon of ['heart-pulse', 'mailbox', 'home-smile', 'shield-check']) expect(shell).toContain(`name="${icon}"`);
    for (const f of ['src/presentation/web/components/icons.tsx', 'src/presentation/web/pages/AppShell.tsx', 'src/presentation/web/pages/AuthPages.tsx']) expect(src(f), f).not.toMatch(/iconify-icon|code\.iconify|cdn\.tailwindcss/);
  });
  it('[D-B] draft 2: foto local, titular, insignia y parrafo con la copia acordada; sin recursos externos', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(AuthLayout, { title: 'Entrar', tabs: 'login', children: h('p', null, 'x') })));
    expect(html).toContain('/brand/tipi-login.jpg');
    expect(html).toContain('Seguimiento y bienestar animal');
    expect(html).not.toContain('Liderazgo en Salud Animal');
    expect(html).toContain('Únete a la plataforma de seguimiento y bienestar de tus mascotas');
    expect(html.replace(/<[^>]+>/g, '')).toContain('Donde el cuidado se encuentra con la tecnología.');
    expect(html).toMatch(/hidden[^"]*lg:flex/); // la mitad oscura solo desde 1024 px, como el draft
    expect(html).not.toMatch(/(?:src|href)="https?:/);
  });
});
