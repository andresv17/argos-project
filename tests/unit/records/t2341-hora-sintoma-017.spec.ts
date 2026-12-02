/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2344; `/keymaker`): hora del sintoma `occurredTime` en el DOMINIO y en los casos de uso, en memoria y SQLite (REQ-PAR17-004, EDGE-017-004,
 * AD-17-05, AD-17-06, AD-17-35). Contrato de entrada: `CreateCustomParameterInputV17` / `UpdateCustomParameterInputV17` (`contracts/schemas/symptom-time.schema.json`): `occurredTime` opcional-nullable;
 * crear: ausente = sin hora; PATCH: omitir = CONSERVA, `null` = BORRA, `HH:mm` = reemplaza; solo con categoria SYMPTOM; hora invalida o con otra categoria = 422 ERR-SCHEMA-VALIDATION-FAILED sin eco del valor (R7).
 * Fixtures sinteticos: `09:30`, `23:59`, `00:00` validos; `24:00`, `23:60`, `9:5` invalidos.
 *
 * Regla anti-falso-verde: hoy `occurredTime` ya se rechaza como propiedad desconocida (mismo 422), asi que cada prueba de RECHAZO verifica primero que la hora VALIDA con Sintoma se acepta; sin esa
 * precondicion el rechazo actual seria un verde por causa equivocada. Entradas legitimas en verde HOY: hora ausente, columnas intactas (sin DDL), resumen compartido sin hora (R8).
 *
 * @implements REQ-PAR17-004, EDGE-017-004, AD-17-05, AD-17-06, AD-17-35, INV-SIN-001
 */
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { AddCustomParameterUseCase, UpdateRecordUseCase } from '../../../src/application/use-cases/record-use-cases.ts';
import { applyRecordUpdate, validateRecordInput } from '../../../src/domain/records/record-invariants.ts';
import { sortHistoricalRecords } from '../../../src/domain/sorting/deterministic-sorter.ts';
import { buildClinicalSummary, type SummaryPetInput } from '../../../src/domain/summary/clinical-summary.ts';
import type { PetProfile } from '../../../src/domain/pet/pet-invariants.ts';
import { validateClinicalSummary } from '../../../src/generated/v33/index.ts';
import { ANDRES, ARGOS } from '../../fixtures/application-harness.ts';
import { createEngines, type Engine } from '../../fixtures/record-engines.ts';
import { upgradePet } from '../../fixtures/storage-upgrade.ts';

const TODAY = '2026-11-05';
const SYMPTOM = { recordedAt: '2026-11-04', category: 'SYMPTOM', title: 'Vómito', description: 'Dos veces.', symptomType: 'VOMIT', severity: 'MODERATE' };
const ALLERGY = { recordedAt: '2026-11-04', category: 'ALLERGY', title: 'Polen', description: 'Estornudos.' };
const create = (extra: Record<string, unknown>, base: Record<string, unknown> = SYMPTOM): unknown => validateRecordInput('customParameters', { ...base, ...extra }, '2020-05-01', TODAY, 'CANINE');
const STORED = { id: 'b1000000-0000-4000-8000-000000000001', petId: ARGOS.id, notes: null, createdAt: '2026-11-04T10:00:00.000Z', revision: 0, ...SYMPTOM };

interface Failure {
  readonly code: string;
  readonly field: string | null;
  readonly message: string;
}
function failureOf(work: () => unknown): Failure | null {
  try {
    work();
    return null;
  } catch (error) {
    const e = error as { code?: string; field?: string | null; message?: string };
    return { code: e.code ?? 'NO-CODE', field: e.field ?? null, message: e.message ?? '' };
  }
}
async function failureOfAsync(promise: Promise<unknown>): Promise<Failure | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    const e = error as { code?: string; field?: string | null; message?: string };
    return { code: e.code ?? 'NO-CODE', field: e.field ?? null, message: e.message ?? '' };
  }
}

