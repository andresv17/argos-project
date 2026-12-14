import { existsSync, readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_SECTIONS, visibleSections, type AdminSectionId } from '../../src/presentation/admin/admin-sections.ts';
import { createUrlTabController, parseTabState, type TabAllowance } from '../../src/presentation/web/use-url-tab-state.ts';
import { AdminNav } from '../../src/presentation/admin/AdminNav.tsx';
import { ActiveSection } from '../../src/presentation/admin/AdminPortal.tsx';
import { LegalReferencePanel } from '../../src/presentation/admin/LegalReferencePanel.tsx';
import type { SelfView } from '../../src/presentation/admin/administrators-view.ts';

/**
 * T1841 (Feature 013, Bloque D, [GH:#84]): portal /admin por secciones. Diseño vinculante: `.specify/memory/audits/sati-013-bloqueD-2026-11-28.md` (§1 matriz, §2 nav/hash/foco, §3, §4, §6).
 * Sin jsdom: lógica pura (`visibleSections`, `parseTabState`), `renderToStaticMarkup` e inspección de fuentes.
 *
 * @implements REQ-ADM13-001, REQ-ADM13-002, REQ-ADM13-003, REQ-ADM13-004, INV-ADM13-001, EDGE-013-002, EDGE-013-003
 */
const self = (role: SelfView['role']): SelfView => ({ role, isRoot: false, delegateId: 'd1' }) as SelfView;
const ids = (s: readonly { id: AdminSectionId }[]): string[] => s.map((x) => x.id);
const src = (p: string): string => readFileSync(p, 'utf8');
const ALL = ['solicitudes', 'usuarios', 'parametros', 'promocion', 'estadisticas', 'perfiles', 'sugerencias', 'legal', 'acerca-de', 'mi-perfil'];

