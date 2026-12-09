/**
 * T3270 (022, Bloque E, #27): la pestaña «Asistente» de la ficha, junto a «Historial / archivos» (D22-05, prototipo T3260 firmado). Aparece solo con `assistantSlot` y fuera de la edición; la ficha
 * sin ranura queda idéntica (7 pestañas); `?sub=asistente` es su valor de URL; el panel contiene solo la ranura. Sin jsdom: `renderToStaticMarkup` y funciones puras de `pet-sections.ts`.
 *
 * @implements REQ-IAD22-001, REQ-IAD22-013, REQ-REG14-001, REQ-PES7-002
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { activeTabToUrl, resolveActive, tabButtonId, urlToActiveTab, visibleSubTabs, type SectionFlags } from '../../../src/presentation/web/pet-sections.ts';
import { dashboard } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const flags = (over: Partial<SectionFlags> = {}): SectionFlags => ({ showShare: false, showOwners: false, showCare: false, showAlbum: false, showHistory: true, editing: false, ...over });
const render = (activeTab: string, extra: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(h(PetDashboard, { dashboard: dashboard('OWNER'), activeTab, onTabChange: noop, onAddRecord: async () => undefined, onEdit: noop, onDelete: noop, mediaSlot: h('p', null, 'RANURA-ARCHIVOS'), ...extra } as never));
const subTablist = (markup: string): string => /<div[^>]*aria-label="Tipo de registro"[^>]*>(.*?)<\/div>/s.exec(markup)?.[1] ?? '';
const tabs = (markup: string): string[] => [...subTablist(markup).matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]!);

describe('T3270 pestaña «Asistente» (pet-sections)', () => {
  it('va justo tras «Historial / archivos» solo con showAssistant y fuera de la edición', () => {
    expect(visibleSubTabs(flags({ showAssistant: true })).map((t) => t.label).slice(-2)).toEqual(['Historial / archivos', 'Asistente IA']);
    expect(visibleSubTabs(flags()).map((t) => t.label)).not.toContain('Asistente IA');
    expect(visibleSubTabs(flags({ showAssistant: true, editing: true })).map((t) => t.label)).not.toContain('Asistente IA');
  });
  it('valor de URL «asistente» y vuelta; lo no visible cae a Registro / Peso', () => {
    expect(urlToActiveTab('registro', 'asistente')).toBe('assistant');
    expect(activeTabToUrl('assistant')).toEqual({ tab: 'registro', sub: 'asistente' });
    expect(tabButtonId('registro', 'asistente')).toBe('module-tab-assistant');
    expect(resolveActive('assistant', flags({ showAssistant: true }))).toEqual({ section: 'registro', sub: 'assistant' });
    expect(resolveActive('assistant', flags())).toEqual({ section: 'registro', sub: 'weights' });
  });
});

describe('T3270 PetDashboard con assistantSlot', () => {
  const SLOT = h('p', null, 'RANURA-ASISTENTE');
  it('8 pestañas con «Asistente» al final; sin ranura, las 7 de siempre (sin cambio)', () => {
    expect(tabs(render('weights', { assistantSlot: SLOT })).slice(-2)).toEqual(['Historial / archivos', 'Asistente IA']);
    expect(tabs(render('weights', { assistantSlot: SLOT }))).toHaveLength(8);
    expect(tabs(render('weights'))).toHaveLength(7);
  });
  it('con «assistant» activo el panel enlaza con su pestaña y contiene solo la ranura (sin formularios ni «Registrar»)', () => {
    const markup = render('assistant', { assistantSlot: SLOT });
    const panel = markup.slice(markup.indexOf('<div id="module-panel-'));
    expect(panel).toContain('id="module-panel-assistant"');
    expect(panel).toContain('aria-labelledby="module-tab-assistant"');
    expect(panel).toContain('RANURA-ASISTENTE');
    expect(panel).not.toContain('<form');
    expect(panel).not.toContain('RANURA-ARCHIVOS');
  });
  it('en edición no hay pestaña «Asistente»', () => {
    expect(render('weights', { assistantSlot: SLOT, editSlot: h('p', null, 'FORM') })).not.toContain('>Asistente IA<');
  });
});

describe('T3270 cableado en PetsPage', () => {
  it('la ranura solo se entrega con lectura clínica (canSeeAlerts) y una mascota por componente (key por petId)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    const at = src.indexOf('assistantSlot: <AssistantChat');
    expect(at).toBeGreaterThan(0);
    expect(src.slice(Math.max(0, at - 400), at)).toContain('canSeeAlerts(dashboard.myRole)');
    expect(src.slice(at, at + 260)).toMatch(/key=\{`assistant-\$\{dashboard\.profile\.id\}`\}.*scope="PET"/s);
  });
});

describe('T3270 URL: `?sub=asistente` en la lista cerrada de la ficha', () => {
  it('la subsección «asistente» solo existe con showAssistant (y fuera de la edición); la lista de siempre no cambia', async () => {
    const { PET_SUBS, petAllowance } = await import('../../../src/presentation/web/use-url-tab-state.ts');
    const f = { showShare: false, showOwners: false, showCare: false, showAlbum: false, showHistory: true, editing: false };
    expect(PET_SUBS).toContain('asistente');
    expect(petAllowance({ ...f, showAssistant: true }).subs).toContain('asistente');
    expect(petAllowance(f).subs).not.toContain('asistente');
    expect(petAllowance({ ...f, showAssistant: true, editing: true }).subs).not.toContain('asistente');
    expect(petAllowance(f).subs).toEqual(['peso', 'medidas', 'vacunas', 'desparasitacion', 'consultas', 'parametros', 'historial']);
  });
});
