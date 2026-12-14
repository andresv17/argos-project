/**
 * T1931 (014, Bloque C, `[GH:#93]`): «Modo cuidador» en manadas. Cliente `householdToday`, `nextCareOccurrence` pura (Bogotá UTC-5 fijo, horizonte de 7 días), copy final del acta de /sati,
 * `HouseholdCareView` (presentación pura, sin jsdom: `renderToStaticMarkup`), acciones con 409/429 y orden de pestañas de la Manada. Sin cambio de contrato.
 * REQ-CUI14-001..005, INV-CUI14-001, INV-CUI14-002, EDGE-014-003, EDGE-014-004, EDGE-014-005, EDGE-014-006.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CareApiError, careProblemMessage, createCareApi, type CareHouseholdTodayView, type CareOccurrenceView, type CareRoutineView, type MyCareAccessView } from '../../../src/presentation/web/care-api.ts';
import {
  HCARE_ALL_DONE,
  HCARE_LOADING,
  HCARE_NONE_TODAY,
  HCARE_NO_ACCESS,
  HCARE_NO_NEXT,
  HCARE_NO_PETS,
  HCARE_NO_ROUTINES,
  HCARE_REFRESHED,
  conflictText,
  mapLimit,
  nextCareOccurrence,
  nextRoutineText,
} from '../../../src/presentation/web/care-view.ts';
import { runCareAction } from '../../../src/presentation/web/components/CareOccurrences.tsx';
import { HouseholdCareView, type HouseholdCareViewProps } from '../../../src/presentation/web/components/HouseholdCarePanel.tsx';
import { HOUSEHOLD_TABS } from '../../../src/presentation/web/pages/HouseholdsPage.tsx';

const HOUSE = '11111111-1111-4111-8111-111111111101';
const PET_A = '44444444-4444-4444-8444-444444444401';
const PET_B = '44444444-4444-4444-8444-444444444402';
const ROUTINE_A = '55555555-5555-4555-8555-555555555501';
const ROUTINE_B = '55555555-5555-4555-8555-555555555502';
const noop = (): void => undefined;
const asyncNoop = async (): Promise<'ok'> => 'ok';
const read = (path: string): string => readFileSync(path, 'utf8');

interface Call { readonly url: string; readonly init: RequestInit }
function fakeFetch(status: number, body: unknown, calls: Call[] = [], headers: Record<string, string> = {}): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json', ...headers } });
  }) as unknown as typeof fetch;
}

describe('T1931 (1) care-api.householdToday (REQ-CUI14-002, INV-CUI14-002)', () => {
  it('GET /api/households/{id}/care/today con X-Argos-Request y sin cuerpo', async () => {
    const calls: Call[] = [];
    const body: CareHouseholdTodayView = { date: '2026-11-28', timezone: 'America/Bogota', pets: [] };
    const view = await createCareApi(fakeFetch(200, body, calls)).householdToday(HOUSE);
    expect(view).toEqual(body);
    expect([calls[0]?.url, calls[0]?.init.method, new Headers(calls[0]?.init.headers).get('x-argos-request'), calls[0]?.init.body]).toEqual([`/api/households/${HOUSE}/care/today`, 'GET', '1', undefined]);
  });
  it('404 uniforme y 429 con Retry-After llegan como CareApiError; el texto no repite datos del servidor', async () => {
    const notFound = await createCareApi(fakeFetch(404, { code: 'ERR-HOUSE-NOT-FOUND' })).householdToday(HOUSE).catch((e: unknown) => e);
    expect(notFound).toBeInstanceOf(CareApiError);
    expect([(notFound as CareApiError).code, (notFound as CareApiError).status]).toEqual(['ERR-HOUSE-NOT-FOUND', 404]);
    expect(careProblemMessage('ERR-HOUSE-NOT-FOUND')).toBe('No encontramos eso o ya no tienes acceso.');
    const limited = await createCareApi(fakeFetch(429, { code: 'ERR-RATE-LIMITED' }, [], { 'retry-after': '120' })).householdToday(HOUSE).catch((e: unknown) => e);
    expect([(limited as CareApiError).code, (limited as CareApiError).retryAfterSeconds]).toEqual(['ERR-RATE-LIMITED', 120]);
    const network = await createCareApi((async () => { throw new Error('boom'); }) as unknown as typeof fetch).householdToday(HOUSE).catch((e: unknown) => e);
    expect((network as CareApiError).code).toBe('ERR-INTERNAL-UNEXPECTED');
  });
});

const routine = (over: Partial<CareRoutineView> = {}): CareRoutineView => ({
  id: ROUTINE_A, seriesId: ROUTINE_A, kind: 'MEDICATION', title: 'Medicina de la mañana', instructions: '', doseAmount: null, doseUnit: null, timesOfDay: ['08:00'],
  daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-01-01', endDate: null, ongoing: true, active: true, effectiveTo: null, version: 1, ...over,
});
/** Instante a partir de la hora de pared de Bogotá (UTC-5 fijo). */
const bogota = (date: string, time: string): number => Date.parse(`${date}T${time}:00-05:00`);
const SAT_10 = bogota('2026-11-28', '10:00'); // sábado

