/**
 * T2335 [LOCAL] (Feature 017, `/keymaker`): correcciones de presentacion halladas al medir quickstart §C a 320 px (acta sati T2330 §6.1-§6.2; BAJA-1 de oracle T2334).
 * (1) El select «Rol de …» mide 48 px (`min-h-12`), como el resto de controles. (2) Un nombre de 40 caracteres sin espacios no ensancha la pagina: los nombres de miembro y la etiqueta «Rol de …»
 * usan `overflow-wrap:anywhere` (afecta al min-content; `break-words` no) y el selector de mascotas fuerza una columna `minmax(0,1fr)` (`grid-cols-1`). La medida real va en e2e (T2336).
 * `REQ-MPT17-003`, `REQ-MPT17-005`, `NFR-017-004`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PAGE = readFileSync('src/presentation/web/pages/HouseholdsPage.tsx', 'utf8');
const SELECTOR = readFileSync('src/presentation/web/components/TipiPetsSelector.tsx', 'utf8');

describe('T2335 reflow a 320 px y objetivos de 48 px (REQ-MPT17-003, REQ-MPT17-005, NFR-017-004)', () => {
  it('el select «Rol de <miembro>» usa min-h-12 y ya no min-h-11', () => {
    const select = PAGE.match(/<select[\s\S]*?className="([^"]*)"/)?.[1] ?? '';
    expect(select).toMatch(/\bmin-h-12\b/);
    expect(select).not.toMatch(/\bmin-h-11\b/);
  });

  it('nombre de miembro (ambas variantes) y etiqueta «Rol de …» envuelven con overflow-wrap:anywhere', () => {
    expect(PAGE.match(/min-w-0 \[overflow-wrap:anywhere\]/g)?.length).toBeGreaterThanOrEqual(3);
    expect(PAGE).toMatch(/\[overflow-wrap:anywhere\]">Rol de \{member\.membership\.displayName\}/);
    expect(PAGE).not.toMatch(/min-w-0 break-words(?: rounded-full)?[^>]*>\s*\{member\.membership\.displayName\}/);
  });

  it('el selector de mascotas fuerza una sola columna acotada en fieldset y lista (nombre de 40 caracteres sin espacios)', () => {
    expect(SELECTOR).toMatch(/<fieldset[^>]*className="[^"]*\bgrid-cols-1\b/);
    expect(SELECTOR).toMatch(/<ul aria-label="Mis mascotas disponibles" className="[^"]*\bgrid-cols-1\b/);
  });
});
