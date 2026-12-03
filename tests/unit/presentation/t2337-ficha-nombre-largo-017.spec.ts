/**
 * M-T2336-1 (Feature 017, `/keymaker`): la ficha de una mascota con nombre de 40 caracteres sin espacios no desborda a 1024/1280 px.
 * `break-words` no acota el min-content dentro de un grid: la seccion de cabecera lleva `min-w-0` (item de grid) y el h2 `overflow-wrap:anywhere`.
 * La medida real (scrollWidth/clientWidth) va en e2e `tests/e2e/pulido-017/t2337-ficha-nombre-largo.spec.ts`. `NFR-017-004`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SRC = readFileSync('src/presentation/web/components/PetDashboard.tsx', 'utf8');

describe('M-T2336-1 ficha con nombre largo sin espacios (NFR-017-004)', () => {
  it('el h2 #pet-title envuelve con overflow-wrap:anywhere', () => {
    const cls = SRC.match(/<h2 id="pet-title"[^>]*className="([^"]*)"/)?.[1] ?? '';
    expect(cls).toMatch(/\[overflow-wrap:anywhere\]/);
  });

  it('la seccion de cabecera (item de grid) tiene min-w-0 para poder encoger', () => {
    const cls = SRC.match(/<section aria-label="Perfil de la mascota" data-testid="pet-hero" className="([^"]*)"/)?.[1] ?? ''; // 019: la cabecera es el hero (REQ-MAS19-002)
    expect(cls).toMatch(/\bmin-w-0\b/);
  });
});