describe('T1841 matriz visibleSections (REQ-ADM13-002, H-D1)', () => {
  it('SUPER_ADMIN ve las 10 en orden estable (024 M: + estadisticas; 015 T2095: + promocion; 021 I-bis: + mi-perfil; 023 C: + usuarios)', () => expect(ids(visibleSections(self('SUPER_ADMIN')))).toEqual(ALL));
  it('OPERATOR ve 8 (sin perfiles ni sugerencias: suggestions 0.2.0, solo PLATFORM_ADMIN; con Gestion de usuarios de lectura, 023 C)', () => expect(ids(visibleSections(self('OPERATOR')))).toEqual(ALL.filter((x) => x !== 'perfiles' && x !== 'sugerencias')));
  it('SUPPORT ve 4: solicitudes, promocion, legal, mi-perfil', () => expect(ids(visibleSections(self('SUPPORT')))).toEqual(['solicitudes', 'promocion', 'legal', 'mi-perfil']));
  it('rol sin resolver (null) ve 8, sin perfiles ni sugerencias (falla cerrada)', () => expect(ids(visibleSections(null))).toEqual(ALL.filter((x) => x !== 'perfiles' && x !== 'sugerencias')));
  it('etiquetas y orden de ADMIN_SECTIONS', () =>
    expect(ADMIN_SECTIONS.map((s) => s.label)).toEqual(['Solicitudes', 'Gestión de usuarios', 'Parámetros', 'Visitas y QR', 'Estadísticas', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de', 'Mi perfil']));
});

/* T2322 (017, D-2): `resolveHash` desaparece; la misma matriz se verifica con `parseTabState` (?tab=) y con el controlador (hash legado leído una vez). */
describe('T1841 estado de sección en la URL (REQ-ADM13-003, EDGE-013-002; migrado a ?tab= en 017 T2322)', () => {
  const allow = (role: SelfView['role'] | null): TabAllowance => ({ tabs: ids(visibleSections(role === null ? null : self(role))), subs: [] });
  const parse = (search: string, role: SelfView['role'] | null = 'SUPER_ADMIN') => parseTabState(search, 'admin', allow(role));
  it('?tab válido -> esa sección, sin reescritura', () => expect(parse('?tab=legal')).toMatchObject({ tab: 'legal', pending: false, canonical: null }));
  it('sin ?tab -> primera sin reescribir', () => expect(parse('')).toMatchObject({ tab: 'solicitudes', pending: false, canonical: null }));
  it('?tab desconocido -> primera y replace sin el parámetro', () => expect(parse('?tab=xyz')).toMatchObject({ tab: 'solicitudes', canonical: '' }));
  it('?tab no permitido (perfiles con SUPPORT) -> primera, sin error', () => expect(parse('?tab=perfiles', 'SUPPORT')).toMatchObject({ tab: 'solicitudes', canonical: '' }));
  it('?tab=parametros con SUPPORT -> primera', () => expect(parse('?tab=parametros', 'SUPPORT').tab).toBe('solicitudes'));
  it('hash legado: se lee una vez, pasa a ?tab con replace y se quita el hash; #main-content se ignora', () => {
    const calls: string[] = [];
    let loc = { pathname: '/admin', search: '', hash: '#legal' };
    const env = { location: { get pathname() { return loc.pathname; }, get search() { return loc.search; }, get hash() { return loc.hash; } }, history: { pushState: () => undefined, replaceState: (_d: unknown, _u: string, url: string) => { calls.push(url); loc = { pathname: '/admin', search: url.includes('?') ? url.slice(url.indexOf('?')) : '', hash: '' }; } } };
    expect(createUrlTabController({ screen: 'admin', env, allowance: allow('SUPER_ADMIN') }).restore().tab).toBe('legal');
    expect(calls).toEqual(['/admin?tab=legal']);
    const skip = { pathname: '/admin', search: '', hash: '#main-content' };
    expect(createUrlTabController({ screen: 'admin', env: { location: skip, history: env.history }, allowance: allow('SUPER_ADMIN') }).restore().tab).toBe('solicitudes');
    expect(calls).toHaveLength(1);
  });
  it('rol sin resolver: ?tab=perfiles no se reescribe y queda pendiente (Cargando…)', () => expect(parseTabState('?tab=perfiles', 'admin', null)).toMatchObject({ pending: true, canonical: null }));
  it('rol sin resolver: ?tab válido para todos se monta enseguida (permiso sin rol)', () => expect(parseTabState('?tab=legal', 'admin', { tabs: ['solicitudes', 'promocion', 'legal'], subs: [] }).tab).toBe('legal'));
  it('rol resuelto como null (fallo /me): ?tab=perfiles pasa a valor no permitido', () => expect(parse('?tab=perfiles', null)).toMatchObject({ tab: 'solicitudes', canonical: '' }));
});

describe('T1841 AdminNav (aria-current, REQ-ADM13-001)', () => {
  const html = renderToStaticMarkup(h(AdminNav, { sections: visibleSections(self('SUPPORT')), active: 'legal', onNavigate: () => undefined }));
  it('[REQ-ADM13-001] nav con aria-label «Secciones de administración» y enlaces ?tab=', () => {
    expect(html).toContain('<nav aria-label="Secciones de administración"');
    expect([...html.matchAll(/href="(\?tab=[^"]+)"/g)].map((m) => m[1])).toEqual(['?tab=solicitudes', '?tab=promocion', '?tab=legal', '?tab=mi-perfil']);
  });
  it('[REQ-ADM13-001][NFR-013-002] aria-current="page" solo en la activa; objetivo táctil min-h-12; sin secciones ausentes', () => {
    expect(html.match(/aria-current="page"/g)?.length).toBe(1);
    expect(/<a[^>]*aria-current="page"[^>]*>Términos y privacidad/.test(html)).toBe(true);
    expect(html).not.toContain('Sugerencias');
    expect(html).toContain('min-h-12');
    expect(html).not.toContain('Perfiles y roles');
  });
});

describe('T1841 solo el panel activo montado (REQ-ADM13-001)', () => {
  const render = (active: AdminSectionId, s: SelfView | null = self('SUPER_ADMIN')): string =>
    renderToStaticMarkup(h(ActiveSection, { active, self: s, viewerId: null, onSessionLost: () => undefined }));
  it('legal: solo el panel legal', () => {
    const html = render('legal');
    expect(html).toContain('Términos y privacidad');
    for (const other of ['Solicitudes de registro', 'Administradores', 'Sugerencias']) expect(html).not.toContain(other);
  });
  it('sugerencias (022, T3313): solo el panel de gestion (cargando); sustituye al placeholder', () => {
    const html = render('sugerencias');
    expect(html).toContain('data-testid="suggestions-panel"');
    expect(html).toContain('Cargando sugerencias…');
    expect(html).not.toContain('Aún no hay bandeja de sugerencias.');
    expect(html).not.toContain('Solicitudes de registro');
  });
  it('[REQ-ADM13-001][SC-013-005] solicitudes con SUPPORT no monta DisputesPanel; con OPERATOR sí', () => {
    expect(render('solicitudes', self('SUPPORT'))).not.toContain('Disputas');
    expect(render('solicitudes', self('OPERATOR'))).toContain('Solicitudes de registro');
  });
});

describe('T1841 foco y fuentes del portal (REQ-ADM13-004, EDGE-013-003)', () => {
  const portal = src('src/presentation/admin/AdminPortal.tsx');
  const sections = src('src/presentation/admin/admin-sections.ts');
  it('[REQ-ADM13-004][EDGE-013-003][REQ-PUL22-002] la sección se anuncia en una región live sr-only sin mover el foco (WCAG 4.1.3)', () => {
    expect(sections).toMatch(/useUrlTabState/);
    expect(sections).toMatch(/export function sectionLabel/);
    // Región siempre montada, cortés y atómica; sin role alert/status (duplicaría «Cargando…»).
    expect(portal).toMatch(/<div aria-live="polite" aria-atomic="true" className="sr-only" data-testid="admin-section-announcer">\{announce\}<\/div>/);
    // Solo anuncia cuando cambia la sección ya vista (no carga inicial ni corrección de URL).
    expect(portal).toMatch(/seenActive\.current !== null && seenActive\.current !== active/);
    expect(portal).toMatch(/`Sección \$\{sectionLabel\(active\)\}`/);
    // Sin foco programático (REQ-PUL22-002).
    expect(portal).not.toMatch(/tabIndex = -1|setAttribute\('tabindex', '-1'\)|querySelector\('h2'\)|sectionRef\.current\??\.[^;]*focus/);
  });
  it('[REQ-ADM13-004] Shell conserva SessionExpiryNotice, fetchSelf, onSessionLost y aviso de duración', () => {
    for (const k of ['<SessionExpiryNotice', 'fetchSelf()', 'onSessionLost', 'Tu sesión dura 30 minutos', 'Cerrar sesión']) expect(portal).toContain(k);
  });
  it('comentario de cabecera menciona las páginas legales públicas', () => expect(portal.slice(0, 900)).toMatch(/páginas legales públicas/));
});

describe('T1841 LegalReferencePanel (INV-ADM13-001)', () => {
  afterEach(() => vi.restoreAllMocks());
  const html = renderToStaticMarkup(h(LegalReferencePanel));
  it('muestra versión, última actualización y estado traducido, leyendo LEGAL_DOCUMENTS', () => {
    expect(html).toContain('Términos de uso');
    expect(html).toContain('Política de privacidad');
    expect(html).toContain('0.2.0'); // 023 A (T3519): version vigente del paquete legal (antes 0.1.0)
    expect(html).toContain('[FECHA DE ÚLTIMA ACTUALIZACIÓN]');
    expect(html).toContain('Pendiente de validación legal');
  });
  it('enlaces /terminos y /privacidad con target _blank y rel noopener noreferrer', () => {
    for (const [href, text] of [['/terminos', 'Abrir Términos de uso'], ['/privacidad', 'Abrir Política de privacidad']]) {
      const m = new RegExp(`<a [^>]*href="${href}"[^>]*>[^<]*${text}`).exec(html)?.[0] ?? '';
      expect(m).toContain('target="_blank"');
      expect(m).toContain('rel="noopener noreferrer"');
    }
  });
  it('solo lectura: sin botones, campos ni red; importa solo LEGAL_DOCUMENTS', () => {
    expect(html).not.toMatch(/<(button|input|textarea|select|form)\b/);
    const s = src('src/presentation/admin/LegalReferencePanel.tsx');
    expect(s).toMatch(/legal-documents\.ts/);
    expect(s).not.toMatch(/fetch\(|-api|presentation\/web\/content/);
  });
});

describe('T1841 SuggestionsPlaceholder (Q13-07) retirado en 022 (T3313)', () => {
  it('el archivo del placeholder ya no existe y AdminPortal monta SuggestionsPanel', () => {
    expect(existsSync('src/presentation/admin/SuggestionsPlaceholder.tsx')).toBe(false);
    expect(src('src/presentation/admin/AdminPortal.tsx')).toMatch(/SuggestionsPanel/);
  });
});
