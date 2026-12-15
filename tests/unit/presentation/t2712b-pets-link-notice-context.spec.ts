/**
 * T2712b (020): el aviso «Ficha de XXXX en Mis mascotas» tambien se limpia al cambiar de contexto (vista de un Tipi, NOMBRE-TIPI). Inspeccion de fuente (sin jsdom).
 *
 * @implements REQ-UXM20-002
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
const between = (from: string, to: string): string => page.slice(page.indexOf(from), page.indexOf(to, page.indexOf(from)));

describe('T2712b el aviso no sobrevive al cambio de contexto [REQ-UXM20-002]', () => {
  it('[REQ-UXM20-002] onSelectContext limpia el aviso solo si el contexto cambia', () => {
    const body = between('const onSelectContext', '// 012 (T1636)');
    // HUM 024 (orden de Neo «b»): el clic en el contexto activo recarga la página y sale antes; el aviso se limpia solo cuando el contexto cambia.
    expect(body).toContain('if (id === contextId) {');
    expect(body).toContain('window.location.assign(window.location.href);');
    expect(body.indexOf('if (id === contextId) {')).toBeLessThan(body.indexOf('setNotice(null)'));
  });
});
