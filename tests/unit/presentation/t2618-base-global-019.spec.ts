import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import config from '../../../tailwind.config.ts';
import { BackButton, BackLink } from '../../../src/presentation/web/components/BackNav.tsx';
import { BRAND_NAME as ADMIN_BRAND } from '../../../src/presentation/admin/brand.ts';
import { BRAND_NAME as WEB_BRAND } from '../../../src/presentation/web/brand.ts';

/**
 * T2618 (Feature 019, Bloque A): base global del rediseño 2.0: tipografía (REQ-VIS19-001), tokens (REQ-VIS19-002), componentes base (REQ-VIS19-003), capitalización (REQ-VIS19-004),
 * «Volver» único (REQ-VIS19-005), marca Tipi (REQ-BRA19-001), EDGE-019-004 (movimiento reducido y foco visible) y EDGE-019-003 (nombres propios y acrónimos).
 *
 * @implements REQ-VIS19-001, REQ-VIS19-002, REQ-VIS19-003, REQ-VIS19-004, REQ-VIS19-005, REQ-BRA19-001, REQ-VER19-003, EDGE-019-003, EDGE-019-004
 */
const ROOT = join(import.meta.dirname, '..', '..', '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.(ts|tsx|css)$/.test(name) ? [full] : [];
  });
const SOURCES = walk(join(ROOT, 'src', 'presentation'));
const CSS = ['src/presentation/web/styles.css', 'src/presentation/admin/styles.css'];
const extend = (config.theme?.extend ?? {}) as Record<string, Record<string, unknown>>;

