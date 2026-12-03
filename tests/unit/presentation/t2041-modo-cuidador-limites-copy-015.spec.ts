/**
 * T2041 (015, Bloque D, `[GH:#89]`): PRUEBAS ROJAS del Modo cuidador. Límites de rutinas (contador, avisos, tope, nota de historial), copy del nivel sin jerga y «Próxima: …» con fecha y hora de
 * Bogotá desde la fuente única `nextCareOccurrence` (INV-CUI15-002). Presentación pura (sin jsdom: `renderToStaticMarkup`); el recorrido real a 320/1024/1280 es T2045.
 * REQ-CUI15-001..003, INV-CUI15-001, INV-CUI15-002, SC-015-013..016, EDGE-015-013..016. Textos literales: acta /sati del Bloque D con las decisiones de Neo (D2 «registros»,
 * H-D2, H-D3, H-D4).
 *
 * Contrato de presentación que fija esta prueba (lo implementan T2042 y T2043; ver acta /sati §1-§3):
 *  - `care-view.ts` exporta `routineQuota(routines)`, `routineLimitErrorText(activeCount)`, `CARE_ACCESS_TITLE`, `CARE_LEVEL_LINES` y `nextRoutineText` con el formato nuevo.
 *  - `CarePanel.tsx` exporta `RoutineLimits({ routines })` (contador + aviso + nota, en `role="status"`) y `NextRoutineLine({ routines, nowMs })`.
 *  - `care-api.ts`: `listRoutines(petId, includeInactive)` pide `?includeInactive=true` (el total de 100 filas sale de `items.length`).
 * INV-AUTH2-002: sin temporizadores ni listeners ni cadenas de eventos de ventana en estos módulos (guardas t2021/t1617/t1191/t1188/t1407 siguen vigentes).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createCareApi, type CareRoutineView, type MyCareAccessView } from '../../../src/presentation/web/care-api.ts';
import * as careView from '../../../src/presentation/web/care-view.ts';
import { HCARE_NO_NEXT, levelDescription, nextCareOccurrence, nextRoutineText } from '../../../src/presentation/web/care-view.ts';
import * as carePanel from '../../../src/presentation/web/components/CarePanel.tsx';
import { HouseholdCareView, type HouseholdCareViewProps } from '../../../src/presentation/web/components/HouseholdCarePanel.tsx';
import { MAX_ROUTINES_PER_PET, MAX_ROUTINE_ROWS_PER_PET } from '../../../src/domain/platform/feature-012-limits.ts';

const PET = '44444444-4444-4444-8444-444444444401';
const read = (path: string): string => readFileSync(path, 'utf8');
const bogota = (date: string, time: string): number => Date.parse(`${date}T${time}:00-05:00`);

const uuid = (n: number): string => `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`;
const routine = (n: number, over: Partial<CareRoutineView> = {}): CareRoutineView => ({
  id: uuid(n), seriesId: uuid(n), kind: 'MEDICATION', title: `Rutina ${n}`, instructions: '', doseAmount: null, doseUnit: null, timesOfDay: ['08:00'],
  daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-01-01', endDate: null, ongoing: true, active: true, effectiveTo: null, version: 1, ...over,
});
/** `active` rutinas vigentes + `extraRows` filas más que no cuentan como activas (inactivas o versiones sustituidas): `rows = active + extraRows`. */
function routinesWith(active: number, extraRows = 0): readonly CareRoutineView[] {
  const out: CareRoutineView[] = [];
  for (let i = 0; i < active; i += 1) out.push(routine(i + 1));
  for (let i = 0; i < extraRows; i += 1) out.push(routine(1000 + i, i % 2 === 0 ? { active: false } : { effectiveTo: '2026-11-20', version: 1 }));
  return out;
}

type QuotaLike = { readonly canCreate: boolean; readonly text: string; readonly historyNote: string | null; readonly historyWarning: string | null; readonly active: number; readonly rows: number };
const quota = (routines: readonly CareRoutineView[]): QuotaLike => (careView as unknown as { routineQuota: (r: readonly CareRoutineView[]) => QuotaLike }).routineQuota(routines);
const renderLimits = (routines: readonly CareRoutineView[]): string => renderToStaticMarkup(h((carePanel as unknown as { RoutineLimits: (p: { routines: readonly CareRoutineView[] }) => JSX.Element }).RoutineLimits, { routines }));

