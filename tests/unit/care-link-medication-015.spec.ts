import { describe, expect, it } from 'vitest';
import {
  CARE_LINK_LEVEL,
  assertLinkCanLog,
  assertLinkRevertMedication,
  checkMedicationRoutineForLink,
  linkCan,
  nextVersionOptIn,
} from '../../src/domain/care/care-link-medication.ts';

/**
 * T2052 (Feature 015, Bloque E, GH #90; PRUEBAS ROJAS hasta T2054; `/keymaker`): dominio puro de medicación por enlace `src/domain/care/care-link-medication.ts`.
 * Fallan hoy porque el módulo no existe. Firma SUPUESTA por este archivo; `now` por parámetro (sin reloj). Día civil en America/Bogota (UTC-5).
 * Reloj: jueves 2026-11-26 10:00 Bogotá = 15:00Z. Umbrales de 012 (CANINE_FELINE): MG/MCG 500, ML 20, TABLET 4, DROP 10 (se leen de la spec, no de contratos 0.4.0).
 * Los 422 del catálogo heredado se reconocen por `code`; el `status` de ERR-CAR12-ROUTINE-STALE se deja fuera (ver acta: el catálogo dice 409, la spec 422).
 *
 * @implements REQ-ENL15-003, REQ-ENL15-006, INV-ENL15-011, MAG-E-01, MAG-E-02, MAG-E-03, MAG-E-04
 */
const NOW = '2026-11-26T15:00:00.000Z';
const passes = (action: () => unknown): boolean => {
  action();
  return true;
};
const codeOf = (action: () => unknown): { code: string; status: number } => {
  try {
    action();
  } catch (error) {
    const e = error as { name?: string; code?: unknown; status?: unknown };
    if (e.name === 'DomainError' && typeof e.code === 'string' && typeof e.status === 'number') return { code: e.code, status: e.status };
    throw error;
  }
  throw new Error('no lanzó ningún DomainError');
};
const routine = (extra: Record<string, unknown> = {}) => ({
  id: 'r1',
  kind: 'MEDICATION',
  doseAmount: 250,
  doseUnit: 'MG',
  effectiveFrom: '2026-10-01',
  endDate: null,
  supersedesRoutineId: null,
  versionCreatedAt: '2026-10-01T15:00:00.000Z',
  ...extra,
});
const check = (r: ReturnType<typeof routine>, optedIn: boolean) => checkMedicationRoutineForLink({ routine: r, optedIn, now: NOW, speciesGroup: 'CANINE_FELINE' });

describe('MAG-E-01: opt-in por rutina, apagado por defecto', () => {
  it('[INV-ENL15-011] sin opt-in una MEDICATION no es elegible', () => {
    expect(check(routine(), false)).toEqual({ eligible: false, reason: 'NOT_OPTED_IN' });
  });
  it('NOT_OPTED_IN solo aparece cuando la rutina sería elegible: sin opt-in manda el motivo real (D3 = A)', () => {
    expect(check(routine({ effectiveFrom: '2026-12-05' }), false)).toEqual({ eligible: false, reason: 'FUTURE_EFFECTIVE' });
    expect(check(routine({ endDate: '2026-11-01' }), false)).toEqual({ eligible: false, reason: 'EXPIRED' });
  });
  it('con opt-in y sin exclusiones es elegible', () => {
    expect(check(routine(), true)).toEqual({ eligible: true });
  });
  it('MEAL, WALK y OTHER siguen visibles sin opt-in', () => {
    for (const kind of ['MEAL', 'WALK', 'OTHER']) expect(check(routine({ kind, doseAmount: null, doseUnit: null }), false)).toEqual({ eligible: true });
  });
  it('una versión nueva nace deshabilitada aunque la anterior tuviera opt-in', () => {
    expect(nextVersionOptIn(true)).toBe(false);
    expect(nextVersionOptIn(false)).toBe(false);
  });
});

