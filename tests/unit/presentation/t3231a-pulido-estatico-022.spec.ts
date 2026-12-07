/**
 * T3231 [TEST] (GH:#155; REQ-PUL22-001, REQ-PUL22-002, REQ-PUL22-003): pulido visual sin navegador.
 * 001: la columna del formulario de Registro e Iniciar sesión arranca arriba (misma altura) y no se centra en vertical.
 * 002: «Parámetros» de /admin no recibe foco programático tras un clic; el anillo queda solo con :focus-visible (teclado).
 * 003: sin icono decorativo junto a «Registro» en Mis Mascotas.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(p, 'utf8');
const code = (p: string): string => read(p).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');

describe('t3231a REQ-PUL22-001 columna del formulario arriba', () => {
  const auth = code('src/presentation/web/pages/AuthPages.tsx');
  const column = auth.slice(auth.indexOf('relative flex w-full flex-col bg-white'));
  const inner = column.slice(0, column.indexOf('\n', column.indexOf('mx-auto flex w-full max-w-md')));
  it('el contenedor interno del formulario arranca arriba (justify-start) con relleno superior fijo', () => {
    expect(inner).toContain('justify-start');
    expect(inner).toMatch(/\bpt-\d+/);
  });
  it('no se centra en vertical (justify-center) en ese contenedor', () => {
    expect(inner).not.toContain('justify-center');
  });
  it('el mismo AuthLayout sirve a Registro e Iniciar sesión (una sola columna de formulario)', () => {
    expect(auth.match(/relative flex w-full flex-col bg-white/g)?.length).toBe(1);
  });
});

describe('t3231a REQ-PUL22-002 sin foco programático en «Parámetros»', () => {
  const portal = code('src/presentation/admin/AdminPortal.tsx');
  it('AdminPortal no llama heading.focus() sobre el h2 de la sección', () => {
    expect(portal).not.toMatch(/heading\.focus\(\)/);
    expect(portal).not.toMatch(/heading\.tabIndex\s*=/);
  });
  it('el h2 de Parámetros no es enfocable por programa y conserva el anillo solo con :focus-visible', () => {
    const panel = code('src/presentation/admin/ParametersPanel.tsx');
    const h2 = panel.slice(panel.indexOf('<h2 id="parameters-heading"'), panel.indexOf('</h2>', panel.indexOf('<h2 id="parameters-heading"')));
    expect(h2).toContain('focus:outline-none');
    expect(h2).toContain('focus-visible:ring-2');
  });
});

describe('t3231a REQ-PUL22-003 sin icono junto a «Registro»', () => {
  it('PetDashboard no dibuja Icon name="notes" junto a la sección registro', () => {
    const dash = code('src/presentation/web/components/PetDashboard.tsx');
    expect(dash).not.toMatch(/name="notes"/);
  });
});
