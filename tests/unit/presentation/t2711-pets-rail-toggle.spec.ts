/**
 * T2711 (020, Bloque A): el «+» del riel alterna abrir/cerrar el alta, con `aria-expanded` y foco de vuelta al «+». Sin jsdom: renderToStaticMarkup e inspeccion de fuente.
 *
 * @implements REQ-UXM20-001
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetsRailAddButton, nextModeOnAddToggle } from '../../../src/presentation/web/components/PetsRailAddButton.tsx';

const noop = (): void => undefined;

describe('T2711 «+» del riel alterna el alta [REQ-UXM20-001]', () => {
  it('[REQ-UXM20-001] cerrado: aria-expanded="false" y nombre accesible «Nueva mascota»', () => {
    const html = renderToStaticMarkup(h(PetsRailAddButton, { open: false, onToggle: noop }));
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('>Nueva mascota</span>');
  });
  it('[REQ-UXM20-001] abierto: aria-expanded="true"', () => {
    expect(renderToStaticMarkup(h(PetsRailAddButton, { open: true, onToggle: noop }))).toContain('aria-expanded="true"');
  });
  it('[REQ-UXM20-001] el modo alterna: abre desde cualquier modo y el segundo pulso vuelve a la vista', () => {
    expect(nextModeOnAddToggle('VIEW', 'CREATE', 'VIEW')).toBe('CREATE');
    expect(nextModeOnAddToggle('EDIT', 'CREATE', 'VIEW')).toBe('CREATE');
    expect(nextModeOnAddToggle('CREATE', 'CREATE', 'VIEW')).toBe('VIEW');
  });
  it('[REQ-UXM20-001] PetsPage cablea el boton con mode===CREATE, devuelve el foco al «+» al cerrar (incluido Cancelar) y deja un solo «Nueva mascota»', () => {
    const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    expect(page).toContain("open={mode === 'CREATE'}");
    expect(page).toContain('addButtonRef.current?.focus()');
    expect(page).toContain('onCancel={closeCreate}');
    expect(page.match(/<PetsRailAddButton\b/g)).toHaveLength(1);
  });
});
