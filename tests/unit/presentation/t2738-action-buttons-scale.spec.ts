/**
 * T2738 (020, Bloque E, AD-20-17): `Button` con `size: 'sm'` y escala compacta de Editar, Compartir, Transferir propiedad y Eliminar en la ficha, con alto tactil >= 44 px en movil.
 * Sin jsdom: renderToStaticMarkup.
 *
 * @implements REQ-RSP20-006
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BUTTON_SIZE, Button } from '../../../src/presentation/web/components/Field.tsx';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { dashboard } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const asyncNoop = async (): Promise<void> => undefined;
const hero = renderToStaticMarkup(h(PetDashboard, { dashboard: dashboard('OWNER'), activeTab: 'weights', onTabChange: noop, onAddRecord: asyncNoop, onEdit: noop, onDelete: noop, onTransfer: noop }));
const classOfButton = (label: RegExp): string => new RegExp(`<button[^>]*class="([^"]*)"[^>]*>(?:<svg[^>]*>.*?</svg>)?${label.source}`).exec(hero)?.[1] ?? '';

describe('T2738 escala compacta de acciones [REQ-RSP20-006]', () => {
  it('[REQ-RSP20-006] Button: md conserva 48 px y sm es compacto con min-h-11 en movil y min-h-9 desde md', () => {
    expect(renderToStaticMarkup(h(Button, { children: 'A' }))).toContain('min-h-12 px-5 text-sm');
    const sm = renderToStaticMarkup(h(Button, { size: 'sm', children: 'A' }));
    expect(sm).toContain('min-h-11 px-4 text-sm md:min-h-9');
    expect(sm).not.toContain('min-h-12');
    expect(BUTTON_SIZE.sm).toMatch(/\bmin-h-11\b/);
  });
  it('[REQ-RSP20-006] Editar, Transferir propiedad y Eliminar usan la escala sm (44 px en movil, 36 px desde md, text-sm)', () => {
    for (const label of [/Editar</, /Transferir propiedad</, /Eliminar</]) {
      const c = classOfButton(label);
      expect(c, String(label)).toContain(BUTTON_SIZE.sm);
      expect(c).not.toMatch(/min-h-12|py-3\.5|\bpx-6\b/);
    }
  });
  it('[REQ-RSP20-006] Compartir (icono) es compacto: 44 px en movil y 36 px desde md, con nombre accesible', () => {
    expect(hero).toMatch(/<button[^>]*aria-label="Compartir"[^>]*class="[^"]*\bh-11 w-11\b[^"]*\bmd:h-9 md:w-9\b/);
  });
  it('[REQ-RSP20-006] el foco visible y el contraste de los botones del hero no cambian', () => {
    expect(classOfButton(/Eliminar</)).toMatch(/bg-danger text-white/);
    expect(classOfButton(/Editar</)).toContain('focus-visible:ring-2');
  });
});
