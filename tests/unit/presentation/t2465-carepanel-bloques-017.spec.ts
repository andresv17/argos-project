import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CARE_BLOCKS_GAP, CareBlock } from '../../../src/presentation/web/components/CareBlock.tsx';
import { RoutineHistoryBlock, type HistoryState, type RoutineHistoryBlockProps } from '../../../src/presentation/web/components/RoutineHistoryBlock.tsx';
import { HCARE_HISTORY_EMPTY, HCARE_HISTORY_INTRO, HCARE_HISTORY_MORE_ENTRIES, HCARE_HISTORY_RETENTION, HCARE_HISTORY_TITLE, careBlockRoutinesLine, careBlockTodayLine } from '../../../src/presentation/web/care-view.ts';

/**
 * T2465 (Feature 017, Bloque J5, `[GH:#123]`; REQ-CUI17-006, REQ-CUI17-007, REQ-CUI17-008, SC-017-032; acta `/sati` Bloque J §6): el CarePanel de la ficha adopta la estética y los bloques de Tipis con
 * `CareBlock` compartido y suma «Historial de rutinas» (`RoutineHistoryBlock` + hook `useRoutineHistory`), solo lectura. Orden: finalidad (con las notas) → «Pendientes de hoy» → «Historial de rutinas» para todo
 * rol con acceso; «Rutinas de cuidado», «Acceso de cuidadores» y «Enlace temporal» solo con `canManageRoutines`. Sin llamadas nuevas al servidor ni valor nuevo de URL (AD-17-08 intacto).
 * Render estático y lectura de código (los efectos no corren en `renderToStaticMarkup`).
 *
 * @implements REQ-CUI17-006, REQ-CUI17-007, REQ-CUI17-008, SC-017-032
 */