describe('T1931 (2) nextCareOccurrence pura (REQ-CUI14-004, EDGE-014-004)', () => {
  it('rutina de un solo día de la semana: siguiente día con daysOfWeek (lunes = 1)', () => {
    expect(nextCareOccurrence([routine({ title: 'Paseo', timesOfDay: ['17:30'], daysOfWeek: [1] })], SAT_10)).toEqual({ title: 'Paseo', date: '2026-11-30', time: '17:30', daysAhead: 2 });
  });
  it('rutina diaria cuya hora de hoy ya pasó: mañana a su hora', () => {
    expect(nextCareOccurrence([routine()], SAT_10)).toEqual({ title: 'Medicina de la mañana', date: '2026-11-29', time: '08:00', daysAhead: 1 });
  });
  it('respeta startDate (futuro), endDate (vencida), ongoing (ignora endDate) y active', () => {
    expect(nextCareOccurrence([routine({ startDate: '2026-12-02' })], SAT_10)?.date).toBe('2026-12-02');
    expect(nextCareOccurrence([routine({ ongoing: false, endDate: '2026-11-28' })], SAT_10)).toBeNull();
    expect(nextCareOccurrence([routine({ ongoing: false, endDate: '2026-11-30' })], SAT_10)?.date).toBe('2026-11-29');
    expect(nextCareOccurrence([routine({ ongoing: true, endDate: '2026-11-28' })], SAT_10)?.date).toBe('2026-11-29');
    expect(nextCareOccurrence([routine({ active: false })], SAT_10)).toBeNull();
  });
  it('borde de medianoche de Bogotá: 23:30 -05 sigue siendo sábado 28 aunque en UTC ya sea domingo 29', () => {
    const lateSaturday = bogota('2026-11-28', '23:30');
    expect(new Date(lateSaturday).toISOString()).toBe('2026-11-29T04:30:00.000Z');
    // rutina solo de domingo: es mañana (no hoy)
    expect(nextCareOccurrence([routine({ daysOfWeek: [7] })], lateSaturday)).toMatchObject({ date: '2026-11-29', daysAhead: 1 });
    // rutina solo de sábado a las 23:45: todavía es hoy
    expect(nextCareOccurrence([routine({ daysOfWeek: [6], timesOfDay: ['23:45'] })], lateSaturday)).toMatchObject({ date: '2026-11-28', time: '23:45', daysAhead: 0 });
  });
  it('borde de medianoche de Bogotá: 00:30 -05 ya es domingo 29', () => {
    const earlySunday = bogota('2026-11-29', '00:30');
    expect(nextCareOccurrence([routine({ daysOfWeek: [7] })], earlySunday)).toMatchObject({ date: '2026-11-29', time: '08:00', daysAhead: 0 });
    expect(nextCareOccurrence([routine({ daysOfWeek: [6] })], earlySunday)).toMatchObject({ date: '2026-12-05', daysAhead: 6 });
  });
  it('frontera: una hora igual a la actual, hoy, se omite (la siguiente es la de mañana)', () => {
    expect(nextCareOccurrence([routine({ timesOfDay: ['10:00'] })], SAT_10)).toEqual({ title: 'Medicina de la mañana', date: '2026-11-29', time: '10:00', daysAhead: 1 });
    expect(nextCareOccurrence([routine({ timesOfDay: ['10:01'] })], SAT_10)).toMatchObject({ date: '2026-11-28', time: '10:01', daysAhead: 0 });
  });
  it('horizonte de 7 días inclusive y configurable; sin rutinas → null', () => {
    const weekly = routine({ daysOfWeek: [6] }); // sábado 08:00; ya pasó hoy 10:00 → sábado 5/12 es +7
    expect(nextCareOccurrence([weekly], SAT_10)).toMatchObject({ date: '2026-12-05', daysAhead: 7 });
    expect(nextCareOccurrence([weekly], SAT_10, 6)).toBeNull();
    expect(nextCareOccurrence([], SAT_10)).toBeNull();
  });
  it('con varias rutinas devuelve la primera por fecha y hora', () => {
    const early = routine({ id: ROUTINE_B, title: 'Cena', timesOfDay: ['20:00', '18:00'] });
    const late = routine({ title: 'Paseo', timesOfDay: ['19:00'], daysOfWeek: [1] });
    expect(nextCareOccurrence([late, early], SAT_10)).toMatchObject({ title: 'Cena', date: '2026-11-28', time: '18:00', daysAhead: 0 });
  });
  it('texto de «próxima rutina» (copy final de /sati) sin consejo clínico', () => {
    // 015 (T2041, REQ-CUI15-003, acta /sati Bloque D): formato nuevo «Próxima: <tipo> · <día>, <d> <mes>, a las HH:MM»; cobertura equivalente a la de 014 (mañana, día de semana, estado vacío).
    expect(nextRoutineText({ title: 'Medicina de la mañana', date: '2026-11-29', time: '08:00', daysAhead: 1 })).toBe('Próxima: Medicina de la mañana · mañana, 29 nov, a las 08:00');
    expect(nextRoutineText({ title: 'Paseo', date: '2026-11-30', time: '17:30', daysAhead: 2 })).toMatch(/^Próxima: Paseo · lunes 30 nov,? a las 17:30$/);
    expect(nextRoutineText({ title: 'Paseo', date: '2026-11-30', time: '17:30', daysAhead: 2 })).not.toMatch(/bogot/i); // REQ-CUI21-004
    expect(HCARE_NO_NEXT).toBe('Sin rutinas programadas en los próximos 7 días.');
  });
});

