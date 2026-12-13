/**
 * 023 (Bloque H, decisiones de Neo): el carne digital va en su pestana «Carne» (`?tab=carne`) tras «QR»; se retira el texto introductorio del carne;
 * al editar una mascota la foto de perfil va al INICIO del formulario (celda izquierda, junto a «URL del avatar»). Sin jsdom: `renderToStaticMarkup` e inspeccion de la fuente.
 *
 * @implements REQ-CAR23-001, REQ-UXP23-002
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { PetForm } from '../../../src/presentation/web/components/PetForm.tsx';
import { activeTabToUrl, resolveActive, tabButtonId, urlToActiveTab, visibleSections, type SectionFlags } from '../../../src/presentation/web/pet-sections.ts';
import { parseTabState, petAllowance, PET_TABS } from '../../../src/presentation/web/use-url-tab-state.ts';
import { dashboard } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const asyncNoop = async (): Promise<void> => undefined;
const read = (p: string): string => readFileSync(p, 'utf8');
const FLAGS: SectionFlags = { showShare: true, showOwners: true, showCare: true, showAlbum: true, showQr: true, showCard: true, showHistory: true, editing: false };
const render = (activeTab: Parameters<typeof resolveActive>[0], extra: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(h(PetDashboard, { dashboard: dashboard('OWNER'), activeTab, onTabChange: noop, onAddRecord: asyncNoop, onEdit: noop, onDelete: noop, mediaSlot: h('p', null, 'ARCHIVOS'), qrSlot: h('p', null, 'RANURA-QR'), cardSlot: h('p', null, 'RANURA-CARNE'), ...extra } as never));
const tabsOf = (markup: string): string[] => {
  const list = /<div[^>]*role="tablist"[^>]*aria-label="Secciones de la ficha"[^>]*>(.*?)<\/div>/s.exec(markup)?.[1] ?? '';
  return [...list.matchAll(/<button[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ''));
};

describe('pestana «Carne» tras «QR»', () => {
  it('orden: QR y luego Carne; sin ranura o sin flag no hay pestana', () => {
    expect(visibleSections(FLAGS).slice(-2)).toEqual(['qr', 'card']);
    expect(tabsOf(render('weights')).slice(-2)).toEqual(['QR', 'Carné']);
    expect(tabsOf(render('weights', { cardSlot: undefined }))).not.toContain('Carné');
    expect(visibleSections({ ...FLAGS, showCard: undefined })).not.toContain('card');
    expect(visibleSections({ ...FLAGS, editing: true })).not.toContain('card');
  });
  it('la seccion card muestra solo el carne (una sola instancia, ya no bajo el hero)', () => {
    const carne = render('card');
    expect(carne).toContain('RANURA-CARNE');
    expect(carne).not.toContain('RANURA-QR');
    expect(render('weights').split('RANURA-CARNE').length).toBe(1);
    expect(render('qr')).not.toContain('RANURA-CARNE');
  });
  it('deep-link ?tab=carne: URL <-> pestana, id del boton y lista cerrada', () => {
    expect(PET_TABS).toContain('carne');
    expect(urlToActiveTab('carne', null)).toBe('card');
    expect(activeTabToUrl('card')).toEqual({ tab: 'carne', sub: null });
    expect(tabButtonId('carne', null)).toBe('module-tab-card');
    expect(resolveActive('card', FLAGS).section).toBe('card');
    expect(resolveActive('card', { ...FLAGS, showCard: false }).section).toBe('registro');
    expect(parseTabState('?tab=carne', 'pet', petAllowance(FLAGS)).tab).toBe('carne');
    expect(parseTabState('?tab=carne', 'pet', petAllowance({ ...FLAGS, showCard: false })).canonical).toBe('');
  });
  it('PetsPage conserva la visibilidad (sin consulta, sin lector) y alimenta el flag de la pestana', () => {
    const page = read('src/presentation/web/pages/PetsPage.tsx');
    expect(page).toMatch(/const cardSlot =\s*dashboard !== null && consult === undefined && dashboard\.myRole !== 'READER'/);
    expect(page).toContain('showCard: cardSlot !== undefined');
  });
});

describe('texto introductorio del carne retirado', () => {
  it('PET_CARD_UI ya no define ni usa «intro»', () => {
    const src = read('src/presentation/web/components/PetCardDownload.tsx');
    expect(src).not.toContain('intro');
    expect(src).not.toContain('datos básicos de tu mascota');
  });
});

describe('edicion: foto de perfil al inicio, junto a «URL del avatar»', () => {
  const edit = renderToStaticMarkup(h(PetForm, { profile: { id: 'p1', name: 'Kiwi' } as never, photoSlot: h('p', null, 'EDITOR-FOTO'), onSubmit: asyncNoop, onCancel: noop }));
  it('el editor va dentro de la seccion «Foto de perfil», antes de la URL del avatar y de los datos basicos', () => {
    expect(edit).toContain('EDITOR-FOTO');
    expect(edit.indexOf('EDITOR-FOTO')).toBeLessThan(edit.indexOf('edit-pet-p1-avatarUrl'));
    expect(edit.indexOf('EDITOR-FOTO')).toBeLessThan(edit.indexOf('edit-pet-p1-name'));
  });
  it('sin photoSlot la edicion no pinta celda extra; PetsPage lo pasa y ya no monta AvatarEditor despues del formulario', () => {
    expect(renderToStaticMarkup(h(PetForm, { profile: { id: 'p1', name: 'Kiwi' } as never, onSubmit: asyncNoop, onCancel: noop }))).not.toContain('EDITOR-FOTO');
    const page = read('src/presentation/web/pages/PetsPage.tsx');
    expect(page).toMatch(/photoSlot=\{\s*<AvatarEditor/);
    expect(page).not.toMatch(/\/>\s*<AvatarEditor/);
  });
});