const noop = (): void => undefined;
const src = (path: string): string => readFileSync(`src/presentation/web/${path}`, 'utf8');
const PET = '66666666-6666-4666-8666-666666666601';
const CARD = {
  seriesId: 's1', title: 'Amoxicilina', kind: 'MEDICATION', status: 'DEACTIVATED', statusDate: '2026-03-10', startDate: '2026-03-01', endDate: '2026-03-10', doseAmount: 5, doseUnit: 'ML', timesOfDay: ['08:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
  entries: [{ id: 'e1', routineId: 'r1', status: 'DONE', late: false, performedAt: '2026-03-09T13:00:00.000Z', performedByDisplayName: 'Ana', performedByMe: false, note: '', revertedAt: null, occurrenceDate: '2026-03-09', occurrenceTime: '08:00' }],
} as const;
const block = (history: HistoryState, groups = [{ petId: PET, petName: 'Luna' }]): string =>
  renderToStaticMarkup(h(RoutineHistoryBlock, { idPrefix: `care-history-${PET}`, groups, history, onToggleHistory: noop, onToggleSeries: noop, onRetryHistory: noop, onMoreHistory: noop } as unknown as RoutineHistoryBlockProps));
const CLOSED: HistoryState = { open: false, expanded: [], byPet: {} };

describe('T2465 (b) CareBlock: la misma tarjeta que Tipis (REQ-CUI17-006)', () => {
  it('[REQ-CUI17-006][C2] section con aria-labelledby, clase de Tipis, h3 de 18 px y línea de propósito', () => {
    const html = renderToStaticMarkup(h(CareBlock, { titleId: 't', title: 'Bloque', line: 'Propósito' }, h('p', null, 'Hijo')));
    expect(html).toMatch(/^<section aria-labelledby="t" class="grid min-w-0 gap-3 rounded-block border border-white bg-white p-5 shadow-glass md:p-6"><h3 id="t" class="text-lg font-semibold text-slate-900">Bloque<\/h3><p class="text-sm text-slate-800">Propósito<\/p><p>Hijo<\/p><\/section>$/);
    expect(CARE_BLOCKS_GAP).toBe('gap-4 lg:gap-6');
  });

  it('[REQ-CUI17-006] compact conserva gap-2 de Tipis; headingRef vuelve el h3 enfocable por programa (tabindex -1)', () => {
    expect(renderToStaticMarkup(h(CareBlock, { titleId: 't', title: 'B', compact: true }))).toContain('gap-2 rounded-block');
    const focusable = renderToStaticMarkup(h(CareBlock, { titleId: 't', title: 'B', headingRef: { current: null } }));
    expect(focusable).toMatch(/<h3 id="t" tabindex="-1" class="text-lg font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota"/);
  });

  it('[REQ-CUI17-006] las líneas de propósito de la ficha usan el nombre de la mascota', () => {
    expect(careBlockTodayLine('Luna')).toBe('Lo que toca hoy para Luna.');
    expect(careBlockRoutinesLine('Luna')).toBe('Crea, cambia o desactiva las rutinas de Luna.');
  });

  it('[C2] la ficha y Tipis usan CareBlock: ya no quedan section desnudas de bloque ni h3 de 16 px en CarePanel/CareLinksSection', () => {
    for (const file of ['components/CarePanel.tsx', 'components/CareLinksPanel.tsx']) {
      const code = src(file);
      expect(code, file).toContain('<CareBlock');
      expect(code, file).not.toMatch(/<h3[^>]*text-base font-semibold/);
      expect(code, file).not.toMatch(/<section aria-labelledby=\{`care-(today|routines|access|links)-/);
    }
    const tipis = src('components/HouseholdCarePanel.tsx');
    expect(tipis.match(/<CareBlock/g)?.length).toBe(2);
    expect(src('components/RoutineHistoryBlock.tsx')).toContain('<CareBlock');
    expect(tipis).not.toContain('rounded-2xl border border-border-strong bg-white p-4 md:p-5');
  });
});

describe('T2465 (a)(d)(e) orden y reglas de la ficha (lectura de código)', () => {
  const panel = src('components/CarePanel.tsx');
  const at = (needle: string): number => panel.indexOf(needle);

  it('[REQ-CUI17-006][C1] orden: finalidad → Pendientes de hoy → Historial de rutinas → (gestión) Rutinas → Acceso → Enlace temporal', () => {
    const order = ['<CarePurpose', '<TodaySection', '<RoutineHistoryBlock', '<RoutinesSection', '<AccessSection', '<CareLinksSection'].map(at);
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('[C1] los tres bloques de gestión solo con canManageRoutines; finalidad, hoy e historial para todo rol con acceso (canViewRoutines)', () => {
    const view = at('!access.canViewRoutines');
    expect(view).toBeGreaterThan(-1);
    expect(view, 'el bloque de historial está dentro de la rama con acceso').toBeLessThan(at('<RoutineHistoryBlock'));
    const manage = at('{access.canManageRoutines ? (');
    expect(manage).toBeGreaterThan(at('<RoutineHistoryBlock'));
    for (const b of ['<RoutinesSection', '<AccessSection', '<CareLinksSection']) expect(at(b), b).toBeGreaterThan(manage);
    for (const b of ['<TodaySection', '<RoutineHistoryBlock']) expect(at(b), b).toBeLessThan(manage);
  });

  it('[C3][H-17-J9][T2818] la finalidad de la ficha lleva las notas de límites y sin recordatorios (sin la línea «Hora de Bogotá · fecha») y «Pendientes de hoy» ya no las repite', () => {
    const purpose = /<CarePurpose[\s\S]*?<\/CarePurpose>/.exec(panel)?.[0] ?? '';
    for (const token of ['CARE_LIMITS_NOTICE', 'CARE_NO_REMINDERS_NOTICE']) expect(purpose, token).toContain(token);
    expect(purpose).not.toContain('TIMEZONE_LABEL');
    const today = /function TodaySection[\s\S]*?\n}\n/.exec(panel)?.[0] ?? '';
    for (const token of ['CARE_LIMITS_NOTICE', 'CARE_NO_REMINDERS_NOTICE', 'TIMEZONE_LABEL']) expect(today, token).not.toContain(token);
    expect(today).toContain('HCARE_BLOCK_TODAY_TITLE');
    expect(today).not.toMatch(/>Hoy</);
  });

  it('[C4][EDGE-017-031] el historial de la ficha es solo de esa mascota: groups con [petId] y el hook recibe [petId]; sin llamadas nuevas (solo listRoutines/listLog vía loadRoutineHistory)', () => {
    expect(panel).toMatch(/useRoutineHistory\(api, \[petId\]/);
    expect(panel).toMatch(/groups=\{\[\{ petId, petName \}\]\}/);
    const hook = src('components/RoutineHistoryBlock.tsx');
    expect(hook).toContain('loadRoutineHistory');
    expect(src('care-history.ts')).toMatch(/api\.listRoutines\(petId, true\)[\s\S]*api\.listLog\(petId/);
    // Lectura perezosa: nada se pide mientras la sección está cerrada.
    expect(hook).toMatch(/if \(open\) void load\(/);
  });

  it('[C5][AD-17-08] sin valor de URL nuevo: ni CarePanel ni el bloque tocan history/location/use-url-tab-state', () => {
    for (const file of ['components/CarePanel.tsx', 'components/RoutineHistoryBlock.tsx', 'components/CareBlock.tsx']) expect(src(file), file).not.toMatch(/location\.|history\.(push|replace)State|useUrlTabState|searchParams/);
  });

  it('[C7] Tipis conserva la API pública: HouseholdCareView sigue exportando los tipos de historial y delega en el hook compartido', () => {
    const tipis = src('components/HouseholdCarePanel.tsx');
    expect(tipis).toMatch(/export type \{ HistoryState, PetHistory \}/);
    expect(tipis).toContain('useRoutineHistory(');
    expect(tipis).toContain('<RoutineHistoryBlock idPrefix="hcare-history"');
  });
});

describe('T2465 (c)(d) «Historial de rutinas» de la ficha: solo lectura, sin h4 de nombre (REQ-CUI17-007, REQ-CUI17-008)', () => {
  it('[REQ-CUI17-007] cerrado: h3 «Historial de rutinas», intro y retención, botón Mostrar con aria-expanded=false y aria-controls al cuerpo; sin cuerpo', () => {
    const html = block(CLOSED);
    expect(html).toContain(`>${HCARE_HISTORY_TITLE}</h3>`);
    expect(html).toContain(HCARE_HISTORY_INTRO);
    expect(html).toContain(HCARE_HISTORY_RETENTION);
    expect(html).toMatch(new RegExp(`<button[^>]*aria-expanded="false"[^>]*aria-controls="care-history-${PET}-body"`));
    expect(html).not.toContain('Amoxicilina');
  });

  it('[REQ-CUI17-007] con una sola mascota no hay h4 con el nombre: queda un texto sr-only «Historial de rutinas: Luna» que nombra la lista', () => {
    const html = block({ open: true, expanded: [], byPet: { [PET]: { status: 'ready', cards: [CARD as never], nextCursor: null } } });
    expect(html).not.toMatch(/<h4/);
    expect(html).toContain(`<span id="care-history-${PET}-pet-${PET}" class="sr-only">${HCARE_HISTORY_TITLE}: Luna</span>`);
    expect(html).toContain(`<ul aria-labelledby="care-history-${PET}-pet-${PET}"`);
    expect(html).toContain('Amoxicilina');
  });

  it('[REQ-CUI17-007] con varias mascotas (Tipis) sí conserva el h4 con el nombre', () => {
    const html = block({ open: true, expanded: [], byPet: { [PET]: { status: 'ready', cards: [CARD as never], nextCursor: null }, b: { status: 'ready', cards: [CARD as never], nextCursor: null } } }, [{ petId: PET, petName: 'Luna' }, { petId: 'b', petName: 'Rex' }]);
    expect(html).toMatch(/<h4[^>]*>Luna<\/h4>/);
    expect(html).toMatch(/<h4[^>]*>Rex<\/h4>/);
  });

  it('[REQ-CUI17-008][C5] solo lectura para todo nivel: ningún botón de escritura (crear, editar, desactivar, registrar, borrar) dentro del historial; solo mostrar/ocultar, tomas, reintentar y más tomas', () => {
    const open = block({ open: true, expanded: ['s1'], byPet: { [PET]: { status: 'ready', cards: [CARD as never], nextCursor: 'c1' } } });
    const labels = [...open.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, '').trim());
    for (const label of labels) expect(label, label).toMatch(/^(Mostrar|Ocultar|Historial de rutinas: (Mostrar|Ocultar)|Ocultar tomas|Mostrar tomas|Mostrar más tomas|Reintentar)/i);
    expect(open).not.toMatch(/Registrar|Hecha<\/button>|Omitir|Desactivar|Editar|Nueva rutina|Borrar|Revertir|type="submit"|<form|<textarea|<input/);
    expect(open).toContain(HCARE_HISTORY_MORE_ENTRIES);
  });

  it('[EDGE-017-031] sin rutinas inactivas muestra HCARE_HISTORY_EMPTY; cargando muestra el aviso y aria-busy; fallo con «Reintentar»', () => {
    expect(block({ open: true, expanded: [], byPet: { [PET]: { status: 'ready', cards: [], nextCursor: null } } })).toContain(HCARE_HISTORY_EMPTY);
    const loading = block({ open: true, expanded: [], byPet: {} });
    expect(loading).toContain('aria-busy="true"');
    expect(block({ open: true, expanded: [], byPet: { [PET]: { status: 'failed' } } })).toContain('>Reintentar<');
  });
});