describe('T1931 copy final de /sati (§5)', () => {
  it('textos exactos de carga y estados vacíos, sin «sin permiso»', () => {
    expect(HCARE_LOADING).toBe('Cargando pendientes…');
    expect(HCARE_NO_PETS).toBe('Esta Manada aún no tiene mascotas. Agrega una desde Mascotas.');
    expect(HCARE_NO_ROUTINES).toBe('Las mascotas de esta Manada aún no tienen rutinas de cuidado.');
    expect(HCARE_NO_ACCESS).toBe('No hay pendientes de cuidado para ti en esta Manada hoy. Si cuidas una mascota, su propietario puede darte acceso.');
    expect(HCARE_NONE_TODAY).toBe('Sin pendientes hoy.');
    expect(HCARE_ALL_DONE).toBe('Todo al día por hoy.');
    expect(HCARE_REFRESHED).toBe('Pendientes actualizados.');
    for (const text of [HCARE_NO_PETS, HCARE_NO_ROUTINES, HCARE_NO_ACCESS]) expect(text.toLowerCase()).not.toMatch(/sin permiso|solo lectura/);
  });
  it('mapLimit respeta la concurrencia y conserva el orden', async () => {
    let active = 0;
    let peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5, 6, 7, 8, 9], 4, async (n) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active -= 1;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18]);
    expect(peak).toBeLessThanOrEqual(4);
  });
});

const occ = (over: Partial<CareOccurrenceView> = {}): CareOccurrenceView => ({
  routineId: ROUTINE_A, kind: 'MEDICATION', title: 'Antibiótico', doseAmount: 5, doseUnit: 'ML', instructions: 'Con comida', occurrenceDate: '2026-11-28', occurrenceTime: '08:00', state: 'PENDING', logEntry: null, ...over,
});
const access = (over: Partial<MyCareAccessView> = {}): MyCareAccessView => ({
  petId: PET_A, caregiver: true, level: 'BASIC_LOG', defaultedToViewOnly: false, careUntil: null, canViewRoutines: true, canLogCare: true, canManageRoutines: false, clinicalPermissionsUnchanged: true, ...over,
});
const today = (pets: CareHouseholdTodayView['pets']): CareHouseholdTodayView => ({ date: '2026-11-28', timezone: 'America/Bogota', pets });
const view = (over: Partial<HouseholdCareViewProps> = {}): string =>
  renderToStaticMarkup(
    h(HouseholdCareView, {
      householdId: HOUSE, petCount: 2, status: 'ready', today: today([]), error: null, notice: null, busy: false, pending: null, actionError: null, access: {}, routines: {}, selected: [PET_A, PET_B],
      onSelectPets: noop, onSeeAll: noop, filterNotice: null, history: { open: false, expanded: [], byPet: {} }, onToggleHistory: noop, onToggleSeries: noop, onRefresh: noop, onPending: noop, onLog: asyncNoop, onRevert: asyncNoop, ...over,
    } as HouseholdCareViewProps),
  );
