import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LegalFooter } from '../../src/presentation/web/components/LegalFooter.tsx';
import { AuthLayout } from '../../src/presentation/web/pages/AuthPages.tsx';

/**
 * T2091 (Feature 015, Bloque G, GH #111; PRUEBAS ROJAS hasta T2092; `/keymaker`): UNA sola fuente de verdad de la versión (REQ-PUB15-001, NFR-015-003, ADR-015-12). `package.json#version` = `0.18.0` (Q15-14 = A, retroceso
 * de SemVer firmado), inyectada en el build por `define` de Vite (`__APP_VERSION__`), visible de forma discreta en el pie de AuthLayout, de LegalFooter (`AppShell`) y de `/admin`, y nunca en las páginas públicas de capacidad
 * (`/e/`, `/c/`, `/shared/`). `GET /api/version` (igualdad con `package.json`) está en `public-metrics-015.api.spec.ts`.
 *
 * @implements REQ-PUB15-001, NFR-015-003, ADR-015-12
 * Cubre SC-015-046
 */
const root = (p: string): string => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const pkg = JSON.parse(readFileSync(root('package.json'), 'utf8')) as { version: string; dependencies: Record<string, string>; devDependencies: Record<string, string> };
const wrap = (el: JSX.Element): string => renderToStaticMarkup(h(MemoryRouter, null, el));

describe('T2091 versión única (REQ-PUB15-001)', () => {
  it('[REQ-PUB15-001] package.json#version es 1.5.0 (Q15-14 = A; 020: 1.1.0; 021: 1.2.0; 022 cierre: 1.3.0; 023 cierre: 1.4.0; 024 cierre: 1.5.0) y es SemVer MAYOR.MENOR.PARCHE', () => {
    expect(pkg.version).toBe('1.5.0');
    expect(pkg.version).toMatch(/^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/);
  });

  it('[SC-015-046] [REQ-PUB15-001] vite.config.ts inyecta __APP_VERSION__ por `define` leyendo package.json (sin segunda fuente)', () => {
    const config = readFileSync(root('vite.config.ts'), 'utf8');
    expect(config).toMatch(/define\s*:\s*\{[^}]*__APP_VERSION__/s);
    expect(config).toMatch(/package\.json/);
  });

  it('[REQ-PUB15-001] el pie de AuthLayout muestra la versión de forma discreta (v1.5.0), una sola vez', () => {
    const html = wrap(h(AuthLayout, { title: 'Iniciar sesión', children: [h('p', { key: 'a' }, 'x')] }));
    expect(html).toContain('v1.5.0');
    expect(html.match(/v1\.5\.0/g)).toHaveLength(1);
  });

  it('[REQ-PUB15-001] LegalFooter (pie de AppShell) muestra la versión y conserva los dos enlaces legales', () => {
    const html = wrap(h(LegalFooter));
    expect(html).toContain('v1.5.0');
    expect(html).toContain('/terminos');
    expect(html).toContain('/privacidad');
  });

  it('[REQ-PUB15-001] el pie de /admin (AdminPortal) incluye la versión', () => {
    const source = readFileSync(root('src/presentation/admin/AdminPortal.tsx'), 'utf8');
    expect(source).toMatch(/__APP_VERSION__|AppVersion|app-version/);
  });

  it('[REQ-PUB15-001] las páginas públicas de capacidad (/e/, /c/, /shared/) NO muestran la versión', () => {
    for (const page of ['EmergencyPublicPage', 'CareLinkPage', 'SharedPage']) {
      const source = readFileSync(root(`src/presentation/web/pages/${page}.tsx`), 'utf8');
      expect(source, page).not.toMatch(/__APP_VERSION__|AppVersion|app-version|LegalFooter|AuthLayout/);
    }
  });

  it('[NFR-015-003] 0 dependencias npm nuevas por el Bloque G (los QR reutilizan el codificador de 012)', () => {
    const names = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)];
    expect(names.filter((n) => /qrcode|qr-code|semver|analytics|plausible|matomo|posthog|gtag/i.test(n))).toEqual([]);
  });
});