describe('T2618 (a) tipografía global (REQ-VIS19-001, SC-019-002)', () => {
  it('[SC-019-002][EDGE-019-005] [REQ-VIS19-001] solo Inter 400/600 y Tipi Display 800, locales, en web y admin', () => {
    for (const css of CSS) {
      const text = read(css);
      const families = [...text.matchAll(/font-family:\s*'([^']+)'\s*;/g)].map((m) => m[1]);
      expect(new Set(families), css).toEqual(new Set(['Tipi Display', 'Inter']));
      expect([...text.matchAll(/font-weight:\s*(\d+);/g)].map((m) => m[1]).sort(), css).toEqual(expect.arrayContaining(['400', '600', '800']));
      expect(text, css).not.toMatch(/@import|https?:\/\//);
      expect(text, css).toMatch(/h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6,\s*\.font-display\s*\{\s*font-family: theme\('fontFamily\.display'\);\s*font-weight: 800 !important;/);
      expect(text, css).toMatch(/body\s*\{\s*font-family: theme\('fontFamily\.sans'\);\s*font-weight: 400;/);
    }
  });

  it('[REQ-VIS19-001] los pesos de énfasis (medium, bold, extrabold, black) se mapean a 600; no hay familias ajenas en las clases', () => {
    expect(extend['fontWeight']).toEqual({ medium: '600', bold: '600', extrabold: '600', black: '600' });
    expect(extend['fontFamily']?.['sans']).toEqual(expect.arrayContaining(['Inter']));
    const offenders = SOURCES.filter((f) => /\.tsx$/.test(f) && /\bfont-(serif|mono)\b/.test(readFileSync(f, 'utf8')) && !/font-mono/.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f));
    expect(offenders).toEqual([]);
  });
});

describe('T2618 (b) tokens (REQ-VIS19-002)', () => {
  it('[REQ-VIS19-002] midnight #121623, forest #1F3D36, terracota #C4552D para texto y controles, y radios, sombras y degradados de los drafts', () => {
    const colors = extend['colors'] as Record<string, unknown>;
    expect([colors['midnight'], colors['forest'], colors['terracota'], colors['clay']]).toEqual(['#121623', '#1F3D36', '#C4552D', '#F4EFE8']);
    // 020 (T2737, R20-01): los radios salen de variables CSS; en escritorio conservan los valores de 019 (:root de styles.css).
    expect(extend['borderRadius']).toEqual({ hero: 'var(--radius-hero)', panel: 'var(--radius-panel)', block: 'var(--radius-block)' });
    const rootCss = /:root\s*\{([^}]*)\}/.exec(readFileSync('src/presentation/web/styles.css', 'utf8'))?.[1] ?? '';
    expect(rootCss).toContain('--radius-hero: 3rem');
    expect(rootCss).toContain('--radius-panel: 2.5rem');
    expect(rootCss).toContain('--radius-block: 2rem');
    expect(Object.keys(extend['boxShadow'] ?? {}).sort()).toEqual(['admin', 'glass', 'hero']);
    expect(Object.keys(extend['backgroundImage'] ?? {}).sort()).toEqual(['hero-gradient', 'hero-gradient-radial', 'page-gradient']);
  });

  it('[REQ-VIS19-002] sin hex sueltos en las pantallas: los hex de marca viven en tailwind.config.ts', () => {
    // 023 (#103, T3672): el PNG del carné se pinta en un canvas 2D, que solo entiende colores literales (no clases Tailwind); su paleta vive como constantes de módulo en un único archivo.
    const CANVAS_PALETTE = 'src/presentation/web/pet-card-render.ts';
    const offenders = SOURCES.filter((f) => /#(121623|1F3D36|F4EFE8|C5F35A|D97757)\b/i.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f)).filter((f) => f !== CANVAS_PALETTE);
    expect(offenders).toEqual([]);
  });
});

describe('T2618 (c) capitalización (REQ-VIS19-004, EDGE-019-003)', () => {
  it('[SC-019-002] [REQ-VIS19-004] ningún `uppercase`, `lowercase`, `capitalize` ni `text-transform` en la interfaz', () => {
    const offenders = SOURCES.filter((f) => /\b(uppercase|lowercase|capitalize|normal-case)\b|text-transform/.test(readFileSync(f, 'utf8').replace(/toLowerCase|toUpperCase|toLocaleUpperCase|toLocaleLowerCase/g, ''))).map((f) => relative(ROOT, f));
    expect(offenders).toEqual([]);
  });

  it('[REQ-VIS19-004] ningún texto se convierte a mayúsculas por código salvo las iniciales del avatar; la marca conserva «Tipi»', () => {
    const calls = SOURCES.flatMap((f) => readFileSync(f, 'utf8').split('\n').map((t, i) => ({ at: `${relative(ROOT, f)}:${i + 1}`, t }))).filter(({ t }) => /toUpperCase|toLocaleUpperCase/.test(t));
    // 021 (#139): las iniciales del avatar del perfil de /admin son la segunda (y última) excepción, en una sola línea.
    // 023 (#103, T3672): el PNG del carné pinta rótulos y la inicial en mayúsculas (diseño aprobado del prototipo; el texto de pantalla sigue en tipo frase); la conversión vive en una sola línea, `cardCaps` de pet-card-view.ts.
    const cardCapsAt = calls.filter((c) => c.t.includes('export const cardCaps')).map((c) => c.at);
    expect(cardCapsAt).toEqual([expect.stringMatching(/^src\/presentation\/web\/pet-card-view\.ts:\d+$/)]);
    expect(calls.map((c) => c.at).filter((at) => !cardCapsAt.includes(at))).toEqual(['src/presentation/admin/AdminProfileBadge.tsx:18', 'src/presentation/web/view-model.ts:190']);
    expect([WEB_BRAND, ADMIN_BRAND]).toEqual(['Tipi', 'Tipi']);
  });

  it('[EDGE-019-003] [REQ-VIS19-004] «Modo cuidador», «Mis Manadas» e «Historial / archivos» en tipo frase; «Tipi» y «QR» se respetan', () => {
    const text = SOURCES.map((f) => readFileSync(f, 'utf8')).join('\n');
    // 020 (F6): «Mis Manadas» es el rótulo pedido por Neo para el botón de Mascotas; solo se admite su constante única.
    expect(text.replace("TIPIS_TAB_LABEL = 'Mis Manadas'", '')).not.toMatch(/Modo Cuidador|Mis Manadas|Ir a Propietarios/);
    expect(read('src/presentation/web/pet-sections.ts')).toContain("HISTORY_LABEL = 'Historial / archivos'");
    expect(text).toMatch(/Escanéame para conocer Tipi/);
  });
});

describe('T2618 (d) marca Tipi (REQ-BRA19-001, SC-019-003)', () => {
  it('[SC-019-003] [REQ-BRA19-001] ninguna referencia visible o accesible a «Argos» (se excluyen claves técnicas ARGOS_*, X-Argos-*, argos_* y urn:argos)', () => {
    const lines = SOURCES.flatMap((f) => readFileSync(f, 'utf8').split('\n').map((t, i) => ({ at: `${relative(ROOT, f)}:${i + 1}`, t })));
    const bad = lines.filter(({ t }) => /argos/i.test(t.replace(/ARGOS_[A-Z0-9_]+|X-Argos-[A-Za-z-]+|argos_[a-z0-9_]+|urn:argos[:\w.-]*|argos-no-entropy-outside-adapters|sast-rules/gi, '')) && !/^\s*(\/\/|\*|\/\*)/.test(t));
    expect(bad.map((l) => l.at)).toEqual([]);
    for (const html of ['index.html', 'admin.html']) expect(read(html), html).not.toMatch(/argos/i);
  });
});

describe('T2618 (e) «Volver» en posición única (REQ-VIS19-005)', () => {
  const router = (el: JSX.Element): string => renderToStaticMarkup(h(MemoryRouter, null, el));
  it('[REQ-VIS19-005] BackLink y BackButton: flecha decorativa, texto real como nombre accesible y mismos destinos', () => {
    const link = router(h(BackLink, { to: '/login', children: 'Volver al acceso' }));
    expect(link).toMatch(/<a [^>]*href="\/login"[^>]*><svg aria-hidden="true"[^>]*>.*<\/svg>Volver al acceso<\/a>/);
    const btn = router(h(BackButton, { onClick: () => undefined, id: 'x', children: 'Volver' }));
    expect(btn).toMatch(/<button type="button" id="x" class="[^"]*min-h-11[^"]*"><svg aria-hidden="true"/);
  });

  it('[REQ-VIS19-005] las vistas con «Volver» usan el componente compartido y ninguna conserva el enlace subrayado suelto', () => {
    const web = ['components/LegalLayout.tsx', 'pages/AboutPage.tsx', 'pages/AuthPages.tsx', 'components/PhotoAlbum.tsx', 'components/ChipRegisteredDialog.tsx', 'components/CareLinksPanel.tsx', 'pages/SummaryPreviewPage.tsx'];
    for (const f of web) expect(read(`src/presentation/web/${f}`), f).toMatch(/Back(Link|Button)/);
    expect(read('src/presentation/admin/SoloArbitrationPanel.tsx')).toContain('BackButton');
    for (const f of ['pages/ChooseUsernamePage.tsx', 'pages/AccountStatusPage.tsx']) expect(read(`src/presentation/web/${f}`), f).toContain("back={{ to: '/login', label: 'Volver al acceso' }}");
    const loose = SOURCES.filter((f) => /\.tsx$/.test(f) && /Volver[^\n]*\n\s*<\/(Link|a)>/.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f));
    expect(loose).toEqual([]);
  });
});

describe('T2618 (f) EDGE-019-004: movimiento reducido y foco visible se conservan', () => {
  it('[EDGE-019-004] toda animación va tras `motion-safe:` y la base global no quita el contorno de foco', () => {
    const anim = SOURCES.filter((f) => /\.tsx$/.test(f)).flatMap((f) => readFileSync(f, 'utf8').split('\n').map((t, i) => ({ at: `${relative(ROOT, f)}:${i + 1}`, t }))).filter(({ t }) => /(^|[\s"'`])animate-[a-z]/.test(t));
    expect(anim.map((l) => l.at)).toEqual([]);
    for (const css of CSS) expect(read(css), css).not.toMatch(/outline:\s*(none|0)/);
  });

  it('[REQ-VIS19-003] [EDGE-019-004] Campo, botón y «Volver» muestran anillo de foco con `focus-visible:ring-2`', () => {
    for (const f of ['components/Field.tsx', 'components/BackNav.tsx']) expect(read(`src/presentation/web/${f}`), f).toContain('focus-visible:ring-2');
    expect(read('src/presentation/admin/BackButton.tsx')).toContain('focus-visible:ring-2');
  });
});