const TWO_PETS = today([
  { petId: PET_B, petName: 'Zeus', criticalAllergies: null, items: [occ({ routineId: ROUTINE_B, title: 'Paseo largo', kind: 'WALK', doseAmount: null, doseUnit: null })] },
  { petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [occ()] },
]);

describe('T1931 (3) HouseholdCareView con respuestas simuladas (REQ-CUI14-001..005, INV-CUI14-001)', () => {
  it('un grupo por mascota en orden alfabético; la hora sin rótulo de zona (REQ-CUI21-004) y avisos de límites', () => {
    const markup = view({ today: TWO_PETS, access: { [PET_A]: access(), [PET_B]: access({ petId: PET_B }) } });
    expect(markup.indexOf('Atenea')).toBeGreaterThan(-1);
    expect(markup.indexOf('Atenea')).toBeLessThan(markup.indexOf('Zeus'));
    expect(markup).toContain('08:00');
    expect(markup).not.toMatch(/bogot/i); // D1 (REQ-CUI21-004): ningún rótulo de zona
    expect(markup).not.toContain('Hora de Bogotá · 2026-11-28'); // T2818: la línea «Hora de Bogotá · fecha» se quitó
    expect(markup).toContain('Las instrucciones las define el propietario');
  });
  it('BASIC_LOG ofrece registrar y omitir con la advertencia de doble toma, y conserva el id care-warn-<petId>-<key> de t1656', () => {
    const markup = view({ today: TWO_PETS, access: { [PET_A]: access(), [PET_B]: access({ petId: PET_B }) } });
    expect(markup).toContain('Marcar como hecho');
    expect(markup).toContain('Omitir');
    expect(markup).toContain('Registrar la toma no la impide: verifica en el registro antes de darla');
    expect(markup).toContain(`id="care-warn-${PET_A}-${ROUTINE_A.replace(/[^0-9a-zA-Z]/g, '')}0800"`);
  });
  it('BASIC_LOG puede deshacer su registro reciente; titular puede deshacer cualquiera', () => {
    const entry = { id: 'e1', status: 'DONE' as const, late: false, performedAt: new Date().toISOString(), performedByDisplayName: 'Ana', performedByMe: true, note: '', revertedAt: null };
    const done = today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [occ({ state: 'DONE', logEntry: entry })] }]);
    expect(view({ petCount: 1, today: done, access: { [PET_A]: access() } })).toContain('Deshacer el registro');
    expect(view({ petCount: 1, today: done, access: { [PET_A]: access({ canLogCare: false }) } })).not.toContain('Deshacer el registro');
    const foreign = { ...entry, performedByMe: false, performedAt: '2026-11-28T10:00:00.000Z' };
    const doneByOther = today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [occ({ state: 'DONE', logEntry: foreign })] }]);
    expect(view({ petCount: 1, today: doneByOther, access: { [PET_A]: access({ canManageRoutines: true }) } })).toContain('Deshacer el registro');
    expect(view({ petCount: 1, today: doneByOther, access: { [PET_A]: access() } })).not.toContain('Deshacer el registro');
  });
  it('VIEW_ONLY no ofrece ningún botón de escritura; dice «Solo ver el cuidado», nunca «solo lectura» ni «sin permiso»', () => {
    const markup = view({ petCount: 1, today: today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [occ()] }]), access: { [PET_A]: access({ level: 'VIEW_ONLY', canLogCare: false }) } });
    expect(markup).toContain('Antibiótico');
    expect(markup).toContain('Estado: Pendiente');
    expect(markup).toContain('Solo ver el cuidado');
    expect(markup).not.toMatch(/Marcar como hecho|Omitir|Deshacer/);
    expect(markup.toLowerCase()).not.toMatch(/solo lectura|sin permiso/);
  });
  it('mientras llega el acceso de la mascota, o si falló, no se ofrecen botones ni aparece alarma', () => {
    const base = { petCount: 1, today: today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [occ()] }]) };
    for (const access of [{}, { [PET_A]: 'failed' as const }]) {
      const markup = view({ ...base, access });
      expect(markup).not.toMatch(/Marcar como hecho|Omitir/);
      expect(markup).toContain('Antibiótico');
      expect(markup).not.toContain('role="alert"><p');
    }
  });
  it('filtro por mascota (017, multiselección): solo con 2 o más mascotas, con grupo «Mascotas que ver» y botón «Ver todas»; filtra grupos en cliente', () => {
    const all = view({ today: TWO_PETS });
    expect(all).toContain('<fieldset');
    expect(all).toContain('Mascotas que ver');
    expect(all).toContain('>Ver todas<');
    const onlyZeus = view({ today: TWO_PETS, selected: [PET_B] });
    expect(onlyZeus).toContain('Zeus');
    expect(onlyZeus).not.toContain('Atenea</h4>');
    const single = view({ petCount: 1, today: today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [occ()] }]) });
    expect(single).not.toContain('<fieldset');
    expect(single).toContain('Actualizar');
  });
  it('mascota sin pendientes hoy: «Sin pendientes hoy.» y la próxima rutina o el aviso de 7 días; todo hecho → «Todo al día por hoy.»', () => {
    const empty = today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [] }]);
    const withNext = view({ petCount: 1, today: empty, routines: { [PET_A]: { next: { title: 'Paseo', date: '2026-11-30', time: '17:30', daysAhead: 2 }, total: 1 } } });
    expect(withNext).toContain('Sin pendientes hoy.');
    expect(withNext).toMatch(/Próxima: Paseo · lunes 30 nov,? a las 17:30/);
    const noNext = view({ petCount: 1, today: empty, routines: { [PET_A]: { next: null, total: 1 } } });
    expect(noNext).toContain('Sin pendientes hoy.');
    expect(noNext).toContain(HCARE_NO_NEXT);
    const failedRoutines = view({ petCount: 1, today: empty, routines: { [PET_A]: 'failed' } });
    expect(failedRoutines).toContain('Sin pendientes hoy.');
    expect(failedRoutines).not.toContain(HCARE_NO_NEXT);
    const done = today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [occ({ state: 'DONE' }), occ({ state: 'SKIPPED', occurrenceTime: '12:00' })] }]);
    expect(view({ petCount: 1, today: done, access: { [PET_A]: access() } })).toContain(HCARE_ALL_DONE);
    expect(view({ petCount: 1, today: TWO_PETS, access: {} })).not.toContain(HCARE_ALL_DONE);
  });
  it('estados vacíos distintos: Tipi sin mascotas, sin acceso a ninguna (neutro) y mascotas sin rutinas', () => {
    expect(view({ petCount: 0 })).toContain(HCARE_NO_PETS);
    const noAccess = view({ petCount: 2, today: today([]) });
    expect(noAccess).toContain(HCARE_NO_ACCESS);
    expect(noAccess).not.toContain(HCARE_NO_PETS);
    const noRoutines = view({ petCount: 2, today: today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [] }]), routines: { [PET_A]: { next: null, total: 0 } } });
    expect(noRoutines).toContain(HCARE_NO_ROUTINES);
    expect(noRoutines).not.toContain(HCARE_NO_ACCESS);
  });
  it('carga y error de carga: «Cargando pendientes…» con aria-busy; error en role=alert con «Reintentar»; aviso en role=status', () => {
    expect(view({ status: 'loading', today: null })).toContain(HCARE_LOADING);
    expect(view({ status: 'loading', today: null })).toContain('aria-busy="true"');
    const failed = view({ status: 'error', today: null, error: careProblemMessage('ERR-INTERNAL-UNEXPECTED') });
    expect(failed).toContain('No pudimos completar la acción');
    expect(failed).toContain('Reintentar');
    expect(view({ notice: HCARE_REFRESHED })).toContain('role="status"');
  });
  it('no muestra correos ni datos de otros miembros', () => {
    const markup = view({ today: TWO_PETS, access: { [PET_A]: access() } });
    expect(markup).not.toMatch(/@|mailto:/);
  });
});

