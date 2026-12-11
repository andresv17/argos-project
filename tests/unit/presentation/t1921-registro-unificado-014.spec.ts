/**
 * T1921 (014, Bloque B, `[GH:#92]`): «Registro» unificado en la ficha. `pet-sections.ts` (puro), barra principal de 5 pestañas, subnavegación de 7 entradas, teclado en ambos `tablist`,
 * `activeTab` legado y `RecordForm`/validación sin cambio. Sin jsdom: `renderToStaticMarkup` e inspección de la fuente.
 * REQ-REG14-001..005, INV-REG14-001, EDGE-014-001, EDGE-014-002.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { RecordForm } from '../../../src/presentation/web/components/RecordForm.tsx';
import { resolveActive, toSection, visibleSections, visibleSubTabs, type ActiveTab, type SectionFlags } from '../../../src/presentation/web/pet-sections.ts';
import { RECORD_MODULES } from '../../../src/presentation/web/records.ts';
import { validateInput } from '../../../src/presentation/web/validation.ts';
import { nextFocusIndex } from '../../../src/presentation/web/view-model.ts';
import { dashboard } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const SLOT = (name: string) => h('p', null, `RANURA-${name}`);
const ALL: SectionFlags = { showShare: true, showOwners: true, showCare: true, showAlbum: true, showHistory: true, editing: false };
const MAIN = ['Registro', 'Compartir con veterinario', 'Propietarios', 'Modo cuidador', 'Álbum'];
const SUBS = ['Peso', 'Medidas', 'Vacunas', 'Desparasitación', 'Consultas', 'Salud', 'Historial / archivos'];
const SLOTS = { mediaSlot: SLOT('ARCHIVOS'), albumSlot: SLOT('ALBUM'), shareSlot: SLOT('SHARE'), ownersSlot: SLOT('OWNERS'), careSlot: SLOT('CARE') };
const render = (activeTab: ActiveTab, extra: Record<string, unknown> = {}, role: 'OWNER' | 'READER' = 'OWNER'): string =>
  renderToStaticMarkup(h(PetDashboard, { dashboard: dashboard(role), activeTab, onTabChange: noop, onAddRecord: async () => undefined, onEdit: noop, onDelete: noop, ...SLOTS, ...extra } as never));
/** Pestañas (texto) de un `tablist` por su `aria-label`. */
const tabsOf = (markup: string, label: string): string[] => {
  const list = new RegExp(`<div[^>]*role="tablist"[^>]*aria-label="${label}"[^>]*>(.*?)</div>`, 's').exec(markup)?.[1] ?? '';
  return [...list.matchAll(/<button[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));
};
const SOURCE = readFileSync('src/presentation/web/components/PetDashboard.tsx', 'utf8') + readFileSync('src/presentation/web/components/RegistroPanel.tsx', 'utf8');

describe('T1921 pet-sections.ts (REQ-REG14-001, REQ-REG14-005, INV-REG14-001)', () => {
  it('OWNER con todas las ranuras ve 5 secciones en orden y 7 subpestañas', () => {
    expect(visibleSections(ALL)).toEqual(['registro', 'share', 'owners', 'care', 'album']);
    expect(visibleSubTabs(ALL).map((s) => s.label)).toEqual(SUBS);
  });
  it('lector: solo Registro y Álbum; sin mediaSlot no hay «Historial / archivos»', () => {
    const reader: SectionFlags = { ...ALL, showShare: false, showOwners: false, showCare: false };
    expect(visibleSections(reader)).toEqual(['registro', 'album']);
    expect(visibleSubTabs({ ...ALL, showHistory: false }).map((s) => s.label)).toEqual(SUBS.slice(0, 6));
  });
  it('[EDGE-014-002] en edición de perfil solo queda Registro con las 6 subpestañas clínicas', () => {
    expect(visibleSections({ ...ALL, editing: true })).toEqual(['registro']);
    expect(visibleSubTabs({ ...ALL, editing: true }).map((s) => s.label)).toEqual(SUBS.slice(0, 6));
  });
  it('[INV-REG14-001] toSection nunca devuelve un módulo clínico como sección y cada módulo cae en «registro»', () => {
    for (const m of RECORD_MODULES) expect(toSection(m.id)).toBe('registro');
    expect([toSection('history'), toSection('share'), toSection('owners'), toSection('care'), toSection('album')]).toEqual(['registro', 'share', 'owners', 'care', 'album']);
  });
  it('[EDGE-014-001] activeTab no visible cae a Registro / Peso; los legados abren la sección y subpestaña correctas', () => {
    expect(resolveActive('vaccinations', ALL)).toEqual({ section: 'registro', sub: 'vaccinations' });
    expect(resolveActive('owners', ALL)).toEqual({ section: 'owners', sub: 'weights' });
    expect(resolveActive('care', { ...ALL, showCare: false })).toEqual({ section: 'registro', sub: 'weights' });
    expect(resolveActive('history', { ...ALL, showHistory: false })).toEqual({ section: 'registro', sub: 'weights' });
    expect(resolveActive('share', { ...ALL, editing: true })).toEqual({ section: 'registro', sub: 'weights' });
  });
});

describe('T1921 PetDashboard: barra principal y subnavegación (REQ-REG14-001, REQ-REG14-002, INV-REG14-001)', () => {
  it('la barra principal tiene exactamente 5 pestañas con los nombres exactos y ningún módulo clínico', () => {
    const markup = render('weights');
    expect(tabsOf(markup, 'Secciones de la ficha')).toEqual(MAIN);
    expect(markup).not.toContain('Módulos de la ficha');
    expect(markup).not.toMatch(/<h2[^>]*>Modo cuidador de /);
  });
  it('la subnavegación «Tipo de registro» tiene 7 entradas con ids module-tab-<id> / module-panel-<id> sin duplicados', () => {
    const markup = render('vaccinations');
    expect(tabsOf(markup, 'Tipo de registro')).toEqual(SUBS);
    for (const id of ['weights', 'measurements', 'vaccinations', 'dewormings', 'visits', 'customParameters', 'history']) expect(markup).toContain(`id="module-tab-${id}"`);
    expect(markup.match(/id="module-panel-/g)).toHaveLength(1);
    expect(/id="module-tab-vaccinations"[^>]*aria-selected="true"/.test(markup)).toBe(true);
    expect(/id="section-tab-registro"[^>]*aria-selected="true"/.test(markup)).toBe(true);
    const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('roving tabindex: una pestaña enfocable por barra', () => {
    const markup = render('dewormings');
    const tabTags = markup.match(/<button[^>]*role="tab"[^>]*>/g) ?? [];
    expect(tabTags).toHaveLength(12);
    expect(tabTags.filter((t) => t.includes('tabindex="0"'))).toHaveLength(2);
    expect(tabTags.filter((t) => t.includes('aria-selected="true"'))).toHaveLength(2);
  });
  it('lector con ranuras de lectura: Registro y Álbum; con edición solo Registro y 6 subs', () => {
    expect(tabsOf(render('weights', { shareSlot: undefined, ownersSlot: undefined, careSlot: undefined }, 'READER'), 'Secciones de la ficha')).toEqual(['Registro', 'Álbum']);
    const editing = render('weights', { editSlot: h('p', null, 'FORM') });
    expect(tabsOf(editing, 'Secciones de la ficha')).toEqual(['Registro']);
    expect(tabsOf(editing, 'Tipo de registro')).toEqual(SUBS.slice(0, 6));
  });
  it('las secciones auxiliares conservan sus ids y muestran solo su ranura, sin subnavegación', () => {
    for (const [tab, slot] of [['share', 'SHARE'], ['owners', 'OWNERS'], ['care', 'CARE'], ['album', 'ALBUM']] as const) {
      const markup = render(tab);
      expect(markup).toContain(`id="module-panel-${tab}"`);
      expect(markup).toContain(`RANURA-${slot}`);
      expect(markup).not.toContain('Tipo de registro');
    }
  });
  it('history en Registro: ranura de archivos en el subpanel', () => {
    const markup = render('history');
    expect(markup).toContain('id="module-panel-history"');
    expect(markup).toContain('RANURA-ARCHIVOS');
    expect(markup).not.toContain('RANURA-ALBUM');
  });
  it('activeTab legado inexistente cae a Peso (EDGE-014-001)', () => {
    const markup = render('care', { careSlot: undefined });
    expect(/id="module-tab-weights"[^>]*aria-selected="true"/.test(markup)).toBe(true);
  });
});

describe('T1921 teclado en ambos tablist (REQ-REG14-003)', () => {
  it('nextFocusIndex cubre flechas, Inicio y Fin con 5 y 7 pestañas', () => {
    for (const n of [5, 7]) {
      expect([nextFocusIndex('ArrowRight', n - 1, n), nextFocusIndex('ArrowLeft', 0, n), nextFocusIndex('Home', 3, n), nextFocusIndex('End', 0, n), nextFocusIndex('a', 0, n)]).toEqual([0, n - 1, 0, n - 1, null]);
    }
  });
  it('ambas barras usan nextFocusIndex con su propio arreglo de refs, sin overflow-x ni scrollIntoView', () => {
    expect(SOURCE.match(/nextFocusIndex\(/g)?.length).toBeGreaterThanOrEqual(2);
    expect(SOURCE).toContain('aria-label="Secciones de la ficha"');
    expect(SOURCE).toContain('aria-label="Tipo de registro"');
    expect(SOURCE).not.toContain('scrollIntoView');
    expect(SOURCE).not.toMatch(/role="tablist"[^>]*overflow-x-auto/);
  });
});

describe('T1921 RecordForm y validación sin cambio (REQ-REG14-003)', () => {
  it('el formulario de Peso dentro de Registro es el mismo RecordForm', () => {
    const spec = RECORD_MODULES.find((m) => m.id === 'weights')!;
    const standalone = renderToStaticMarkup(h(RecordForm, { spec, species: 'CANINE', onSubmit: async () => undefined } as never));
    expect(render('weights')).toContain(standalone);
  });
  it('un peso inválido sigue produciendo error de validación en weightKg', () => {
    expect(Object.keys(validateInput('CreateWeightInput', { recordedAt: '2026-01-10', weightKg: -3 }))).toContain('weightKg');
  });
});
