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

describe('t3231a REQ-PUL22-001 columna IZQUIERDA con el texto a la misma altura superior', () => {
  const auth = code('src/presentation/web/pages/AuthPages.tsx');
  const dark = auth.slice(auth.indexOf('relative z-10 flex w-full flex-col'));
  const darkRoot = dark.slice(0, dark.indexOf('\n'));
  const mid = dark.slice(dark.indexOf('<div className="mt-24 space-y-6'), dark.indexOf('\n', dark.indexOf('<div className="mt-24 space-y-6')));
  const asideRow = dark.slice(dark.indexOf('{aside}') - 80, dark.indexOf('{aside}') + 8);
  it('[REQ-PUL22-001] la mitad oscura arranca arriba (justify-start) y no reparte con justify-between segun el hijo opcional aside', () => {
    expect(darkRoot).toContain('justify-start');
    expect(darkRoot).not.toContain('justify-between');
  });
  it('el bloque del titular tiene margen superior fijo (mt-*) identico en Registro e Iniciar sesion', () => {
    expect(mid).toMatch(/\bmt-\d+/);
  });
  it('el aside (solo Login) se ancla abajo con mt-auto y no afecta la posicion del titular', () => {
    expect(asideRow).toContain('mt-auto');
  });
  it('el mismo AuthLayout sirve a ambas pantallas (una sola mitad oscura)', () => {
    expect(auth.match(/relative z-10 flex w-full flex-col/g)?.length).toBe(1);
  });
  it('la columna del formulario conserva su centrado original (Neo no pidio cambiarla)', () => {
    const col = auth.slice(auth.indexOf('relative flex w-full flex-col bg-white'));
    const inner = col.slice(0, col.indexOf('\n', col.indexOf('mx-auto flex w-full max-w-md')));
    expect(inner).toContain('justify-center');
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
  it('[REQ-PUL22-003] PetDashboard no dibuja Icon name="notes" junto a la sección registro', () => {
    const dash = code('src/presentation/web/components/PetDashboard.tsx');
    expect(dash).not.toMatch(/name="notes"/);
  });
});