const HISTORY_NOTE = 'Cada cambio de dosis u horario guarda una versión; entre rutinas y versiones puede haber hasta 100 registros.';

describe('T2041 (1) límites de rutinas: contador y avisos (REQ-CUI15-001, SC-015-013, SC-015-014, EDGE-015-013, EDGE-015-014)', () => {
  it('los topes vienen del dominio de 012, no se duplican como literales en la presentación', () => {
    expect([MAX_ROUTINES_PER_PET, MAX_ROUTINE_ROWS_PER_PET]).toEqual([20, 100]);
    expect(read('src/presentation/web/care-view.ts')).toMatch(/MAX_ROUTINES_PER_PET|MAX_ROUTINE_ROWS_PER_PET/);
  });
  it.each([0, 1, 17])('%i activas: «X de 20 rutinas activas», sin aviso y se puede crear', (n) => {
    const q = quota(routinesWith(n));
    expect(q.text).toBe(`${n} de 20 rutinas activas`);
    expect(q.canCreate).toBe(true);
  });
  it('[EDGE-015-016] 18 y 19 activas: aviso «Te quedan N» (singular en 19) y se puede crear', () => {
    expect(quota(routinesWith(18))).toMatchObject({ text: '18 de 20 rutinas activas. Te quedan 2.', canCreate: true });
    expect(quota(routinesWith(19))).toMatchObject({ text: '19 de 20 rutinas activas. Te queda 1.', canCreate: true });
  });
  it('20 activas: aviso de tope y «Nueva rutina» deshabilitada (EDGE-015-013)', () => {
    expect(quota(routinesWith(20))).toMatchObject({ text: '20 de 20 rutinas activas. Llegaste al máximo: desactiva una para crear otra.', canCreate: false });
  });
  it('solo cuentan las vigentes y activas: 17 activas + 10 inactivas o sustituidas siguen siendo «17 de 20»', () => {
    const q = quota(routinesWith(17, 10));
    expect([q.text, q.active, q.rows, q.canCreate]).toEqual(['17 de 20 rutinas activas', 17, 27, true]);
  });
  it('el componente pinta el contador y el aviso dentro de role="status" siempre montado, sin jerga', () => {
    const near = renderLimits(routinesWith(18));
    expect(near).toMatch(/role="status"/);
    expect(near).toContain('18 de 20 rutinas activas. Te quedan 2.');
    const full = renderLimits(routinesWith(20));
    expect(full).toContain('Llegaste al máximo: desactiva una para crear otra.');
    for (const markup of [near, full]) expect(markup.toLowerCase()).not.toMatch(/nivel|gobierna|rbac|filas/);
  });
  it('mapeo de ERR-CAR12-ROUTINE-LIMIT sin jerga, según la causa (20 activas frente a 100 filas)', () => {
    const limitText = (n: number): string => (careView as unknown as { routineLimitErrorText: (n: number) => string }).routineLimitErrorText(n);
    expect(limitText(20)).toBe('Ya tienes 20 rutinas activas, el máximo. Desactiva una para crear otra.');
    const rows = limitText(12);
    expect(rows).toContain('100');
    expect(rows).toContain('registros');
    expect(rows.toLowerCase()).not.toMatch(/filas|err-car12|nivel/);
  });
});

