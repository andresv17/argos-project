/**
 * T3153 [TEST] (021, hallazgos H1 y H1b de /sati): a 320 px la cabecera de /admin no desborda y el panel del tooltip de identificador queda dentro del viewport.
 * Medido en Chromium real antes/después (scrollWidth 367 -> 320; panel x=236..508 -> 16..304). Aquí se fija lo que lo sostiene: las clases responsivas de la cabecera y la función pura de anclaje.
 *
 * @implements REQ-ADM21-003, REQ-ADM21-001
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TIP_EDGE_PX, tipShiftX } from '../../../src/presentation/admin/AdminInfoTip.tsx';

const portal = readFileSync('src/presentation/admin/AdminPortal.tsx', 'utf8');
const badge = readFileSync('src/presentation/admin/AdminProfileBadge.tsx', 'utf8');
const tip = readFileSync('src/presentation/admin/AdminInfoTip.tsx', 'utf8');

describe('T3153 cabecera de /admin a 320 px [REQ-ADM21-003]', () => {
  it('la fila de la cabecera envuelve en móvil y no en sm, con márgenes y separaciones compactos', () => {
    expect(portal).toContain('flex flex-wrap items-center gap-x-2 gap-y-2 px-2.5 py-3 sm:flex-nowrap sm:gap-x-4 sm:px-6');
  });
  it('«Cerrar sesión» no se encoge y se alinea a la derecha cuando envuelve', () => {
    expect(portal).toMatch(/ml-auto inline-flex min-h-12 shrink-0 [^`]*px-2\.5[^`]*sm:ml-0|ml-auto inline-flex min-h-12 shrink-0 items-center sm:ml-0/);
  });
  it('el avatar es de 36 px en móvil y 40 px desde sm, y la foto llena el círculo', () => {
    expect(badge).toContain('h-9 w-9 shrink-0 sm:h-10 sm:w-10');
    expect(badge).toContain('className="h-full w-full object-cover"');
  });
});

describe('T3153 panel del tooltip dentro del viewport [REQ-ADM21-001]', () => {
  it('el ancho máximo del panel es el del viewport menos 2 rem', () => {
    expect(tip).toContain('max-w-[calc(100vw-2rem)]');
  });
  it('si ya cabe no se desplaza', () => {
    expect(tipShiftX(260, 548, 1280)).toBe(0);
  });
  it('a 320 px el panel de 272 px que empezaba en x=236 se desplaza para terminar a 16 px del borde derecho', () => {
    expect(tipShiftX(236, 508, 320)).toBe(-204);
    expect(508 - 204).toBe(320 - TIP_EDGE_PX);
  });
  it('si no cabe de ninguna manera prevalece el borde izquierdo', () => {
    expect(tipShiftX(236, 600, 320)).toBe(-220);
    expect(tipShiftX(-10, 200, 320)).toBe(26);
  });
});

describe('T3153 ayuda de «URL del avatar» bajo su campo [#148]', () => {
  it('el campo, su ayuda y el enlace externo comparten una sola celda de la rejilla (medido: ayuda x=646 -> x=57 a 1280 px)', () => {
    const form = readFileSync('src/presentation/web/components/PetForm.tsx', 'utf8');
    const cell = /<div className="grid min-w-0 content-start gap-2">\s*<TextField id=\{`\$\{prefix\}-avatarUrl`\}[\s\S]*?avatarUrl-help[\s\S]*?<AvatarExternalLink[^>]*\/>\s*<\/div>/;
    expect(cell.test(form)).toBe(true);
  });
});
