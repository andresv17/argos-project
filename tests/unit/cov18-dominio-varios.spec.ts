import { describe, expect, it } from 'vitest';
import { deriveCriticalAllergiesChange, deriveLastChange, selectContactPhones } from '../../src/domain/emergency/emergency-card-rules.ts';
import { parseAssignPetsInput } from '../../src/domain/households/household-pet-ids.ts';
import { selectInvitees } from '../../src/domain/households/invitee-search.ts';
import { canonicalMediaName } from '../../src/domain/media/media-names.ts';
import { paramsWithoutActorName, validateNotificationDraft, type NotificationDraft } from '../../src/domain/notifications/notification-policy.ts';
import { assertExpectedVersion, planRoutineUpdate, validateCareRoutine, type CareRoutineRow } from '../../src/domain/care/care-routine.ts';
import { checkMedicationRoutineForLink } from '../../src/domain/care/care-link-medication.ts';

/**
 * Cobertura de ramas de dominio (Feature 018, Bloque C, T2581; REQ-COV18-001, REQ-COV18-003): una rama concreta por prueba y un resultado observable.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
const UUID = '11111111-1111-4111-8111-111111111111';
const failureOf = (fn: () => unknown): { code: string; field: string | null | undefined } => {
  try {
    fn();
  } catch (error) {
    const e = error as { code: string; field?: string | null };
    return { code: e.code, field: e.field };
  }
  return { code: 'OK', field: null };
};

describe('emergency-card-rules: orden de contactos y último cambio', () => {
  it('desempata por antigüedad y luego por identificador de usuario ascendente', () => {
    const c = (userId: string, joinedAt: string, phone: string, isPrincipal = false) => ({ userId, joinedAt, phone, isPrincipal });
    expect(selectContactPhones([c('b', '2026-01-02', '3', false), c('a', '2026-01-01', '2', false), c('c', '2026-01-02', '4', false)])).toEqual(['2', '3']);
    expect(selectContactPhones([c('z', '2026-01-01', '9', false), c('a', '2026-01-01', '8', false)])).toEqual(['8', '9']);
  });
  it('ante dos eventos con la misma marca de tiempo gana el último y el actor ausente nunca es «yo»', () => {
    const now = '2026-11-26T10:00:00.000Z';
    const at = '2026-11-20T10:00:00.000Z';
    const events = [
      { type: 'EMERGENCY_CARD_ACTIVATED', actorUserId: 'otro', occurredAt: at },
      { type: 'EMERGENCY_CARD_DEACTIVATED', actorUserId: null, occurredAt: at },
    ];
    expect(deriveLastChange(events, 'yo', now)).toEqual({ kind: 'DEACTIVATED', at, byMe: false });
    expect(deriveCriticalAllergiesChange([{ type: 'PET_CRITICAL_ALLERGIES_UPDATED', actorUserId: 'yo', occurredAt: at }], 'yo', now)).toEqual({ at, byMe: true });
    expect(deriveLastChange([{ type: 'EMERGENCY_CARD_ACTIVATED', actorUserId: 'yo', occurredAt: '2026-01-01T00:00:00.000Z' }], 'yo', now)).toBeNull();
  });
});

describe('households: entradas de asignación y búsqueda', () => {
  it('AssignPetsInput rechaza lo que no es un objeto, claves extra y petIds ausente', () => {
    expect(failureOf(() => parseAssignPetsInput('x'))).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', field: null });
    expect(failureOf(() => parseAssignPetsInput([UUID]))).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', field: null });
    expect(failureOf(() => parseAssignPetsInput({ petIds: [UUID], otra: 1 }))).toMatchObject({ field: 'otra' });
    expect(failureOf(() => parseAssignPetsInput({}))).toMatchObject({ field: 'petIds' });
    expect(parseAssignPetsInput({ petIds: [UUID] })).toEqual([UUID]);
  });
  it('selectInvitees ordena sin distinguir mayúsculas y excluye a los indicados', () => {
    expect(selectInvitees(['beto', 'Ana', 'carla', 'Beto'], ['CARLA'], 5)).toEqual(['Ana', 'beto', 'Beto']);
  });
});

describe('media-names: nombre canónico', () => {
  it('un nombre solo de puntos o espacios cae al nombre por defecto con la extensión canónica', () => {
    expect(canonicalMediaName('....', 'image/png')).toBe('archivo.png');
    expect(canonicalMediaName('.png', 'image/png')).toBe('archivo.png');
    expect(canonicalMediaName('foto.final.jpg', 'image/png')).toBe('foto.final.png');
  });
});

describe('notification-policy: rechazos de coherencia', () => {
  const draft = (over: Partial<NotificationDraft>): NotificationDraft => ({
    type: 'CO_OWNER_INVITE_RECEIVED',
    recipientClass: 'MEMBER',
    target: { kind: 'SOLICITUDES', ref: null },
    petId: null,
    householdId: null,
    sourceId: null,
    params: {},
    dedupeKey: 'k1',
    ...over,
  });
  it('tipo desconocido, mascota sin petId y hogar sin household_id se rechazan con su motivo', () => {
    expect(validateNotificationDraft(draft({ type: 'NO_EXISTE' as never }))).toEqual({ ok: false, reason: 'UNKNOWN_TYPE' });
    expect(validateNotificationDraft(draft({ target: { kind: 'PET', ref: UUID } }))).toEqual({ ok: false, reason: 'PET_COHERENCE' });
    expect(validateNotificationDraft(draft({ target: { kind: 'HOUSEHOLD', ref: UUID } }))).toEqual({ ok: false, reason: 'PET_COHERENCE' });
    expect(validateNotificationDraft(draft({ target: { kind: 'HOUSEHOLD', ref: UUID }, householdId: UUID })).ok).toBe(true);
  });
  it('paramsWithoutActorName sustituye la etiqueta y, si no cabe, la omite', () => {
    expect(paramsWithoutActorName({ petName: 'Luna' }, 'x')).toBeNull();
    expect(paramsWithoutActorName({ petName: 'Luna', actorLabel: 'Ana' }, 'Alguien')).toEqual({ petName: 'Luna', actorLabel: 'Alguien' });
    expect(paramsWithoutActorName({ petName: 'Luna', actorLabel: 'Ana' }, 'x'.repeat(5000))).toEqual({ petName: 'Luna' });
  });
});

describe('care-routine: validación y planes de edición', () => {
  const base = { kind: 'MEAL', title: 'Cena', timesOfDay: ['08:00'], daysOfWeek: [1], startDate: '2026-01-01' };
  it('valida fechas y bandera ongoing con el campo exacto del error', () => {
    expect(failureOf(() => validateCareRoutine({ ...base, startDate: '2026-13-01' }, 'CANINE_FELINE')).field).toBe('startDate');
    expect(failureOf(() => validateCareRoutine({ ...base, endDate: 'mañana' }, 'CANINE_FELINE')).field).toBe('endDate');
    expect(failureOf(() => validateCareRoutine({ ...base, ongoing: 'si' }, 'CANINE_FELINE')).field).toBe('ongoing');
  });
  const row = (): CareRoutineRow => ({ ...validateCareRoutine(base, 'CANINE_FELINE'), id: 'r1', petId: 'p1', active: true, version: 1, effectiveFrom: '2026-01-01T00:00:00.000Z', effectiveTo: null, supersedesRoutineId: null } as unknown as CareRoutineRow);
  it('planRoutineUpdate: una fecha de fin en el parche apaga ongoing; ongoing=true borra la fecha de fin', () => {
    const withEnd = planRoutineUpdate(row(), { endDate: '2026-02-01' }, '2026-01-05T00:00:00.000Z', 'CANINE_FELINE', 'n1');
    expect(withEnd.versioned).toBe(false);
    expect(withEnd.next).toMatchObject({ endDate: '2026-02-01', ongoing: false, version: 2 });
    const ongoing = planRoutineUpdate({ ...row(), endDate: '2026-02-01' }, { ongoing: true }, '2026-01-05T00:00:00.000Z', 'CANINE_FELINE', 'n2');
    expect(ongoing.next).toMatchObject({ endDate: null, ongoing: true });
  });
  it('assertExpectedVersion rechaza filas inactivas, sustituidas o de otra versión', () => {
    expect(failureOf(() => assertExpectedVersion({ version: 2, active: true, effectiveTo: null }, 1)).code).toBe('ERR-CAR12-ROUTINE-STALE');
    expect(failureOf(() => assertExpectedVersion({ version: 1, active: true, effectiveTo: null }, 1)).code).toBe('OK');
  });
});

describe('care-link-medication: dosis sin unidad', () => {
  it('una rutina de medicación sin unidad de dosis no tiene umbral y sigue la elegibilidad por opt-in', () => {
    const routine = { kind: 'MEDICATION', doseAmount: null, doseUnit: null, effectiveFrom: '2026-01-01', endDate: null, supersedesRoutineId: null, versionCreatedAt: '2026-01-01T00:00:00.000Z' };
    const input = { routine, now: '2026-11-26T10:00:00.000Z', speciesGroup: 'CANINE_FELINE' as const };
    expect(checkMedicationRoutineForLink({ ...input, optedIn: true })).toEqual({ eligible: true });
    expect(checkMedicationRoutineForLink({ ...input, optedIn: false })).toEqual({ eligible: false, reason: 'NOT_OPTED_IN' });
  });
});