describe('MAG-E-01: exclusiones clínicas aunque haya opt-in (REQ-ENL15-006)', () => {
  it('versión nueva con menos de 14 días queda fuera; a los 14 días vuelve', () => {
    const fresh = routine({ supersedesRoutineId: 'r0', versionCreatedAt: '2026-11-13T15:00:01.000Z' });
    expect(check(fresh, true)).toEqual({ eligible: false, reason: 'RECENT_VERSION' });
    const old = routine({ supersedesRoutineId: 'r0', versionCreatedAt: '2026-11-12T15:00:00.000Z' });
    expect(check(old, true)).toEqual({ eligible: true });
  });
  it('una rutina original (sin supersedes) creada hoy no cuenta como versión nueva', () => {
    expect(check(routine({ versionCreatedAt: '2026-11-26T14:00:00.000Z' }), true)).toEqual({ eligible: true });
  });
  it('effective_from posterior a hoy (Bogotá) queda fuera; hoy mismo entra', () => {
    expect(check(routine({ effectiveFrom: '2026-11-27' }), true)).toEqual({ eligible: false, reason: 'FUTURE_EFFECTIVE' });
    expect(check(routine({ effectiveFrom: '2026-11-26' }), true)).toEqual({ eligible: true });
  });
  it('día civil con reloj inyectado: 23:30 Bogotá del 26 sigue siendo 2026-11-26', () => {
    expect(checkMedicationRoutineForLink({ routine: routine({ effectiveFrom: '2026-11-27' }), optedIn: true, now: '2026-11-27T04:30:00.000Z', speciesGroup: 'CANINE_FELINE' })).toEqual({ eligible: false, reason: 'FUTURE_EFFECTIVE' });
  });
  it.each([
    ['MG', 500.001],
    ['MCG', 501],
    ['ML', 20.5],
    ['TABLET', 4.25],
    ['DROP', 11],
  ])('dosis %s = %s sobre el umbral de 012 queda fuera', (doseUnit, doseAmount) => {
    expect(check(routine({ doseUnit, doseAmount }), true)).toEqual({ eligible: false, reason: 'DOSE_ABOVE_THRESHOLD' });
  });
  it.each([
    ['MG', 500],
    ['ML', 20],
    ['TABLET', 4],
    ['DROP', 10],
  ])('dosis %s = %s (igual al umbral) sigue elegible', (doseUnit, doseAmount) => {
    expect(check(routine({ doseUnit, doseAmount }), true)).toEqual({ eligible: true });
  });
  it('rutina vencida (endDate pasado) queda fuera; endDate hoy aún vale', () => {
    expect(check(routine({ endDate: '2026-11-25' }), true)).toEqual({ eligible: false, reason: 'EXPIRED' });
    expect(check(routine({ endDate: '2026-11-26' }), true)).toEqual({ eligible: true });
  });
});

describe('MAG-E-02: nunca SKIPPED ni late = 1 en MEDICATION; sin escribir fila', () => {
  const base = { kind: 'MEDICATION', status: 'DONE', late: false, eligible: true } as const;
  it('DONE dentro de ventana normal pasa', () => {
    expect(passes(() => assertLinkCanLog({ ...base }))).toBe(true);
  });
  it('[INV-ENL15-011] SKIPPED en MEDICATION: 422 ERR-CAR12-OUT-OF-WINDOW', () => {
    expect(codeOf(() => assertLinkCanLog({ ...base, status: 'SKIPPED' }))).toEqual({ code: 'ERR-CAR12-OUT-OF-WINDOW', status: 422 });
  });
  it('late = 1 en MEDICATION: 422 ERR-CAR12-OUT-OF-WINDOW', () => {
    expect(codeOf(() => assertLinkCanLog({ ...base, late: true }))).toEqual({ code: 'ERR-CAR12-OUT-OF-WINDOW', status: 422 });
  });
  it('rutina MEDICATION no habilitada o no elegible: ERR-CAR12-ROUTINE-STALE', () => {
    expect(codeOf(() => assertLinkCanLog({ ...base, eligible: false })).code).toBe('ERR-CAR12-ROUTINE-STALE');
  });
  it('late = 1 en una rutina no MEDICATION no se rechaza por esta regla', () => {
    expect(passes(() => assertLinkCanLog({ kind: 'MEAL', status: 'DONE', late: true, eligible: true }))).toBe(true);
  });
});

describe('MAG-E-04: el enlace nunca supera BASIC_LOG', () => {
  it('el nivel del enlace es BASIC_LOG', () => {
    expect(CARE_LINK_LEVEL).toBe('BASIC_LOG');
  });
  it('[REQ-ENL15-006] capacidades: solo registrar DONE; nada de rutinas, SKIPPED, QR ni crear enlaces', () => {
    expect(linkCan('LOG_DONE')).toBe(true);
    for (const action of ['LOG_SKIPPED', 'CREATE_ROUTINE', 'EDIT_ROUTINE', 'DEACTIVATE_ROUTINE', 'REVERT_OTHERS_ENTRY', 'READ_CLINICAL', 'USE_VET_LINK', 'CREATE_LINK'] as const) {
      expect(linkCan(action), action).toBe(false);
    }
  });
  it('no supera a un cuidador con cuenta BASIC_LOG (canLogCare sí; canManageRoutines no)', () => {
    expect(linkCan('LOG_DONE')).toBe(true);
    expect(linkCan('EDIT_ROUTINE')).toBe(false);
    expect(linkCan('CREATE_ROUTINE')).toBe(false);
  });
});

describe('MAG-E-03: deshacer DONE de MEDICATION por enlace exige confirmNotGiven', () => {
  const entry = { kind: 'MEDICATION', performedByLinkId: 'L1', performedAt: '2026-11-26T14:55:00.000Z' };
  it('sin confirmNotGiven: 422 ERR-SCHEMA-VALIDATION-FAILED', () => {
    expect(codeOf(() => assertLinkRevertMedication({ linkId: 'L1', entry, now: NOW }))).toEqual({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422 });
    expect(codeOf(() => assertLinkRevertMedication({ linkId: 'L1', entry, now: NOW, confirmNotGiven: false }))).toEqual({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422 });
  });
  it('con confirmNotGiven = true pasa', () => {
    expect(passes(() => assertLinkRevertMedication({ linkId: 'L1', entry, now: NOW, confirmNotGiven: true }))).toBe(true);
  });
  it('otra categoría (MEAL) no exige la confirmación', () => {
    expect(passes(() => assertLinkRevertMedication({ linkId: 'L1', entry: { ...entry, kind: 'MEAL' }, now: NOW }))).toBe(true);
  });
});