describe('T2041 (2) nota de historial y total de 100 filas (REQ-CUI15-001, SC-015-014, EDGE-015-014)', () => {
  it('con al menos una fila hay nota con «registros» (decisión D2 de Neo), nunca «filas»; sin filas no hay nota', () => {
    expect(quota(routinesWith(3)).historyNote).toBe(HISTORY_NOTE);
    expect(quota([]).historyNote).toBeNull();
    expect(renderLimits(routinesWith(3))).toContain(HISTORY_NOTE);
    expect(HISTORY_NOTE).not.toMatch(/filas/);
  });
  it('aviso de historial cercano solo con 90 o más filas (y menos de 100): «Quedan N versiones guardadas…»', () => {
    expect(quota(routinesWith(10, 79)).historyWarning).toBeNull(); // 89 filas
    expect(quota(routinesWith(10, 80)).historyWarning).toBe('Quedan 10 versiones guardadas antes de llegar al máximo de 100.'); // 90 filas
    expect(quota(routinesWith(10, 85)).historyWarning).toBe('Quedan 5 versiones guardadas antes de llegar al máximo de 100.'); // 95 filas
    expect(renderLimits(routinesWith(10, 85))).toContain('Quedan 5 versiones guardadas antes de llegar al máximo de 100.');
  });
  it('el total sale de items.length de GET routines con includeInactive=true (no se pide solo lo vigente)', async () => {
    const calls: Array<{ url: string; method: string | undefined }> = [];
    const items = routinesWith(5, 95);
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method });
      return new Response(JSON.stringify({ items }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const listRoutines = createCareApi(fetcher).listRoutines as unknown as (petId: string, includeInactive: boolean) => Promise<readonly CareRoutineView[]>;
    const got = await listRoutines(PET, true);
    expect(got).toHaveLength(MAX_ROUTINE_ROWS_PER_PET);
    expect(calls).toEqual([{ url: `/api/pets/${PET}/care/routines?includeInactive=true`, method: 'GET' }]);
    expect(quota(got).rows).toBe(100);
    expect(quota(got).active).toBe(5);
  });
  it('el editor de rutinas pide la lista con includeInactive y usa RoutineLimits; el botón se deshabilita de forma nativa con la causa visible', () => {
    const source = read('src/presentation/web/components/CarePanel.tsx');
    expect(source).toMatch(/listRoutines\(petId,\s*true\)/);
    expect(source).toMatch(/<RoutineLimits\b/);
    expect(source).toMatch(/disabled=\{[^}]*canCreate/);
    expect(source).toMatch(/aria-describedby=/);
  });
});

describe('T2041 (3) copy del acceso del cuidador sin jerga (REQ-CUI15-002, SC-015-015, EDGE-015-015)', () => {
  const FORBIDDEN = /gobierna|nivel|rbac|view_only|basic_log/i;
  const ACCESS: MyCareAccessView = { petId: PET, caregiver: true, level: 'VIEW_ONLY', defaultedToViewOnly: true, careUntil: null, canViewRoutines: true, canLogCare: false, canManageRoutines: false, clinicalPermissionsUnchanged: true };

  it('título «Cuidadores registrados en tu tipi» (T2819), subtítulo «Qué puede hacer cada cuidador» y líneas literales aprobadas por Neo (H-D2, H-D3)', () => {
    expect((careView as unknown as { CARE_ACCESS_TITLE: string }).CARE_ACCESS_TITLE).toBe('Cuidadores registrados en tu tipi');
    expect((careView as unknown as { CARE_ACCESS_SUBTITLE: string }).CARE_ACCESS_SUBTITLE).toBe('Qué puede hacer cada cuidador');
    expect((careView as unknown as { CARE_LEVEL_LINES: readonly string[] }).CARE_LEVEL_LINES).toEqual([
      'Ver: la persona ve las rutinas y lo ya registrado.',
      'Registrar: además puede marcar tomas y comidas como hechas.',
      'Sus permisos sobre pesos, vacunas, archivos y fotos no cambian.',
      'Mientras no elijas una opción, solo puede ver.',
    ]);
  });
  it('ningún texto del acceso contiene «gobierna», «nivel», «RBAC» ni los códigos internos (copy, etiquetas y descripción al cuidador)', () => {
    const lines = (careView as unknown as { CARE_LEVEL_LINES?: readonly string[] }).CARE_LEVEL_LINES ?? [];
    const texts = [
      ...lines,
      (careView as unknown as { CARE_ACCESS_TITLE?: string }).CARE_ACCESS_TITLE ?? '',
      careView.LEVEL_LABEL.VIEW_ONLY,
      careView.LEVEL_LABEL.BASIC_LOG,
      levelDescription(ACCESS) ?? '',
      levelDescription({ ...ACCESS, defaultedToViewOnly: false }) ?? '',
      levelDescription({ ...ACCESS, level: 'BASIC_LOG', defaultedToViewOnly: false, canLogCare: true }) ?? '',
    ];
    expect(lines).toHaveLength(4); // roja mientras el copy no exista: evita que el filtro pase en vacío
    for (const text of texts) expect(text).not.toMatch(FORBIDDEN);
    const source = read('src/presentation/web/components/CarePanel.tsx');
    expect(source).not.toMatch(/gobierna|Niveles de los cuidadores|Sin nivel/);
  });
  it('descripción al cuidador: textos nuevos y los permisos clínicos no cambian (INV-CUI15-001)', () => {
    expect(levelDescription({ ...ACCESS, level: 'BASIC_LOG', defaultedToViewOnly: false, canLogCare: true })).toBe('Puedes ver las rutinas y marcar tomas y comidas como hechas. Tus permisos sobre pesos, vacunas, archivos y fotos no cambian.');
    expect(levelDescription({ ...ACCESS, defaultedToViewOnly: false })).toBe('Puedes ver las rutinas y lo ya registrado, pero no marcar nada. Tus permisos sobre pesos, vacunas, archivos y fotos no cambian.');
    expect(levelDescription(ACCESS)).toBe('Aún no te han dado permiso para marcar tomas, así que por ahora solo puedes ver. Tus permisos sobre pesos, vacunas, archivos y fotos no cambian.');
    expect(levelDescription({ ...ACCESS, caregiver: false })).toBeNull();
  });
  it('sin cambios de permisos de servidor: la lista de endpoints del cliente de cuidado no crece en el Bloque D (INV-CUI15-001); 017 T2382 añade solo la lectura `listLog` (cliente, sin endpoint nuevo)', () => {
    expect(Object.keys(createCareApi((async () => new Response('{}')) as unknown as typeof fetch)).sort()).toEqual(
      ['createRoutine', 'deactivateRoutine', 'householdToday', 'listAccess', 'listLog', 'listRoutines', 'logEntry', 'myAccess', 'removeAccess', 'revertEntry', 'setAccess', 'today', 'updateRoutine'].sort(),
    );
  });
});