describe('T1931 (5) acciones: 409 de doble toma y 429 con careProblemMessage (EDGE-014-003)', () => {
  it('409: texto de conflicto con quién y cuándo, la acción se cierra', async () => {
    const existing = { performedByDisplayName: 'María', performedAt: '2026-11-28T13:30:00.000Z', status: 'DONE' as const };
    const outcome = await runCareAction(async () => { throw new CareApiError('ERR-CAR12-ALREADY-LOGGED', 409, null, existing); });
    expect(outcome).toEqual({ result: 'closed', text: conflictText(existing), notice: null });
    expect(conflictText(existing)).toBe('Ya la registró María a las 08:30 como hecha. Revisa el registro antes de darla de nuevo.');
  });
  it('429: texto con la espera; error de la acción conserva el formulario abierto', async () => {
    const limited = await runCareAction(async () => { throw new CareApiError('ERR-RATE-LIMITED', 429, null, null, 1800); });
    expect(limited).toEqual({ result: 'error', text: careProblemMessage('ERR-RATE-LIMITED', null, 1800), notice: null });
    expect(limited.text).toContain('30 min');
    const ok = await runCareAction(async () => 'Registrado como hecho.');
    expect(ok).toEqual({ result: 'ok', text: null, notice: 'Registrado como hecho.' });
    const forbidden = await runCareAction(async () => { throw new CareApiError('ERR-ACC-FORBIDDEN', 403); }, 'texto de reversión');
    expect(forbidden).toEqual({ result: 'closed', text: 'texto de reversión', notice: null });
  });
  it('la tarjeta muestra el error de la acción junto a la ocurrencia', () => {
    const markup = view({ petCount: 1, today: today([{ petId: PET_A, petName: 'Atenea', criticalAllergies: null, items: [occ()] }]), access: { [PET_A]: access() }, actionError: { key: `${ROUTINE_A}|08:00`, text: 'Ya la registró María a las 08:30 como hecha. Revisa el registro antes de darla de nuevo.' } });
    expect(markup).toContain('Ya la registró María');
  });
});

