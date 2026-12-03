/** 020 acta de /sati (D-1, C-1, C-2, D-2, D-3): regresiones dirigidas; el desborde real se mide con claude/evidencia-020-D/capturas.ts. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { searchTimeZones } from '../../../src/presentation/web/time-zone-search.ts';

const src = (p: string): string => readFileSync(`src/presentation/web/${p}`, 'utf8');

describe('acta sati 020', () => {
  it('D-1: la cabecera de grupo de Solicitudes no desborda a 320 px (h2 con min-w-0 y fila que envuelve)', () => {
    const s = src('pages/SolicitudesPage.tsx');
    expect(s).toMatch(/<div className="flex flex-wrap items-center gap-1">\s*<h2 [^>]*min-w-0/);
  });
  it('C-1: la imagen ampliada no tapa la barra de controles', () => {
    const s = src('components/ImageLightbox.tsx');
    expect(s).toMatch(/<figure className="[^"]*overflow-hidden/);
    expect(s).toMatch(/role="toolbar"[^>]*className="[^"]*relative z-10/);
  });
  it('C-2: la ayuda de la foto dice «Eliminar foto», igual que el control', () => {
    const s = src('pages/AccountPage.tsx');
    expect(s).not.toContain('«Quitar foto»');
    expect(s).toContain('«Eliminar foto»');
  });
  it('D-2: «Zona horaria» de Mi cuenta usa el selector IANA', () => {
    const s = src('pages/AccountPage.tsx');
    expect(s).toMatch(/<TimeZoneSelect[^>]*profile-timezone/);
    expect(s).not.toMatch(/<TextField id="profile-timezone"/);
  });
  it('D-3: «lon» devuelve primero Europe/London (coincidencia por ciudad)', () => {
    expect(searchTimeZones('lon', 'America/Bogota')[0]?.id).toBe('Europe/London');
  });
});
