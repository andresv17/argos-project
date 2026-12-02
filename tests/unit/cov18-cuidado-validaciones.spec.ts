import { afterEach, describe, expect, it } from 'vitest';
import { CreateCareLinkUseCase, LogViaCareLinkUseCase, OpenCareLinkUseCase, RevertViaCareLinkUseCase, RevokeCareLinkUseCase, SetCareLinkRoutineOptInUseCase } from '../../src/application/use-cases/care-link-use-cases.ts';
import { ANDRES, CARE_ENGINE_FACTORIES, HOUSEHOLD_ID, MARIA, MEAL, MED, NOW, PET, careCases, codeOf, type CareEngine } from '../fixtures/care-012.ts';

/**
 * Cobertura de ramas de care-routine/log/link-use-cases (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): cada entrada inválida da el 422 con su campo y las legítimas siguen funcionando.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: CareEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const BAD_UUID = 'no-es-uuid';
const OTHER_UUID = '00000000-0000-4000-8000-000000000000';
const make = async (): Promise<CareEngine> => {
  engine = await CARE_ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make('CAREGIVER');
  engine.setNow(NOW);
  return engine;
};
async function fieldOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    const e = error as { code?: string; field?: string | null };
    return `${e.code}:${e.field ?? ''}`;
  }
}
const idOf = (result: Record<string, unknown>): string => result['id'] as string;

describe('rutinas de cuidado: identificadores y versiones inválidas', () => {
  it('un identificador que no es UUID o una versión esperada inválida se rechazan sin tocar la rutina', async () => {
    const e = await make();
    const use = careCases(e.deps);
    const created = await use.createRoutine(ANDRES, PET, { ...MEAL });
    const id = idOf(created);
    expect(await codeOf(use.updateRoutine(ANDRES, PET, BAD_UUID, { expectedVersion: 1 }))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(use.updateRoutine(ANDRES, PET, OTHER_UUID, { expectedVersion: 1 }))).toBe('ERR-PET-NOT-FOUND');
    for (const expectedVersion of [undefined, 0, 1.5, 'uno', 1_000_001]) {
      expect(await fieldOf(use.updateRoutine(ANDRES, PET, id, { title: 'Otra', expectedVersion }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:expectedVersion');
    }
    expect(await codeOf(use.deactivateRoutine(ANDRES, PET, BAD_UUID, 1))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(use.updateRoutine(ANDRES, PET, id, { title: 'Cena tardía', expectedVersion: 1 }))).toBe('OK');
  });
});

describe('nivel de cuidador: validaciones', () => {
  it('rechaza nivel inválido, versión inválida y versión obsoleta; concede y reemplaza con la versión vigente', async () => {
    const e = await make();
    const use = careCases(e.deps);
    expect(await codeOf(use.setAccess(ANDRES, PET, BAD_UUID, { level: 'BASIC_LOG' }))).toBe('ERR-PET-NOT-FOUND');
    expect(await fieldOf(use.setAccess(ANDRES, PET, MARIA, { level: 'ADMIN' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:level');
    expect(await fieldOf(use.setAccess(ANDRES, PET, MARIA, { level: 'BASIC_LOG', expectedVersion: 0 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:expectedVersion');
    const first = await use.setAccess(ANDRES, PET, MARIA, { level: 'VIEW_ONLY' });
    expect(first.created).toBe(true);
    expect(await codeOf(use.setAccess(ANDRES, PET, MARIA, { level: 'BASIC_LOG', expectedVersion: 5 }))).toBe('ERR-CAR12-ROUTINE-STALE');
    const second = await use.setAccess(ANDRES, PET, MARIA, { level: 'BASIC_LOG', expectedVersion: 1 });
    expect(second.created).toBe(false);
    expect(second.access).toMatchObject({ level: 'BASIC_LOG', username: expect.any(String) });
    expect((await use.listAccess(ANDRES, PET)).items.length).toBeGreaterThan(0);
    const today = await use.householdToday(ANDRES, HOUSEHOLD_ID);
    expect(today['timezone']).toBe('America/Bogota');
  });
});

describe('registro de cuidado: validaciones y filtros', () => {
  it('cada campo inválido del registro da 422 con su nombre y el historial valida y filtra sus parámetros', async () => {
    const e = await make();
    const use = careCases(e.deps);
    const id = idOf(await use.createRoutine(ANDRES, PET, { ...MEAL }));
    const ok = { routineId: id, occurrenceDate: '2026-11-26', occurrenceTime: '09:00', status: 'DONE' };
    expect(await fieldOf(use.log(ANDRES, PET, { ...ok, routineId: BAD_UUID }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:routineId');
    expect(await fieldOf(use.log(ANDRES, PET, { ...ok, occurrenceDate: '2026-13-40' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:occurrenceDate');
    expect(await fieldOf(use.log(ANDRES, PET, { ...ok, occurrenceDate: 20261126 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:occurrenceDate');
    expect(await fieldOf(use.log(ANDRES, PET, { ...ok, occurrenceTime: '9h' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:occurrenceTime');
    expect(await fieldOf(use.log(ANDRES, PET, { ...ok, status: 'LISTO' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:status');
    expect(await fieldOf(use.log(ANDRES, PET, { ...ok, note: 7 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:note');
    expect(await fieldOf(use.log(ANDRES, PET, { ...ok, note: 'x\u0007y' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:note');
    expect(await fieldOf(use.log(ANDRES, PET, { ...ok, note: 'n'.repeat(141) }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:note');
    const first = await use.log(ANDRES, PET, { ...ok, note: 'comió todo' });
    expect(first.created).toBe(true);
    const second = await use.log(ANDRES, PET, { ...ok, occurrenceTime: '09:30', status: 'SKIPPED' });
    const entryId = (first.entry as { id: string }).id;
    const secondId = (second.entry as { id: string }).id;
    expect(await fieldOf(use.revert(ANDRES, PET, entryId, { reason: '   ' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:reason');
    expect(await codeOf(use.revert(ANDRES, PET, BAD_UUID))).toBe('ERR-PET-NOT-FOUND');
    await use.revert(ANDRES, PET, secondId, { reason: 'error de captura' });
    expect(await codeOf(use.revert(MARIA, PET, secondId))).toBe('ERR-ACC-FORBIDDEN');
    expect(await fieldOf(use.history(ANDRES, PET, { routineId: BAD_UUID }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:routineId');
    expect(await fieldOf(use.history(ANDRES, PET, { from: 'ayer' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:from');
    expect(await fieldOf(use.history(ANDRES, PET, { to: 5 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:to');
    expect(await fieldOf(use.history(ANDRES, PET, { includeReverted: 'si' as never }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:includeReverted');
    expect(await use.history(ANDRES, PET, { routineId: OTHER_UUID })).toEqual({ items: [], nextCursor: null });
    const live = await use.history(ANDRES, PET, { routineId: id, from: '2026-11-26', to: '2026-11-26' });
    expect(live.items.map((i) => i['id'])).toEqual([entryId]);
    const all = await use.history(ANDRES, PET, { includeReverted: true });
    expect(all.items.map((i) => i['id'])).toEqual([secondId, entryId]);
    expect((await use.history(ANDRES, PET, { from: '2026-11-27' })).items).toEqual([]);
  });
});

describe('enlaces de cuidado: validaciones', () => {
  it('crear exige titular, etiqueta textual y vigencia numérica; revocar y opt-in validan identificadores', async () => {
    const e = await make();
    const use = careCases(e.deps);
    const create = (actor: string, input: unknown) => new CreateCareLinkUseCase(e.deps).execute(actor, PET, input);
    expect(await codeOf(create(MARIA, { label: 'Paseador', ttlHours: 24 }))).toBe('ERR-ACC-FORBIDDEN');
    expect(await fieldOf(create(ANDRES, { label: 5, ttlHours: 24 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:label');
    expect(await fieldOf(create(ANDRES, { label: 'Paseador', ttlHours: '24' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:ttlHours');
    const link = await create(ANDRES, { label: 'Paseador', ttlHours: 24 });
    const linkId = (link.link as { linkId?: string; id?: string }).linkId ?? (link.link as { id: string }).id;
    expect(await codeOf(new RevokeCareLinkUseCase(e.deps).execute(ANDRES, PET, BAD_UUID))).toBe('ERR-PET-NOT-FOUND');
    const med = idOf(await use.createRoutine(ANDRES, PET, { ...MED }));
    const optIn = (routineId: string, input: unknown) => new SetCareLinkRoutineOptInUseCase(e.deps).execute(ANDRES, PET, routineId, input);
    expect(await codeOf(optIn(BAD_UUID, { enabled: true }))).toBe('ERR-PET-NOT-FOUND');
    expect(await fieldOf(optIn(med, { enabled: 'si' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:enabled');
    const meal = idOf(await use.createRoutine(ANDRES, PET, { ...MEAL }));
    expect(await fieldOf(optIn(meal, { enabled: true }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:routineId');
    expect(await optIn(med, { enabled: false })).toMatchObject({ routineId: med, enabled: false, enabledAt: null });
    // Registro y reversión por enlace: validaciones del cuerpo.
    const token = link.token;
    const logVia = (input: unknown) => new LogViaCareLinkUseCase(e.deps).execute(token, input);
    expect(await fieldOf(logVia({ token, routineId: BAD_UUID, date: '2026-11-26', time: '09:00' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:routineId');
    expect(await fieldOf(logVia({ token, routineId: meal, date: 'x', time: '09:00' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:date');
    expect(await fieldOf(logVia({ token, routineId: meal, date: '2026-11-26', time: 'x' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:time');
    expect(await fieldOf(logVia({ token, routineId: OTHER_UUID, date: '2026-11-26', time: '09:00' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:routineId');
    expect(await fieldOf(logVia({ token, routineId: meal, date: '2026-11-26', time: '10:15' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:time');
    const logged = await logVia({ token, routineId: meal, date: '2026-11-26', time: '09:00' });
    expect(logged.created).toBe(true);
    const revertVia = (input: unknown) => new RevertViaCareLinkUseCase(e.deps).execute(token, input);
    expect(await fieldOf(revertVia({ token, entryId: BAD_UUID }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:entryId');
    expect(await fieldOf(revertVia({ token, entryId: (logged.entry as { entryId: string }).entryId, confirmNotGiven: 'si' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:confirmNotGiven');
    expect(await codeOf(revertVia({ token, entryId: OTHER_UUID }))).toBe('ERR-ENL15-LINK-NOT-FOUND');
    await revertVia({ token, entryId: (logged.entry as { entryId: string }).entryId });
    await revertVia({ token, entryId: (logged.entry as { entryId: string }).entryId });
    expect(await new OpenCareLinkUseCase(e.deps).execute(token)).toMatchObject({ petName: 'Argos', label: 'Paseador' });
    await new RevokeCareLinkUseCase(e.deps).execute(ANDRES, PET, linkId);
    expect(await codeOf(new OpenCareLinkUseCase(e.deps).execute(token))).toBe('ERR-ENL15-LINK-NOT-FOUND');
  });
});
