import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as careView from '../../../src/presentation/web/care-view.ts';
import { HouseholdCareView, type HouseholdCareViewProps } from '../../../src/presentation/web/components/HouseholdCarePanel.tsx';
import { SceneAllowancesPanel } from '../../../src/presentation/web/components/SceneAllowancesPanel.tsx';
import { SCENE_BLOCK_CODES, SCENE_BLOCK_TITLE, sceneAllowanceRows, sceneBlockBody, sceneBlockMessage } from '../../../src/presentation/web/scene-allowances-view.ts';
import type { AllowanceWindow, SceneAllowances } from '../../../src/presentation/web/scene-api.ts';

/**
 * T2442 (Feature 017, Bloque I, sin punto B; PRUEBAS ROJAS hasta T2443; `/keymaker`): Modo cuidador (finalidad y bloques, Manadas y ficha) y Escena (disponibilidad directa, sin cupo global, sin
 * «Generaciones tuyas», mensaje de bloqueo global sin cifras). Diseno vinculante: `claude/sati-017-T2440-2026-12-01.md` §4 y §5, `H-17-I3`, `H-17-I4`, `AD-17-42`, REQ-CUI17-003..005, REQ-ESC17-001..003,
 * EDGE-017-025, EDGE-017-026, SC-017-026, SC-017-027.
 * Contrato fijado para T2443:
 *  - `care-view.ts`: `CARE_PURPOSE_TITLE`, `CARE_PURPOSE_BODY` (parrafo central identico), `CARE_PURPOSE_TIPI`, `CARE_PURPOSE_OWNER`, `CARE_PURPOSE_CAREGIVER`.
 *  - `components/CarePurpose.tsx`: `CarePurpose({ audience: 'TIPI' | 'OWNER' | 'CAREGIVER', idPrefix, children? })` (h3 + parrafo central + frase por rol + notas hijas).
 *  - `HouseholdCareView`: bloques h3 en este orden: finalidad, «Mascotas que ver» (solo con >= 2 mascotas), «Pendientes de hoy», «Historial de rutinas».
 *  - `CarePanel` (ficha): usa `CarePurpose` con acceso; la seccion de cuidadores y permisos va ANTES de los enlaces temporales.
 *  - `scene-allowances-view.ts`: sin fila `platformQuota`; fila `userQuota` con la frase directa y la fecha de renovacion siempre que sea legible; titulo «Tu disponibilidad»; cupo global agotado sin cifras.
 * Sin jsdom (render estatico); sin PII ni claves reales.
 *
 * @implements REQ-CUI17-003, REQ-CUI17-004, REQ-CUI17-005, REQ-ESC17-001, REQ-ESC17-002, REQ-ESC17-003, EDGE-017-025, EDGE-017-026, SC-017-026, SC-017-027
 */
const noop = (): void => undefined;
const PURPOSE_PATH = '../../../src/presentation/web/components/CarePurpose.tsx';
const careMod = careView as unknown as Record<string, unknown>;

// ---------------------------------------------------------------------------
// Modo cuidador
// ---------------------------------------------------------------------------
const BODY = 'El Modo cuidador sirve para cuidar juntos a una mascota. Aquí ves qué hay que hacer hoy (medicinas, comidas, paseos y otras tareas), marcas lo que ya se hizo y revisas lo que pasó antes. Así, cuando varias personas cuidan a la misma mascota, todas saben qué falta y qué ya está hecho.';
const PETS = [
  { petId: '11111111-1111-4111-8111-1111111111a1', petName: 'Luna' },
  { petId: '11111111-1111-4111-8111-1111111111a2', petName: 'Max' },
] as const;
const viewProps = (pets: number): HouseholdCareViewProps =>
  ({
    householdId: '11111111-1111-4111-8111-111111111101', petCount: pets, status: 'ready', error: null, notice: null, busy: false, pending: null, actionError: null, access: {}, routines: {},
    onRefresh: noop, onPending: noop, onLog: async () => 'ok', onRevert: async () => 'ok',
    today: { date: '2026-12-01', timezone: 'America/Bogota', pets: PETS.slice(0, pets).map((p) => ({ ...p, criticalAllergies: null, items: [] })) },
    selected: PETS.slice(0, pets).map((p) => p.petId), onSelectPets: noop, onSeeAll: noop, filterNotice: null,
    history: { open: false, expanded: [], byPet: {} }, onToggleHistory: noop, onToggleSeries: noop,
  }) as unknown as HouseholdCareViewProps;