describe('T2041 (4) «Próxima: …» con fecha y hora de Bogotá (REQ-CUI15-003, SC-015-016, EDGE-015-016, INV-CUI15-002)', () => {
  it('formato nuevo en America/Bogota, es-CO: hoy, mañana y día de la semana con día y mes abreviado', () => {
    expect(nextRoutineText({ title: 'Medicina', date: '2026-11-29', time: '20:00', daysAhead: 0 })).toBe('Próxima: Medicina · hoy, 29 nov, a las 20:00 (hora de Bogotá)');
    expect(nextRoutineText({ title: 'Paseo', date: '2026-11-30', time: '07:30', daysAhead: 1 })).toBe('Próxima: Paseo · mañana, 30 nov, a las 07:30 (hora de Bogotá)');
    expect(nextRoutineText({ title: 'Paseo', date: '2026-12-01', time: '07:30', daysAhead: 2 })).toMatch(/^Próxima: Paseo · martes 1 dic,? a las 07:30 \(hora de Bogotá\)$/);
    expect(nextRoutineText({ title: 'Cena', date: '2027-03-15', time: '19:05', daysAhead: 5 })).toMatch(/^Próxima: Cena · lunes 15 mar,? a las 19:05 \(hora de Bogotá\)$/);
  });
  it('el formato anterior ya no existe: sin «Próxima rutina» ni fecha numérica dd/mm', () => {
    const text = nextRoutineText({ title: 'Paseo', date: '2026-11-30', time: '17:30', daysAhead: 2 });
    expect(text).not.toContain('Próxima rutina');
    expect(text).not.toMatch(/\d{2}\/\d{2}/);
  });
  it('[EDGE-015-015] estado vacío sin rutinas en 7 días (H-D4, Neo): «Sin rutinas programadas en los próximos 7 días.»', () => {
    expect(HCARE_NO_NEXT).toBe('Sin rutinas programadas en los próximos 7 días.');
  });
  it('HouseholdCarePanel (Tipi) muestra el formato nuevo cuando no hay pendientes hoy', () => {
    const noop = (): void => undefined;
    const asyncNoop = async (): Promise<'ok'> => 'ok';
    const props = {
      householdId: '11111111-1111-4111-8111-111111111101', petCount: 1, status: 'ready', error: null, notice: null, busy: false, pending: null, actionError: null, access: {}, selected: [PET],
      onSelectPets: noop, onSeeAll: noop, filterNotice: null, history: { open: false, expanded: [], byPet: {} }, onToggleHistory: noop, onToggleSeries: noop, onRefresh: noop, onPending: noop, onLog: asyncNoop, onRevert: asyncNoop,
      today: { date: '2026-11-28', timezone: 'America/Bogota', pets: [{ petId: PET, petName: 'Atenea', criticalAllergies: null, items: [] }] },
      routines: { [PET]: { next: { title: 'Paseo', date: '2026-11-30', time: '17:30', daysAhead: 2 }, total: 1 } },
    } as HouseholdCareViewProps;
    const markup = renderToStaticMarkup(h(HouseholdCareView, props));
    expect(markup).toMatch(/Próxima: Paseo · lunes 30 nov,? a las 17:30 \(hora de Bogotá\)/);
    expect(markup).not.toContain('Próxima rutina');
  });
  it('TodaySection de la ficha: «Próxima: …» en el bloque «Hoy» cuando no hay pendientes (misma función, mismo texto)', () => {
    const NextRoutineLine = (carePanel as unknown as { NextRoutineLine: (p: { routines: readonly CareRoutineView[]; nowMs: number }) => JSX.Element }).NextRoutineLine;
    const sat10 = bogota('2026-11-28', '10:00');
    const withNext = renderToStaticMarkup(h(NextRoutineLine, { routines: [routine(1, { title: 'Paseo', timesOfDay: ['17:30'], daysOfWeek: [1] })], nowMs: sat10 }));
    expect(withNext).toMatch(/Próxima: Paseo · lunes 30 nov,? a las 17:30 \(hora de Bogotá\)/);
    const none = renderToStaticMarkup(h(NextRoutineLine, { routines: [], nowMs: sat10 }));
    expect(none).toContain(HCARE_NO_NEXT);
    const today = renderToStaticMarkup(h(NextRoutineLine, { routines: [routine(2, { title: 'Medicina', timesOfDay: ['20:00'] })], nowMs: sat10 }));
    expect(today).toContain('Próxima: Medicina · hoy, 28 nov, a las 20:00 (hora de Bogotá)');
  });
  it('[EDGE-015-014] el borde de medianoche usa Bogotá y no UTC (23:30 -05 sigue siendo el mismo día)', () => {
    const late = bogota('2026-11-28', '23:30'); // en UTC ya es domingo 29
    const next = nextCareOccurrence([routine(1, { daysOfWeek: [6], timesOfDay: ['23:45'] })], late);
    expect(next).toMatchObject({ date: '2026-11-28', daysAhead: 0 });
    expect(nextRoutineText(next!)).toBe('Próxima: Rutina 1 · hoy, 28 nov, a las 23:45 (hora de Bogotá)');
  });
});

