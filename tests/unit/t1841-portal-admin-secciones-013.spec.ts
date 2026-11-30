import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_SECTIONS, resolveHash, visibleSections, type AdminSectionId } from '../../src/presentation/admin/admin-sections.ts';
import { AdminNav } from '../../src/presentation/admin/AdminNav.tsx';
import { ActiveSection } from '../../src/presentation/admin/AdminPortal.tsx';
import { LegalReferencePanel } from '../../src/presentation/admin/LegalReferencePanel.tsx';
import { SuggestionsPlaceholder } from '../../src/presentation/admin/SuggestionsPlaceholder.tsx';
import type { SelfView } from '../../src/presentation/admin/administrators-view.ts';

/**
 * T1841 (Feature 013, Bloque D, [GH:#84]): portal /admin por secciones. Diseño vinculante: `.specify/memory/audits/sati-013-bloqueD-2026-11-28.md` (§1 matriz, §2 nav/hash/foco, §3, §4, §6).
 * Sin jsdom: lógica pura (`visibleSections`, `resolveHash`), `renderToStaticMarkup` e inspección de fuentes.
 *
 * @implements REQ-ADM13-001, REQ-ADM13-002, REQ-ADM13-003, REQ-ADM13-004, INV-ADM13-001, EDGE-013-002, EDGE-013-003
 */
const self = (role: SelfView['role']): SelfView => ({ role, isRoot: false, delegateId: 'd1' }) as SelfView;
const ids = (s: readonly { id: AdminSectionId }[]): string[] => s.map((x) => x.id);
const src = (p: string): string => readFileSync(p, 'utf8');
const ALL = ['solicitudes', 'parametros', 'promocion', 'perfiles', 'sugerencias', 'legal', 'acerca-de'];

describe('T1841 matriz visibleSections (REQ-ADM13-002, H-D1)', () => {
  it('SUPER_ADMIN ve las 7 en orden estable (015 T2095: + promocion)', () => expect(ids(visibleSections(self('SUPER_ADMIN')))).toEqual(ALL));
  it('OPERATOR ve 6 (sin perfiles)', () => expect(ids(visibleSections(self('OPERATOR')))).toEqual(ALL.filter((x) => x !== 'perfiles')));
  it('SUPPORT ve 4: solicitudes, promocion, sugerencias, legal', () => expect(ids(visibleSections(self('SUPPORT')))).toEqual(['solicitudes', 'promocion', 'sugerencias', 'legal']));
  it('rol sin resolver (null) ve 6, sin perfiles', () => expect(ids(visibleSections(null))).toEqual(ALL.filter((x) => x !== 'perfiles')));
  it('etiquetas y orden de ADMIN_SECTIONS', () =>
    expect(ADMIN_SECTIONS.map((s) => s.label)).toEqual(['Solicitudes', 'Parámetros', 'Visitas y QR', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de']));
});

describe('T1841 resolveHash (REQ-ADM13-003, EDGE-013-002)', () => {
  const sup = visibleSections(self('SUPPORT'));
  const sa = visibleSections(self('SUPER_ADMIN'));
  it('hash válido -> esa sección, sin reescritura', () => expect(resolveHash('#legal', sa, true, null)).toEqual({ id: 'legal', rewrite: null, pending: false }));
  it('hash vacío -> primera sin escribir hash', () => expect(resolveHash('', sa, true, null)).toEqual({ id: 'solicitudes', rewrite: null, pending: false }));
  it('hash desconocido -> primera y replaceState', () => expect(resolveHash('#xyz', sa, true, null)).toEqual({ id: 'solicitudes', rewrite: '#solicitudes', pending: false }));
  it('hash no permitido (#perfiles con SUPPORT) -> primera, sin error', () => expect(resolveHash('#perfiles', sup, true, null)).toEqual({ id: 'solicitudes', rewrite: '#solicitudes', pending: false }));
  it('#parametros con SUPPORT -> primera', () => expect(resolveHash('#parametros', sup, true, null).id).toBe('solicitudes'));
  it('#main-content se ignora: conserva la activa y restaura su hash', () => {
    expect(resolveHash('#main-content', sa, true, 'legal')).toEqual({ id: 'legal', rewrite: '#legal', pending: false });
    expect(resolveHash('#main-content', sa, true, null)).toEqual({ id: 'solicitudes', rewrite: '', pending: false });
  });
  it('rol sin resolver: #perfiles no se reescribe y queda pendiente (Cargando…)', () => {
    const nul = visibleSections(null);
    expect(resolveHash('#perfiles', nul, false, null)).toEqual({ id: null, rewrite: null, pending: true });
  });
  it('rol sin resolver: hash válido para null se monta enseguida', () => expect(resolveHash('#legal', visibleSections(null), false, null).id).toBe('legal'));
  it('rol resuelto como null (fallo): #perfiles pasa a hash no permitido', () => expect(resolveHash('#perfiles', visibleSections(null), true, null)).toEqual({ id: 'solicitudes', rewrite: '#solicitudes', pending: false }));
});

describe('T1841 AdminNav (aria-current, REQ-ADM13-001)', () => {
  const html = renderToStaticMarkup(h(AdminNav, { sections: visibleSections(self('SUPPORT')), active: 'sugerencias', onNavigate: () => undefined }));
  it('[REQ-ADM13-001] nav con aria-label «Secciones de administración» y enlaces a hash', () => {
    expect(html).toContain('<nav aria-label="Secciones de administración"');
    expect([...html.matchAll(/href="(#[^"]+)"/g)].map((m) => m[1])).toEqual(['#solicitudes', '#promocion', '#sugerencias', '#legal']);
  });
  it('[REQ-ADM13-001][NFR-013-002] aria-current="page" solo en la activa; objetivo táctil min-h-12; sin secciones ausentes', () => {
    expect(html.match(/aria-current="page"/g)?.length).toBe(1);
    expect(/<a[^>]*aria-current="page"[^>]*>Sugerencias/.test(html)).toBe(true);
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
  it('sugerencias: solo el placeholder', () => {
    const html = render('sugerencias');
    expect(html).toContain('Aún no hay bandeja de sugerencias.');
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
  it('[REQ-ADM13-004][EDGE-013-003] el foco al h2 solo tras acción del usuario (bandera), no en la carga inicial', () => {
    expect(sections).toMatch(/hashchange/);
    expect(portal + sections).toMatch(/userNavRef|userInitiated/);
    expect(portal).toMatch(/tabIndex = -1|setAttribute\('tabindex', '-1'\)/);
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
    expect(html).toContain('0.1.0');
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

describe('T1841 SuggestionsPlaceholder (Q13-07)', () => {
  it('textos exactos y cero fetch', () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const html = renderToStaticMarkup(h(SuggestionsPlaceholder));
    expect(html).toContain('Sugerencias');
    expect(html).toContain('Aún no hay bandeja de sugerencias.');
    expect(html).toContain('Cuando esté disponible, aquí podrás revisar lo que envíen las personas usuarias.');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(src('src/presentation/admin/SuggestionsPlaceholder.tsx')).not.toMatch(/-api|fetch\(/);
  });
});