describe('T2341 dominio: entrada de alta con occurredTime (CreateCustomParameterInputV17, AD-17-35)', () => {
  it.each(['09:30', '23:59', '00:00'])('[REQ-PAR17-004] un sintoma con la hora valida %s se acepta (HH:mm de 24 h, hora de pared del hogar)', (time) => {
    expect(create({ occurredTime: time })).toMatchObject({ category: 'SYMPTOM', occurredTime: time });
  });

  it('[REQ-PAR17-004][EDGE-017-004] hora AUSENTE con Sintoma es valida (sin hora = solo fecha): la entrada de hoy no cambia — entrada legitima en verde', () => {
    expect(create({})).toEqual(SYMPTOM);
  });

  it('[REQ-PAR17-004] hora null explicita con Sintoma es valida (occurredTime opcional-nullable)', () => {
    expect(create({ occurredTime: null })).toMatchObject({ occurredTime: null });
  });

  it.each(['24:00', '23:60', '9:5', '09:30:00', '9:30', '', ' 09:30', '0930', '12:5a'])('[REQ-PAR17-004][R7] la hora invalida %j con Sintoma = 422 ERR-SCHEMA-VALIDATION-FAILED, campo occurredTime y sin reflejar el valor', (time) => {
    expect(create({ occurredTime: '09:30' }), 'precondicion: la hora valida se acepta').toMatchObject({ occurredTime: '09:30' });
    const failure = failureOf(() => create({ occurredTime: time }));
    expect(failure?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(failure?.field).toBe('occurredTime');
    if (time.trim() !== '') expect(failure?.message).not.toContain(time);
  });

  it('[REQ-PAR17-004] una hora que no es texto (numero, booleano, objeto) se rechaza sin eco', () => {
    expect(create({ occurredTime: '09:30' })).toMatchObject({ occurredTime: '09:30' });
    for (const value of [930, true, { h: 9 }, ['09:30']]) {
      const failure = failureOf(() => create({ occurredTime: value }));
      expect(failure?.code, JSON.stringify(value)).toBe('ERR-SCHEMA-VALIDATION-FAILED');
      expect(failure?.field).toBe('occurredTime');
    }
  });

  it('[REQ-PAR17-004] con categoria distinta de Sintoma, la hora debe ser null o ausente: «09:30» = 422 sin eco; null y ausente se aceptan', () => {
    expect(create({ occurredTime: '09:30' }), 'precondicion: Sintoma con hora').toMatchObject({ occurredTime: '09:30' });
    for (const category of ['DIET_CHANGE', 'ALLERGY', 'SURGERY', 'BEHAVIOR', 'OTHER']) {
      const base = { ...ALLERGY, category };
      expect(create({ occurredTime: null }, base), `${category} con null`).toMatchObject({ category, occurredTime: null });
      expect(create({}, base), `${category} sin hora`).toMatchObject({ category });
      const failure = failureOf(() => create({ occurredTime: '09:30' }, base));
      expect(failure?.code, category).toBe('ERR-SCHEMA-VALIDATION-FAILED');
      expect(failure?.message, category).not.toContain('09:30');
    }
  });
});

describe('T2341 dominio: edicion PATCH con occurredTime (UpdateCustomParameterInputV17): omitir conserva, null borra', () => {
  const stored = { ...STORED, occurredTime: '09:30' };
  const patch = (changes: Record<string, unknown>, existing: Record<string, unknown> = stored): Record<string, unknown> =>
    applyRecordUpdate('customParameters', existing as never, { collection: 'custom-parameters', ...changes }, '2020-05-01', TODAY, 'CANINE') as unknown as Record<string, unknown>;

  it('[REQ-PAR17-004] PATCH que omite la hora la CONSERVA (cambia solo las notas)', () => {
    expect(patch({ notes: 'Mejoró por la tarde.' })).toMatchObject({ occurredTime: '09:30', notes: 'Mejoró por la tarde.' });
  });

  it('[REQ-PAR17-004] PATCH con null la BORRA (queda null, no se omite ni se conserva la anterior)', () => {
    const result = patch({ occurredTime: null });
    expect(result).toHaveProperty('occurredTime', null);
    expect(result['occurredTime']).toBeNull();
  });

  it('[REQ-PAR17-004] PATCH con «10:15» la REEMPLAZA y «23:59»/«00:00» son validos', () => {
    expect(patch({ occurredTime: '10:15' })['occurredTime']).toBe('10:15');
    expect(patch({ occurredTime: '23:59' })['occurredTime']).toBe('23:59');
    expect(patch({ occurredTime: '00:00' })['occurredTime']).toBe('00:00');
  });

  it('[REQ-PAR17-004][EDGE-017-004] un registro previo sin hora se edita sin inventarla: omitir deja null; poner una hora la agrega', () => {
    const previous = { ...STORED }; // sin la clave (guardado antes de 017)
    expect(patch({ notes: 'x' }, previous)['occurredTime'] ?? null).toBeNull();
    expect(patch({ occurredTime: '08:05' }, previous)['occurredTime']).toBe('08:05');
  });

  it.each(['24:00', '23:60', '9:5', '12:5a'])('[REQ-PAR17-004][R7] PATCH con la hora invalida %j = 422 ERR-SCHEMA-VALIDATION-FAILED sin eco', (time) => {
    expect(patch({ occurredTime: '10:15' })['occurredTime'], 'precondicion: PATCH con hora valida').toBe('10:15');
    const failure = failureOf(() => patch({ occurredTime: time }));
    expect(failure?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(failure?.message).not.toContain(time);
  });

  it('[REQ-PAR17-004] con la categoria omitida se valida contra la PERSISTIDA: una hora sobre una Alergia = 422 sin eco; null sobre una Alergia es valido', () => {
    expect(patch({ occurredTime: '10:15' })['occurredTime'], 'precondicion: sobre un Sintoma se acepta').toBe('10:15');
    const allergy = { ...STORED, ...ALLERGY, symptomType: null, severity: null, occurredTime: null };
    const failure = failureOf(() => patch({ occurredTime: '09:30' }, allergy));
    expect(failure?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(failure?.message).not.toContain('09:30');
    expect(patch({ occurredTime: null }, allergy)['occurredTime']).toBeNull();
  });
});

describe('T2341 dominio: orden de listado con hora (fecha desc., hora desc., sin hora al final de su dia)', () => {
  const rec = (id: string, recordedAt: string, occurredTime: string | null | undefined, createdAt: string) => ({ id, recordedAt, createdAt, ...(occurredTime === undefined ? {} : { occurredTime }) });

  it('[REQ-PAR17-004] el mismo dia ordena por hora descendente y los sin hora (null o ausente) al final, aunque se hayan creado despues', () => {
    const rows = [
      rec('c', '2026-11-05', null, '2026-11-05T20:00:00.000Z'),
      rec('a', '2026-11-05', '09:30', '2026-11-05T18:00:00.000Z'),
      rec('d', '2026-11-05', undefined, '2026-11-05T19:00:00.000Z'),
      rec('b', '2026-11-05', '23:59', '2026-11-05T08:00:00.000Z'),
    ];
    expect(sortHistoricalRecords(rows).map((r) => r.id)).toEqual(['b', 'a', 'c', 'd']); // sin hora (c null, d ausente): createdAt desc (INV-SORT-001): c 20:00 antes que d 19:00
  });

  it('[REQ-PAR17-004] la fecha manda sobre la hora: un dia posterior con 00:00 va antes que un dia anterior con 23:59; empate total = createdAt desc y luego id asc', () => {
    const rows = [
      rec('x', '2026-11-04', '23:59', '2026-11-04T23:59:00.000Z'),
      rec('y', '2026-11-05', '00:00', '2026-11-05T00:01:00.000Z'),
      rec('t2', '2026-11-05', '00:00', '2026-11-05T00:01:00.000Z'),
      rec('t1', '2026-11-05', '00:00', '2026-11-05T00:01:00.000Z'),
    ];
    expect(sortHistoricalRecords(rows).map((r) => r.id)).toEqual(['t1', 't2', 'y', 'x']);
  });

  it('[REQ-PAR17-004] sin ninguna hora el orden es el de siempre (INV-SORT-001: fecha desc., createdAt desc., id asc) — entrada legitima en verde', () => {
    const rows = [
      rec('a', '2026-11-04', undefined, '2026-11-04T10:00:00.000Z'),
      rec('b', '2026-11-05', undefined, '2026-11-05T10:00:00.000Z'),
      rec('c', '2026-11-05', null, '2026-11-05T11:00:00.000Z'),
    ];
    expect(sortHistoricalRecords(rows).map((r) => r.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('T2341 resumen compartido y enlaces publicos NO exponen la hora (R8, AD-17-06)', () => {
  const empty = { weights: [], bodyMeasurements: [], vaccinations: [], dewormings: [], medicalVisits: [], customParameters: [] };
  const pet = { ...upgradePet(ARGOS), lifeStatus: 'ALIVE', deceasedAt: null } as PetProfile;

  it('[AD-17-06][R8] el resumen clinico de una mascota con un sintoma con hora no contiene occurredTime ni la hora, y sigue siendo valido contra su contrato — entrada legitima en verde (guarda de regresion para T2344)', () => {
    const records = { ...empty, customParameters: [{ ...STORED, occurredTime: '09:30' }] } as unknown as SummaryPetInput['records'];
    const summary = buildClinicalSummary('PET', [{ pet, records, files: [] }], '2026-11-05T12:00:00.000Z', { includeMicrochip: false, includeClinicalFiles: false });
    const text = JSON.stringify(summary);
    expect(text).toContain('Vómito'); // el sintoma si viaja
    expect(text).not.toContain('occurredTime');
    expect(text).not.toContain('09:30');
    expect(validateClinicalSummary(summary)).toBe(true);
  });
});

describe('T2341 sin DDL ni columna nueva: la hora vive en `data` (AD-17-05)', () => {
  it('[AD-17-05] ninguna migracion de SQLite ni de PostgreSQL nombra occurredTime/occurred_time — entrada legitima en verde', () => {
    for (const dir of ['src/infrastructure/persistence/sqlite/migrations', 'src/infrastructure/persistence/postgres/migrations']) {
      for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql'))) {
        expect(readFileSync(`${dir}/${name}`, 'utf8'), `${dir}/${name}`).not.toMatch(/occurred[_ ]?time/i);
      }
    }
  });
});

const open: Engine[] = [];
afterEach(() => open.splice(0).forEach((e) => e.close()));
const WEIGHT_PET = ARGOS.id;

describe.each(['memoria', 'SQLite'] as const)('T2341 casos de uso con occurredTime (%s)', (name) => {
  const engineOf = async (): Promise<Engine> => {
    const list = await createEngines(null);
    open.push(...list);
    return list.find((e) => e.name === name)!;
  };
  const add = (engine: Engine, extra: Record<string, unknown>, base: Record<string, unknown> = SYMPTOM) => new AddCustomParameterUseCase(engine.deps).execute(ANDRES, WEIGHT_PET, { ...base, ...extra }) as unknown as Promise<Record<string, unknown>>;
  const update = (engine: Engine, id: string, changes: Record<string, unknown>, revision: number) =>
    new UpdateRecordUseCase(engine.deps).execute(ANDRES, WEIGHT_PET, 'custom-parameters', id, { collection: 'custom-parameters', ...changes }, revision) as unknown as Promise<Record<string, unknown>>;
  const listed = async (engine: Engine, id: string): Promise<Record<string, unknown> | undefined> =>
    engine.deps.uow.runInTransaction(async (r) => ((await r.records.listForPet(WEIGHT_PET)).customParameters as unknown as Array<Record<string, unknown>>).find((c) => c['id'] === id));

  it('[REQ-PAR17-004] alta con «09:30»: la respuesta y el listado traen la hora; el registro nace con revision 0 y una fila de auditoria CREATE', async () => {
    const engine = await engineOf();
    const created = await add(engine, { occurredTime: '09:30' });
    expect(created).toMatchObject({ category: 'SYMPTOM', occurredTime: '09:30', revision: 0 });
    expect(await listed(engine, created['id'] as string)).toMatchObject({ occurredTime: '09:30' });
    expect((await engine.audit(created['id'] as string)).map((r) => r.mutationType)).toEqual(['CREATE']);
  });

  it('[REQ-PAR17-004][EDGE-017-004] alta sin hora: occurredTime = null en la respuesta y en el listado (lectura tolerante: ausente = null, sin inventar la hora de recordedAt)', async () => {
    const engine = await engineOf();
    const created = await add(engine, {});
    expect(created).toHaveProperty('occurredTime', null);
    expect(await listed(engine, created['id'] as string)).toHaveProperty('occurredTime', null);
    const allergy = await add(engine, {}, ALLERGY);
    expect(allergy).toHaveProperty('occurredTime', null); // las otras categorias tambien la exponen en null
  });

  it('[REQ-PAR17-004] los parametros guardados antes de 017 (canonicos del arnes) se leen con occurredTime = null', async () => {
    const engine = await engineOf();
    const rows = await engine.deps.uow.runInTransaction(async (r) => (await r.records.listForPet(WEIGHT_PET)).customParameters as unknown as Array<Record<string, unknown>>);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row, String(row['id'])).toHaveProperty('occurredTime', null);
  });

  it.each(['24:00', '23:60', '9:5'])('[REQ-PAR17-004][R7] alta con la hora invalida %j: 422 ERR-SCHEMA-VALIDATION-FAILED, sin eco, sin escritura ni auditoria', async (time) => {
    const engine = await engineOf();
    await add(engine, { occurredTime: '09:30' }); // precondicion: la hora valida se acepta
    const before = engine.snapshot();
    const failure = await failureOfAsync(add(engine, { occurredTime: time }));
    expect(failure?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(failure?.field).toBe('occurredTime');
    expect(failure?.message).not.toContain(time);
    expect(engine.snapshot()).toBe(before);
  });

  it('[REQ-PAR17-004] alta con hora y categoria distinta de Sintoma: 422 sin eco y sin cambios', async () => {
    const engine = await engineOf();
    await add(engine, { occurredTime: '09:30' }); // precondicion
    const before = engine.snapshot();
    const failure = await failureOfAsync(add(engine, { occurredTime: '09:30' }, ALLERGY));
    expect(failure?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(failure?.message).not.toContain('09:30');
    expect(engine.snapshot()).toBe(before);
  });

  it('[REQ-PAR17-004] PATCH que omite la hora la conserva (revision +1, una fila UPDATE con hashes distintos); PATCH con null la borra (revision +1)', async () => {
    const engine = await engineOf();
    const created = await add(engine, { occurredTime: '09:30' });
    const id = created['id'] as string;
    const kept = await update(engine, id, { notes: 'Mejoró.' }, 0);
    expect(kept).toMatchObject({ occurredTime: '09:30', notes: 'Mejoró.', revision: 1 });
    const cleared = await update(engine, id, { occurredTime: null }, 1);
    expect(cleared).toHaveProperty('occurredTime', null);
    expect(cleared).toMatchObject({ revision: 2, notes: 'Mejoró.' });
    expect(await listed(engine, id)).toHaveProperty('occurredTime', null);
    const rows = (await engine.audit(id)).filter((r) => r.mutationType === 'UPDATE');
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row.newStateHash).not.toBe(row.previousStateHash);
  });

  it('[REQ-PAR17-004] PATCH con otra hora la reemplaza; con la MISMA hora no hay cambio efectivo: sin escritura, sin auditoria y sin revision nueva (REQ-BOR-003)', async () => {
    const engine = await engineOf();
    const id = (await add(engine, { occurredTime: '09:30' }))['id'] as string;
    expect(await update(engine, id, { occurredTime: '21:05' }, 0)).toMatchObject({ occurredTime: '21:05', revision: 1 });
    const before = engine.snapshot();
    const same = await update(engine, id, { occurredTime: '21:05' }, 1);
    expect(same).toMatchObject({ occurredTime: '21:05', revision: 1 });
    expect(engine.snapshot()).toBe(before);
    expect((await engine.audit(id)).filter((r) => r.mutationType === 'UPDATE')).toHaveLength(1);
  });

  it.each(['24:00', '9:5'])('[REQ-PAR17-004][R7] PATCH con la hora invalida %j: 422 sin eco y sin cambios', async (time) => {
    const engine = await engineOf();
    const id = (await add(engine, { occurredTime: '09:30' }))['id'] as string;
    expect(await update(engine, id, { occurredTime: '10:00' }, 0), 'precondicion: PATCH con hora valida').toMatchObject({ occurredTime: '10:00' });
    const before = engine.snapshot();
    const failure = await failureOfAsync(update(engine, id, { occurredTime: time }, 1));
    expect(failure?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(failure?.message).not.toContain(time);
    expect(engine.snapshot()).toBe(before);
  });

  it('[REQ-PAR17-004] PATCH con hora sobre un registro de otra categoria (categoria persistida): 422 sin eco y sin cambios', async () => {
    const engine = await engineOf();
    const symptomId = (await add(engine, { occurredTime: '09:30' }))['id'] as string;
    expect(await update(engine, symptomId, { occurredTime: '10:00' }, 0), 'precondicion: sobre un Sintoma se acepta').toMatchObject({ occurredTime: '10:00' });
    const allergyId = (await add(engine, {}, ALLERGY))['id'] as string;
    const before = engine.snapshot();
    const failure = await failureOfAsync(update(engine, allergyId, { occurredTime: '09:30' }, 0));
    expect(failure?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(failure?.message).not.toContain('09:30');
    expect(engine.snapshot()).toBe(before);
  });

  it('[REQ-PAR17-004] el listado de la mascota ordena por fecha desc., hora desc. y sin hora al final de su dia (mismo dia creados en orden contrario)', async () => {
    const engine = await engineOf();
    const morning = (await add(engine, { occurredTime: '09:30', title: 'Mañana' }))['id'];
    const none = (await add(engine, { title: 'Sin hora' }))['id'];
    const night = (await add(engine, { occurredTime: '23:59', title: 'Noche' }))['id'];
    const rows = await engine.deps.uow.runInTransaction(async (r) => (await r.records.listForPet(WEIGHT_PET)).customParameters as unknown as Array<Record<string, unknown>>);
    const sameDay = rows.filter((r) => [morning, none, night].includes(r['id'])).map((r) => r['id']);
    expect(sameDay).toEqual([night, morning, none]);
  });
});

describe('T2341 SQLite: la hora vive en `data` sin columna nueva (AD-17-05)', () => {
  it('[AD-17-05] la fila guarda occurredTime dentro de data (serializacion del motor) y la tabla no gana columnas', async () => {
    const engines = await createEngines(null);
    open.push(...engines);
    const sqlite = engines.find((e) => e.name === 'SQLite')!;
    const created = (await new AddCustomParameterUseCase(sqlite.deps).execute(ANDRES, ARGOS.id, { ...SYMPTOM, occurredTime: '09:30' })) as unknown as { id: string };
    const dump = sqlite.snapshot();
    expect(dump).toContain(created.id);
    expect(dump).toMatch(/occurredTime\\?"?:\\?"?09:30/);
    expect(dump).not.toMatch(/occurred_time/i); // sin columna propia
  });
});