const tipi = (pets = 2): string => renderToStaticMarkup(h(HouseholdCareView, viewProps(pets)));
const h3s = (html: string): string[] => [...html.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1] ?? '');

describe('T2442 (4) Modo cuidador: finalidad y bloques (REQ-CUI17-003, -004, -005, SC-017-026)', () => {
  it('[4] constantes de copy del acta §4.1: titulo, parrafo central y las tres frases finales', () => {
    expect(careMod['CARE_PURPOSE_TITLE']).toBe('Para qué sirve el Modo cuidador');
    expect(careMod['CARE_PURPOSE_BODY']).toBe(BODY);
    expect(careMod['CARE_PURPOSE_TIPI']).toBe('Aquí ves las mascotas de esta Manada. Lo que puedes registrar depende del acceso que te dio su propietario: con «Ver» solo consultas y con «Registrar» también marcas lo que hiciste.');
    expect(careMod['CARE_PURPOSE_OWNER']).toBe('Como propietario, creas las rutinas, decides qué puede hacer cada cuidador y puedes dar un enlace temporal a alguien sin cuenta.');
    expect(careMod['CARE_PURPOSE_CAREGIVER']).toBe('Lo que puedes registrar depende del acceso que te dio su propietario: con «Ver» solo consultas y con «Registrar» también marcas lo que hiciste.');
  });

  it('[REQ-CUI17-004] [4] Manadas: la finalidad esta visible al montar (h3 + parrafo central), no en tooltip ni <details>, y no dice «solo lectura»', () => {
    const html = tipi();
    expect(h3s(html)).toContain('Para qué sirve el Modo cuidador');
    expect(html).toContain(BODY);
    expect(html).toContain(String(careMod['CARE_PURPOSE_TIPI']));
    expect(html).not.toMatch(/title="[^"]*Para qué sirve|<details/);
    expect(html).not.toMatch(/[Ss]olo lectura/);
  });

  it('[4] Manadas: bloques h3 en orden finalidad -> Mascotas que ver -> Pendientes de hoy -> Historial de rutinas', () => {
    const titles = h3s(tipi());
    expect(titles).toEqual(['Para qué sirve el Modo cuidador', 'Mascotas que ver', 'Pendientes de hoy', 'Historial de rutinas']);
  });

  it('[4] Manadas: con una sola mascota el bloque «Mascotas que ver» no se pinta; con dos, contiene el fieldset de filtro, «Ver todas» y «Actualizar»', () => {
    expect(h3s(tipi(1))).not.toContain('Mascotas que ver');
    const html = tipi(2);
    const block = /<section[^>]*aria-labelledby="hcare-block-filter-title"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
    expect(block).toContain('<fieldset');
    expect(block).toContain('Ver todas');
    expect(block).toContain('Elige de qué mascotas quieres ver los pendientes y el historial.');
    expect(html).toContain('Actualizar');
  });

  it('[4] Manadas: «Pendientes de hoy» tiene su linea de proposito y las secciones por mascota viven dentro', () => {
    const html = tipi(2);
    const block = /<section[^>]*aria-labelledby="hcare-block-today-title"[\s\S]*?(?=<section[^>]*aria-labelledby="hcare-history-title")/.exec(html)?.[0] ?? '';
    expect(block).toContain('Lo que toca hoy, por mascota.');
    expect(block).toContain('Luna');
    expect(block).toContain('Max');
  });

  it('[4] Manadas: las notas (hora de Bogota, limites, sin recordatorios) viven dentro del bloque de finalidad', () => {
    const html = tipi();
    const block = /<section[^>]*aria-labelledby="hcare-purpose-title"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
    expect(block).not.toContain('Hora de Bogotá · '); // T2818
    expect(block).toContain(String(careMod['CARE_LIMITS_NOTICE']));
    expect(block).toContain(String(careMod['CARE_NO_REMINDERS_NOTICE']));
  });

  it('[REQ-CUI17-005] [5] sin regresion: historial colapsado, filtro, sin valores de URL nuevos (?tab, sub, mascotas) ni acordeones nuevos', () => {
    const html = tipi();
    expect(html).toContain('aria-labelledby="hcare-history-title"');
    expect(html).not.toMatch(/\?tab=|[?&]sub=|mascotas=/);
    expect(html).not.toMatch(/role="tablist"|aria-expanded="(true|false)"[^>]*lim-block/);
  });

  it('[4] CarePurpose: parrafo central IDENTICO en las tres audiencias y frase final distinta por rol', async () => {
    const { CarePurpose } = (await import(/* @vite-ignore */ PURPOSE_PATH)) as { CarePurpose: (p: Record<string, unknown>) => JSX.Element };
    const render = (audience: string): string => renderToStaticMarkup(h(CarePurpose as never, { audience, idPrefix: 'x' }));
    const [t, o, c] = [render('TIPI'), render('OWNER'), render('CAREGIVER')];
    for (const html of [t, o, c]) {
      expect(html).toContain(BODY);
      expect(html).toMatch(/<h3[^>]*>Para qué sirve el Modo cuidador<\/h3>/);
      expect(html).not.toMatch(/[Ss]olo lectura/);
    }
    expect(o).toContain(String(careMod['CARE_PURPOSE_OWNER']));
    expect(c).toContain(String(careMod['CARE_PURPOSE_CAREGIVER']));
    expect(c).toMatch(/«Ver».*«Registrar»/);
    expect(o).not.toContain(String(careMod['CARE_PURPOSE_CAREGIVER']));
    expect(c).not.toContain(String(careMod['CARE_PURPOSE_OWNER']));
  });

  it('[4] ficha: CarePanel usa CarePurpose para propietario y cuidador; cuidadores y permisos va ANTES de enlaces temporales (cableado)', () => {
    const src = readFileSync('src/presentation/web/components/CarePanel.tsx', 'utf8');
    expect(src).toContain('CarePurpose');
    expect(src).toMatch(/audience=\{?[^>]*OWNER/);
    expect(src).toMatch(/audience=\{?[^>]*CAREGIVER/);
    expect(src.indexOf('<AccessSection api')).toBeGreaterThan(-1);
    expect(src.indexOf('<AccessSection api')).toBeLessThan(src.indexOf('<CareLinksSection'));
  });
});

// ---------------------------------------------------------------------------
// Escena
// ---------------------------------------------------------------------------
const RESETS = '2026-12-01T05:00:00.000Z';
const NOW = Date.parse('2026-11-06T18:00:00.000Z');
const cal = (remaining: number, max = 5, resetsAt: string | null = RESETS): AllowanceWindow => ({ max, remaining, windowType: 'CALENDAR', windowKey: '2026-11', resetsAt });
const rolling = (remaining: number, max: number, resetsAt: string | null): AllowanceWindow => ({ max, remaining, windowType: 'ROLLING_24H', windowKey: null, resetsAt });
const base = (over: Partial<SceneAllowances> = {}): SceneAllowances => ({
  period: 'MONTH',
  userQuota: cal(3),
  platformQuota: cal(42, 80),
  antiAbuse: { attemptsPerDay: rolling(12, 15, null), failedForScene: rolling(10, 10, null), closedWithoutCallForScene: rolling(20, 20, null), cooldownSecondsRemaining: 0 },
  ...over,
});
const userText = (a: SceneAllowances): string => sceneAllowanceRows(a, NOW).find((r) => r.id === 'userQuota')?.text ?? '';

describe('T2442 (5) Escena: disponibilidad directa, sin cupo global ni «Generaciones tuyas» (REQ-ESC17-001, -002, -003, EDGE-017-026, SC-017-027)', () => {
  it('[REQ-ESC17-003] [5] ninguna combinacion de datos produce una fila de plataforma (aunque el servidor siga enviando platformQuota)', () => {
    for (const a of [base(), base({ platformQuota: cal(0, 80) }), base({ platformQuota: null }), base({ period: 'DAY' })]) {
      expect(sceneAllowanceRows(a, NOW).some((r) => r.id === 'platformQuota')).toBe(false);
      expect(sceneAllowanceRows(a, NOW).map((r) => r.text).join(' ')).not.toMatch(/\b80\b|\b42\b|plataforma/);
    }
  });

  it('[5] frases directas del acta §5.2: restantes (plural), queda 1, 1 de 1, con fecha de renovacion siempre', () => {
    expect(userText(base({ period: 'DAY', userQuota: cal(3) }))).toBe('Te quedan 3 de 5 generaciones hoy. Se renueva mañana.');
    expect(userText(base({ period: 'DAY', userQuota: cal(1) }))).toBe('Te queda 1 de 5 generaciones hoy. Se renueva mañana.');
    expect(userText(base({ period: 'DAY', userQuota: cal(1, 1) }))).toBe('Te queda 1 de 1 generación hoy. Se renueva mañana.');
    expect(userText(base({ period: 'MONTH', userQuota: cal(3) }))).toBe('Te quedan 3 de 5 generaciones este mes. Se renueva el 1 de diciembre.');
    expect(userText(base({ period: 'WEEK', userQuota: cal(2, 4, '2026-12-07T05:00:00.000Z') }))).toMatch(/^Te quedan 2 de 4 generaciones esta semana\. Se renueva el lunes,? 7 de diciembre\.$/);
  });

  it('[5] agotada (EDGE-017-026): «Llegaste a tu límite de N generaciones por mes. Se renueva …», singular con maximo 1; sin «Agotado.»', () => {
    expect(userText(base({ userQuota: cal(0, 5) }))).toBe('Llegaste a tu límite de 5 generaciones por mes. Se renueva el 1 de diciembre.');
    expect(userText(base({ userQuota: cal(0, 1) }))).toBe('Llegaste a tu límite de 1 generación por mes. Se renueva el 1 de diciembre.');
    expect(userText(base({ period: 'DAY', userQuota: cal(0, 5) }))).toBe('Llegaste a tu límite de 5 generaciones por día. Se renueva mañana.');
    expect(userText(base({ period: 'WEEK', userQuota: cal(0, 5, '2026-12-07T05:00:00.000Z') }))).toMatch(/^Llegaste a tu límite de 5 generaciones por semana\. Se renueva el lunes,? 7 de diciembre\.$/);
    expect(userText(base({ userQuota: cal(0, 5) }))).not.toContain('Agotado');
  });

  it('[5][H-17-I4] sin fecha legible la frase omite la ultima oracion, sin inventar fecha', () => {
    expect(userText(base({ userQuota: cal(3, 5, null) }))).toBe('Te quedan 3 de 5 generaciones este mes.');
    expect(userText(base({ userQuota: cal(0, 5, null) }))).toBe('Llegaste a tu límite de 5 generaciones por mes.');
    expect(userText(base({ userQuota: cal(3, 5, 'no-es-fecha') }))).toBe('Te quedan 3 de 5 generaciones este mes.');
  });

  it('[REQ-ESC17-002] [5] panel: titulo «Tu disponibilidad», la frase en un <p>, sin «Generaciones tuyas», sin «Tus generaciones», sin «Imágenes de la plataforma» ni «Quedan 42 de 80»', () => {
    const html = renderToStaticMarkup(h(SceneAllowancesPanel, { idPrefix: 'x', allowances: base() }));
    expect(html).toMatch(/<h3[^>]*>Tu disponibilidad<\/h3>/);
    expect(html).toMatch(/<p[^>]*>Te quedan 3 de 5 generaciones este mes\. Se renueva el 1 de diciembre( de \d{4})?\.<\/p>/);
    expect(html).not.toMatch(/Generaciones tuyas|Tus generaciones|Imágenes de la plataforma|Quedan 42 de 80|\b80\b/);
    expect(html).not.toContain('data-allowance="platformQuota"');
    expect(html).not.toContain('data-allowance="userQuota"><dt');
  });

  it('[5] panel con otros renglones: «Límites de uso» y las filas antiabuso no cambian (texto ni apertura automatica)', () => {
    const html = renderToStaticMarkup(h(SceneAllowancesPanel, { idPrefix: 'x', allowances: base({ antiAbuse: { attemptsPerDay: rolling(0, 15, '2026-11-06T20:40:00.000Z'), failedForScene: rolling(10, 10, null), closedWithoutCallForScene: rolling(20, 20, null), cooldownSecondsRemaining: 0 } }) }));
    expect(html).toMatch(/<details[^>]*open/);
    expect(html).toContain('Límites de uso: hay un límite agotado');
    expect(html).toMatch(/Agotado\. Te quedan 0 de 15 intentos en las últimas 24 horas\. Podrás intentarlo de nuevo el 6 de noviembre a las 3:40 p\. m\./);
    const closed = renderToStaticMarkup(h(SceneAllowancesPanel, { idPrefix: 'x', allowances: base() }));
    expect(closed).toContain('Límites de uso');
    expect(closed).not.toMatch(/<details[^>]*open/);
  });
});

describe('T2442 (5b) mensaje de bloqueo del cupo global SIN cifras globales (H-17-I3, EDGE-017-025)', () => {
  const CODE = 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED' as const;
  const exhausted = base({ platformQuota: cal(0, 80) });

  it('[5b] titulo nuevo: «Por ahora no hay imágenes disponibles» (sin «cupo» ni «plataforma» ni cifras)', () => {
    expect(SCENE_BLOCK_TITLE[CODE]).toBe('Por ahora no hay imágenes disponibles');
    expect(SCENE_BLOCK_TITLE[CODE]).not.toMatch(/\d|cupo|plataforma/i);
  });

  it('[5b] cuerpo con fecha: texto del acta §5.3, sin la cifra global (80) ni «cupo de la plataforma»', () => {
    const body = sceneBlockBody(CODE, exhausted, undefined, NOW);
    expect(body).toBe('Las imágenes de este período ya se usaron entre todos. Podrás generar de nuevo el 1 de diciembre. Tu imagen actual sigue disponible.');
    expect(body).not.toMatch(/\b80\b|cupo de la plataforma/i);
    expect(sceneBlockBody(CODE, base({ platformQuota: cal(0, 1) }), undefined, NOW)).not.toMatch(/\b1 imagen|única imagen|Las 1\b/);
  });

  it('[5b] el cuerpo no contiene la cifra global para ningun maximo (1, 80, 250, 5000)', () => {
    for (const max of [1, 80, 250, 5000]) {
      const body = sceneBlockBody(CODE, base({ platformQuota: cal(0, max) }), undefined, NOW);
      expect(body.replace(/1 de diciembre/g, '')).not.toMatch(/\d/);
    }
  });

  it('[5b] respaldo sin datos (allowances null, platformQuota null o fecha ilegible): sin cifras ni «cupo»', () => {
    const fallback = 'Por ahora no hay imágenes disponibles entre todos. Podrás generar de nuevo más adelante. Tu imagen actual sigue disponible.';
    expect(sceneBlockBody(CODE, null)).toBe(fallback);
    expect(sceneBlockBody(CODE, base({ platformQuota: null }), undefined, NOW)).toBe(fallback);
    expect(sceneBlockBody(CODE, base({ platformQuota: cal(0, 80, null) }), undefined, NOW)).toBe(fallback);
    expect(fallback).not.toMatch(/\d|cupo/i);
  });

  it('[5b] mensaje completo (titulo + cuerpo) sin la cifra global; los otros 6 codigos conservan su texto con cifras propias', () => {
    expect(sceneBlockMessage(CODE, exhausted, undefined, NOW)).not.toMatch(/\b80\b/);
    const user = sceneBlockBody('ERR-SCENE-QUOTA-EXCEEDED', base({ userQuota: cal(0, 5) }), undefined, NOW);
    expect(user).toContain('tus 5 generaciones');
    for (const code of SCENE_BLOCK_CODES) expect(sceneBlockBody(code, base(), 30, NOW)).not.toMatch(/\b80\b/);
  });
});