describe('T1931 (4) pestaña «Modo cuidador» de la Manada y reglas de código (INV-CUI14-002, no-unstable-default-api-prop)', () => {
  it('HOUSEHOLD_TABS: «Modo cuidador» (key cuidador) entre «Compartir» y «Álbum»; DEFAULT_TAB sigue siendo miembros', () => {
    expect(HOUSEHOLD_TABS.map((t) => t.label)).toEqual(['Resumen', 'Miembros', 'Mascotas', 'Compartir con veterinario', 'Modo cuidador', 'Álbum', 'Escena', 'Asistente IA']);
    expect(HOUSEHOLD_TABS.find((t) => t.label === 'Modo cuidador')?.key).toBe('cuidador');
    const page = read('src/presentation/web/pages/HouseholdsPage.tsx');
    expect(page).toMatch(/const DEFAULT_TAB: HouseholdTabKey = 'miembros'/);
    expect(page).toMatch(/tab === 'cuidador' \? <HouseholdCarePanel\b/);
  });
  it('el panel no usa sondeo ni create*Api() como valor por defecto; la API va en useRef/useMemo; no añade role=tabpanel', () => {
    const source = read('src/presentation/web/components/HouseholdCarePanel.tsx');
    expect(source).not.toMatch(/setInterval|setTimeout/); // EDGE-014-006: sin temporizador ni sondeo; solo carga, «Actualizar» y reingreso a la pestaña
    expect(source).not.toMatch(/=\s*create[A-Za-z0-9]*Api\s*\(/);
    expect(source).toMatch(/useRef\(createCareApi\(\)\)|useMemo\(\(\) => apiProp \?\? createCareApi\(\), \[apiProp\]\)/);
    expect(source).not.toContain('role="tabpanel"');
  });
  it('sin visibilitychange ni addEventListener en el panel: ninguna recarga por foco o visibilidad (EDGE-014-006, INV-AUTH2-002)', () => {
    const source = read('src/presentation/web/components/HouseholdCarePanel.tsx');
    expect(source).not.toMatch(/visibilitychange|addEventListener|onBecameVisible/);
    expect(read('src/presentation/web/pages/HouseholdsPage.tsx')).toMatch(/tab === 'cuidador' \? <HouseholdCarePanel key=\{id\}/); // reingresar a la pestaña monta y recarga
    expect(source).toMatch(/Actualizar|HCARE_REFRESH|const refresh = /);
  });
  it('CarePanel (ficha) reutiliza OccurrenceCard de CareOccurrences sin duplicarla', () => {
    const panel = read('src/presentation/web/components/CarePanel.tsx');
    expect(panel).toMatch(/from '\.\/CareOccurrences\.tsx'/);
    expect(panel).not.toMatch(/function OccurrenceCard/);
    expect(read('src/presentation/web/components/HouseholdCarePanel.tsx')).toMatch(/from '\.\/CareOccurrences\.tsx'/);
  });
});
