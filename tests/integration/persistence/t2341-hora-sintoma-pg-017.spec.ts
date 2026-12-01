/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2344; `/keymaker`): casos de uso de la hora del sintoma sobre PostgreSQL REAL (alta con hora, PATCH omitir = conservar, PATCH `null` = borrar,
 * hora invalida y hora con categoria no SYMPTOM = 422 sin eco), con el mismo contrato que `tests/unit/records/t2341-hora-sintoma-017.spec.ts` para memoria y SQLite. Se OMITE sin TEST_DATABASE_URL: en ese caso
 * la paridad de PostgreSQL NO cuenta como verde local (CLAUDE.md §6 / entorno-y-lecciones: «La paridad PG se omite sin TEST_DATABASE_URL»). Esquema desechable por prueba (`createPostgresConcurrentEngine`).
 *
 * @implements REQ-PAR17-004, EDGE-017-004, AD-17-05, AD-17-35
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AddCustomParameterUseCase, UpdateRecordUseCase } from '../../../src/application/use-cases/record-use-cases.ts';
import { ANDRES, ARGOS } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL, type ConcurrentEngine } from '../../fixtures/concurrent-engines.ts';

const SYMPTOM = { recordedAt: '2026-11-04', category: 'SYMPTOM', title: 'Vómito', description: 'Dos veces.', symptomType: 'VOMIT', severity: 'MODERATE' };
const ALLERGY = { recordedAt: '2026-11-04', category: 'ALLERGY', title: 'Polen', description: 'Estornudos.' };
const engines: ConcurrentEngine[] = [];
afterEach(async () => {
  for (const engine of engines.splice(0)) await engine.dispose();
});

async function failureOf(promise: Promise<unknown>): Promise<{ code: string; message: string } | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    const e = error as { code?: string; message?: string };
    return { code: e.code ?? 'NO-CODE', message: e.message ?? '' };
  }
}

describe.skipIf(!TEST_DATABASE_URL)('T2341 hora del sintoma sobre PostgreSQL REAL (requiere TEST_DATABASE_URL; se omite si no esta definida y NO cuenta como verde local)', { timeout: 60_000 }, () => {
  async function setup() {
    const engine = await createPostgresConcurrentEngine();
    engines.push(engine);
    const deps = engine.depsA();
    const add = (extra: Record<string, unknown>, base: Record<string, unknown> = SYMPTOM) => new AddCustomParameterUseCase(deps).execute(ANDRES, ARGOS.id, { ...base, ...extra }) as unknown as Promise<Record<string, unknown>>;
    const update = (id: string, changes: Record<string, unknown>, revision: number) =>
      new UpdateRecordUseCase(deps).execute(ANDRES, ARGOS.id, 'custom-parameters', id, { collection: 'custom-parameters', ...changes }, revision) as unknown as Promise<Record<string, unknown>>;
    const listed = (id: string) => deps.uow.runInTransaction(async (r) => ((await r.records.listForPet(ARGOS.id)).customParameters as unknown as Array<Record<string, unknown>>).find((c) => c['id'] === id));
    return { add, update, listed };
  }

  it('[REQ-PAR17-004] alta con «09:30» y sin hora: la hora se persiste en data y vuelve en el listado; el registro sin hora vuelve con null', async () => {
    const { add, listed } = await setup();
    const withTime = await add({ occurredTime: '09:30' });
    const without = await add({ title: 'Sin hora' });
    expect(await listed(withTime['id'] as string)).toMatchObject({ occurredTime: '09:30' });
    expect(await listed(without['id'] as string)).toHaveProperty('occurredTime', null);
  });

  it('[REQ-PAR17-004] PATCH que omite la hora la conserva; PATCH con null la borra; PATCH con otra hora la reemplaza', async () => {
    const { add, update, listed } = await setup();
    const id = (await add({ occurredTime: '09:30' }))['id'] as string;
    expect(await update(id, { notes: 'Mejoró.' }, 0)).toMatchObject({ occurredTime: '09:30', revision: 1 });
    expect(await update(id, { occurredTime: '21:05' }, 1)).toMatchObject({ occurredTime: '21:05', revision: 2 });
    expect(await update(id, { occurredTime: null }, 2)).toHaveProperty('occurredTime', null);
    expect(await listed(id)).toHaveProperty('occurredTime', null);
  });

  it.each(['24:00', '9:5'])('[REQ-PAR17-004][R7] la hora invalida %j (alta y PATCH) y la hora con categoria distinta de Sintoma = 422 ERR-SCHEMA-VALIDATION-FAILED sin eco', async (time) => {
    const { add, update } = await setup();
    const id = (await add({ occurredTime: '09:30' }))['id'] as string; // precondicion: la hora valida se acepta
    for (const failure of [await failureOf(add({ occurredTime: time })), await failureOf(update(id, { occurredTime: time }, 0))]) {
      expect(failure?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
      expect(failure?.message).not.toContain(time);
    }
    const other = await failureOf(add({ occurredTime: '09:30' }, ALLERGY));
    expect(other?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(other?.message).not.toContain('09:30');
  });
});
