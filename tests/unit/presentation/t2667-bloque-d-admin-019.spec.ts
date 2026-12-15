/**
 * T2667 (019, Bloque D): portal /admin segun los drafts 11..14. Sin jsdom: renderToStaticMarkup e inspeccion de fuente. Cubre: acceso solo Google con logo SVG e icono local, siete secciones reales,
 * sin recursos externos ni mayusculas por codigo, tarjetas con icono (sin text-terracota), cupos con barra de uso real, Legal con metadatos reales y «Volver» en posicion unica.
 *
 * @implements REQ-ADM19-001, REQ-VER19-003, REQ-VIS19-004, REQ-VIS19-005
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LEGAL_DOCUMENTS } from '../../../src/domain/legal/legal-documents.ts';
import { AdminCard } from '../../../src/presentation/admin/AdminCard.tsx';
import { AdminIcon } from '../../../src/presentation/admin/admin-icons.tsx';
import { ADMIN_SECTIONS } from '../../../src/presentation/admin/admin-sections.ts';
import { AdministratorsView } from '../../../src/presentation/admin/AdministratorsPanel.tsx';
import { LegalReferencePanel } from '../../../src/presentation/admin/LegalReferencePanel.tsx';
import type { SelfView } from '../../../src/presentation/admin/administrators-view.ts';

const DIR = 'src/presentation/admin';
const files = (): string[] => readdirSync(DIR).filter((f) => /\.(tsx|ts)$/.test(f));
const read = (f: string): string => readFileSync(`${DIR}/${f}`, 'utf8');
const noop = (): void => undefined;
const ROOT: SelfView = { delegateId: '00000000-0000-4000-8000-000000000900', role: 'SUPER_ADMIN', isRoot: true };

describe('T2667 acceso Google admin [REQ-ADM19-001]', () => {
  const portal = read('AdminPortal.tsx');
  it('[REQ-ADM19-001] solo Google: enlace «Entrar con Google», logo SVG como imagen e icono local', () => {
    expect(portal).toContain('Entrar con Google');
    expect(portal).toContain('/brand/tipi-logo-horizontal.svg');
    expect(portal).toContain('/ui/google.svg');
    expect(existsSync('public/ui/google.svg')).toBe(true);
    expect(portal).not.toMatch(/type="password"|type="email"/);
  });
  it('la pantalla de acceso no copia el texto de muestra del draft 11 ni su version', () => {
    expect(portal).not.toContain('Panel de Control para el equipo interno');
    expect(portal).not.toContain('v2.4.12-PROD');
    expect(portal).toContain('v{__APP_VERSION__}');
  });
  it('el aviso de caducidad sigue montado en el shell (LCK-25)', () => {
    expect(portal).toContain('<SessionExpiryNotice');
  });
});

describe('T2667 secciones y barra [REQ-ADM19-001]', () => {
  it('[REQ-ADM19-001] nueve secciones reales (siete + «Mi perfil», 021 I-bis, + «Gestión de usuarios», 023 C); sin pestanas de muestra de los drafts', () => {
    expect(ADMIN_SECTIONS.map((s) => s.label)).toEqual(['Solicitudes', 'Gestión de usuarios', 'Parámetros', 'Visitas y QR', 'Estadísticas', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de', 'Mi perfil']);
    const nav = read('AdminNav.tsx') + read('admin-sections.ts');
    for (const sample of ['Disputas</', 'Escenas</', 'Cuentas</', 'Estadísticas</']) expect(nav).not.toContain(sample);
  });
  it('[REQ-ADM19-001] «Cerrar sesión» visible y avatar con iniciales por rol', () => {
    const portal = read('AdminPortal.tsx');
    expect(portal).toContain("'Cerrar sesión'");
    expect(portal).toContain('<AdminProfileBadge');
    expect(read('AdminProfileBadge.tsx')).toContain("SUPER_ADMIN: 'SA'"); // 021 (#139): iniciales del nombre; las del rol solo sin nombre
  });
});

describe('T2667 sin recursos externos ni mayusculas por codigo [REQ-VIS19-004]', () => {
  it('[EDGE-019-005] ningun archivo de /admin usa CDN, iconify ni http(s) en codigo', () => {
    for (const f of files()) {
      const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/https?:\/\/|iconify|cdn\./i);
    }
  });
  it('ningun archivo usa uppercase, capitalize ni toUpperCase', () => {
    for (const f of files()) expect(read(f), f).not.toMatch(/\buppercase\b|\bcapitalize\b|toUpperCase|text-transform/);
  });
});

describe('T2667 tarjetas y paneles [REQ-ADM19-001]', () => {
  it('AdminCard con icono: caja decorativa, trazo terracota por stroke (no text-terracota) y h3 propio', () => {
    const html = renderToStaticMarkup(h(AdminCard, { titleId: 'x', title: 'Titulo', icon: 'gauge' }, h('p', null, 'Hijo')));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('stroke-terracota');
    expect(html).not.toContain('text-terracota');
    expect(html).toMatch(/<h3 id="x"/);
  });
  it('AdminIcon es decorativo y local', () => {
    const html = renderToStaticMarkup(h(AdminIcon, { name: 'qr' }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('<path');
  });
  it('Perfiles: barra de cupos con los valores reales de la API', () => {
    const html = renderToStaticMarkup(
      h(AdministratorsView, {
        self: ROOT, items: [], activeCount: 5, activeLimit: 20, nowMs: 0, listState: 'ready', message: null, busy: false, confirming: null,
        form: { email: '', emailConfirmation: '', role: 'SUPPORT' }, roleDraft: {}, onForm: noop, onInvite: noop, onDraft: noop, onAction: noop, onConfirm: noop, onCancel: noop, onRetry: noop,
      }),
    );
    expect(html).toContain('Cupos en uso: 5 de 20');
    expect(html).toContain('width:25%');
    expect(html).toContain('rounded-3xl');
  });
  it('Legal: metadatos reales de LEGAL_DOCUMENTS y enlaces a /terminos y /privacidad con noopener', () => {
    const html = renderToStaticMarkup(h(LegalReferencePanel));
    expect(html).toContain(LEGAL_DOCUMENTS.terms.version);
    expect(html).toContain(LEGAL_DOCUMENTS.privacy.version);
    expect(html).toContain('href="/terminos"');
    expect(html).toContain('href="/privacidad"');
    expect(html).toContain('noopener');
    expect(html).not.toContain('v2.4.0');
  });
  it('Visitas QR: la vista previa del QR es local (data URI) y no usa servicio externo', () => {
    const promo = read('PromoPanel.tsx');
    expect(promo).toContain('result.dataUri');
    expect(promo).not.toMatch(/qrserver|api\.qr/);
  });
});

describe('T2667 «Volver» en posicion unica [REQ-VIS19-005]', () => {
  it('solo SoloArbitrationPanel usa BackButton; Legal y Acerca de no anaden otro', () => {
    const users = files().filter((f) => f !== 'BackButton.tsx' && read(f).includes('<BackButton'));
    expect(users).toEqual(['SoloArbitrationPanel.tsx']);
    expect(read('LegalReferencePanel.tsx') + read('AboutPanel.tsx')).not.toMatch(/>Volver<|Volver a la |Volver a Mascotas/);
  });
});
