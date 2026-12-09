import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Corrección del Bloque D (022, #151, orden de Neo 2026-12-07): la descripción de la página de Manadas es exactamente el texto nuevo y el texto viejo ya no aparece en el portal web.
 *
 * @implements REQ-MAN22-001
 */
const ROOT = join(import.meta.dirname, '..', '..', '..');
const WEB = join(ROOT, 'src', 'presentation', 'web');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
  });

const NUEVO = 'Las manadas son los espacios compartidos donde viven las mascotas. Invita a cuidadores, administra permisos y coordina su bienestar.';
const VIEJO = 'Gestiona los espacios compartidos donde viven tus mascotas.';

describe('Descripción de la página de Manadas (022, #151)', () => {
  it('[REQ-MAN22-001] el PortalHero de HouseholdsPage lleva exactamente el texto nuevo', () => {
    const src = readFileSync(join(WEB, 'pages', 'HouseholdsPage.tsx'), 'utf8');
    expect(src).toContain(`description="${NUEVO}"`);
  });

  it('[REQ-MAN22-001] el texto viejo ya no aparece en src/presentation/web', () => {
    const hits = walk(WEB).filter((f) => readFileSync(f, 'utf8').includes(VIEJO));
    expect(hits).toEqual([]);
  });
});
