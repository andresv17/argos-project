/**
 * T3055 [TEST] (GH:#148; REQ-PRF21-001, REQ-PRF21-002): estado vacío destacado con el texto del Issue, botón «+» en el verde acento de la plataforma (lime con borde forest de 2 px,
 * hallazgo de /sati: el lime solo contra la crema da 1,05:1) siempre resaltado, y «Selecciona una mascota para ver su ficha.» ausente sin mascotas.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetCardList, shouldShowSelectPrompt } from '../../../src/presentation/web/components/PetCards.tsx';
import { PetsRailAddButton } from '../../../src/presentation/web/components/PetsRailAddButton.tsx';

const read = (p: string): string => readFileSync(p, 'utf8');
const noop = (): void => undefined;
const HINT = 'Usa «Nueva mascota» para añadir la primera.';

describe('t3055 estado vacío destacado [REQ-PRF21-001]', () => {
  it('primer ingreso (destacado): rótulo, texto literal del Issue, borde forest de 2 px, fondo accent-soft y anuncio role="status"', () => {
    const html = renderToStaticMarkup(h(PetCardList, { cards: [], activePetId: null, onSelect: noop, emptyHint: HINT, emptyHighlight: true }));
    expect(html).toContain('role="status"');
    expect(html).toContain('Aún no tienes mascotas');
    expect(html).toContain('No hay mascotas en este contexto.');
    expect(html).toContain(HINT);
    expect(html).toMatch(/border-2[^"]*border-forest|border-forest[^"]*border-2/);
    expect(html).toContain('bg-accent-soft');
    // El «+» decorativo (sin acción) se retiró: parecía un segundo botón de alta y no respondía al clic; el único «+» es PetsRailAddButton.
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('bg-lime');
  });
  it('sin destacar (filtro sin resultados o contexto Tipi) conserva el texto plano de siempre', () => {
    const html = renderToStaticMarkup(h(PetCardList, { cards: [], activePetId: null, onSelect: noop }));
    expect(html).toContain('No hay mascotas en este contexto.');
    expect(html).not.toContain('Aún no tienes mascotas');
    expect(html).not.toContain('border-forest');
  });
  it('PetsPage destaca solo en «Mis mascotas» sin filtros', () => {
    expect(read('src/presentation/web/pages/PetsPage.tsx')).toMatch(/emptyHighlight[^\n]*isMine[^\n]*!filtered|emptyHighlight[^\n]*!filtered[^\n]*isMine/);
  });
});

describe('t3055 botón «+» en verde acento [REQ-PRF21-001]', () => {
  const html = renderToStaticMarkup(h(PetsRailAddButton, { open: false, onToggle: noop }));
  it('lime con borde forest de 2 px y texto/ícono forest (tokens, sin hex); ya no es punteado', () => {
    expect(html).toContain('bg-lime');
    expect(html).toMatch(/border-2/);
    expect(html).toContain('border-forest');
    expect(html).toContain('text-forest');
    expect(html).not.toContain('border-dashed');
    expect(read('src/presentation/web/components/PetsRailAddButton.tsx')).not.toMatch(/#[0-9a-fA-F]{6}/);
  });
  it('conserva el nombre accesible, aria-expanded y el área táctil de 48 px; con alta abierta sigue resaltado', () => {
    expect(html).toContain('>Nueva mascota</span>');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('h-12 w-12');
    const open = renderToStaticMarkup(h(PetsRailAddButton, { open: true, onToggle: noop }));
    expect(open).toContain('aria-expanded="true"');
    expect(open).toContain('bg-lime');
  });
});

describe('t3055 «Selecciona una mascota…» [REQ-PRF21-002]', () => {
  it('shouldShowSelectPrompt: ausente con 0 mascotas, presente con alguna', () => {
    expect([shouldShowSelectPrompt(0), shouldShowSelectPrompt(1), shouldShowSelectPrompt(5)]).toEqual([false, true, true]);
  });
  it('PetsPage solo pinta el mensaje cuando shouldShowSelectPrompt(cards.length)', () => {
    const src = read('src/presentation/web/pages/PetsPage.tsx');
    expect(src).toMatch(/shouldShowSelectPrompt\(cards\.length\)/);
    expect(src.match(/Selecciona una mascota para ver su ficha\./g)).toHaveLength(1);
  });
});