describe('T2041 (5) estructural: una sola implementación de «próxima ocurrencia» (INV-CUI15-002)', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
    });
  const web = walk('src/presentation/web');
  const others = web.filter((f) => !f.endsWith('presentation/web/care-view.ts'));

  it('[INV-CUI15-002] nextCareOccurrence se define solo en care-view.ts', () => {
    expect(read('src/presentation/web/care-view.ts')).toMatch(/export function nextCareOccurrence\(/);
    for (const file of others) expect(read(file), file).not.toMatch(/function\s+nextCareOccurrence\b|const\s+nextCareOccurrence\b/);
  });
  it('ningún otro módulo de la presentación recorre días de la semana ni horarios de rutinas por su cuenta', () => {
    for (const file of others) {
      const text = read(file);
      expect(text, file).not.toMatch(/daysOfWeek\.includes\(/);
      expect(text, file).not.toMatch(/\bHCARE_HORIZON_DAYS\b.*for\s*\(/s);
    }
  });
  it('HouseholdCarePanel y CarePanel (TodaySection) importan nextCareOccurrence y nextRoutineText de care-view', () => {
    for (const file of ['src/presentation/web/components/HouseholdCarePanel.tsx', 'src/presentation/web/components/CarePanel.tsx']) {
      const text = read(file);
      expect(text, file).toMatch(/import\s*\{[^}]*\bnextCareOccurrence\b[^}]*\}\s*from\s*'\.\.\/care-view\.ts'/);
      expect(text, file).toMatch(/import\s*\{[^}]*\bnextRoutineText\b[^}]*\}\s*from\s*'\.\.\/care-view\.ts'/);
    }
  });
  it('INV-AUTH2-002: el Bloque D no añade temporizadores ni listeners ni cadenas de eventos de ventana en care-view ni CarePanel', () => {
    for (const file of ['src/presentation/web/care-view.ts', 'src/presentation/web/components/CarePanel.tsx']) {
      const text = read(file);
      expect(text, file).not.toMatch(/setTimeout|addEventListener/);
      expect(text, file).not.toMatch(/['"`](focus|online|pageshow|visibilitychange)['"`]/);
    }
  });
});
