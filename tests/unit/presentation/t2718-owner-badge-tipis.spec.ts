/**
 * T2718 (020, Bloque A): la burbuja «Dueño» es neutra (estilo de «Mis mascotas») tambien en la vista de mascotas del Tipi: sin fondo de color de dueño.
 *
 * @implements REQ-UXM20-007
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OwnerBadge } from '../../../src/presentation/web/components/OwnerBadge.tsx';
import { PetCardList } from '../../../src/presentation/web/components/PetCards.tsx';
import { OWNER_COLORS } from '../../../src/presentation/web/view-model.ts';
import { card } from './presentation-fixtures.ts';

const OTHER = 'c0000000-0000-4000-8000-0000000000aa';

describe('T2718 burbuja Dueño neutra en el Tipi [REQ-UXM20-007]', () => {
  it('[REQ-UXM20-007] con colorToken de hogar la burbuja sale neutra: texto «Dueño: …», data-owner-badge="none" y sin estilo de fondo', () => {
    const html = renderToStaticMarkup(h(OwnerBadge, { owner: { userId: OTHER, displayName: 'María', colorToken: 'OWNER_COLOR_1' }, readOnly: false }));
    expect(html).toContain('data-owner-badge="none"');
    expect(html).toContain('Dueño: María');
    expect(html).not.toContain('style=');
    expect(html).not.toContain('rounded-full px-2');
    expect(html).not.toContain(OWNER_COLORS.OWNER_COLOR_1);
  });
  it('[REQ-UXM20-007] el estilo es el mismo con y sin colorToken (hogar vs Mis mascotas)', () => {
    const withColor = renderToStaticMarkup(h(OwnerBadge, { owner: { userId: OTHER, displayName: 'María', colorToken: 'OWNER_COLOR_3' }, readOnly: false }));
    const without = renderToStaticMarkup(h(OwnerBadge, { owner: { userId: OTHER, displayName: 'María', colorToken: null }, readOnly: false }));
    expect(withColor).toBe(without);
  });
  it('[REQ-UXM20-007] las tarjetas del riel en hogar usan la burbuja neutra y conservan «Solo lectura»', () => {
    const html = renderToStaticMarkup(h(PetCardList, { cards: [card('p9', 'Luna', { owner: OTHER, ownerName: 'María', color: 'OWNER_COLOR_2', role: 'READER', species: 'FELINE' })], activePetId: null, onSelect: () => undefined }));
    expect(html).toContain('data-owner-badge="none"');
    expect(html).toContain('Solo lectura');
    expect(html).not.toContain('data-owner-badge="OWNER_COLOR_2"');
  });
});
