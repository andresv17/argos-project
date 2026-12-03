/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2344; `/keymaker`): respaldo `3.4.0` de ida y vuelta con `occurredTime` en los tres motores (memoria, SQLite y PostgreSQL real; este
 * ultimo se OMITE sin TEST_DATABASE_URL y entonces NO cuenta como verde local). Contrato: `contracts/schemas/backup-envelope-v34.schema.json` (`BackupEnvelopeV34`, `BackupCustomParameterRecordV34` con
 * `occurredTime` obligatoria-nullable) y `data-model.md`: la exportacion emite `3.4.0`; ida y vuelta exportar -> importar conserva la hora (con y sin hora); lectura de `3.3.0`/`3.0.0` -> `occurredTime: null`
 * SIN inventar la hora a partir de `recordedAt`/`createdAt` (`liftEnvelopeV33ToV34`); `3.4.0` con hora invalida o con categoria no SYMPTOM se rechaza sin tocar el estado; un `3.4.0` en una build previa a 017 se
 * rechaza con ERR-BACKUP-VERSION-UNSUPPORTED (hoy la build vigente ya lo hace: no se puede fijar como prueba del repo porque T2344 lo cambia; se comprueba a mano contra `git archive HEAD`, ver acta de T2341).
 * Modelo: `backup-31-roundtrip.spec.ts` (T617).
 *
 * @implements REQ-PAR17-004, EDGE-017-004, SC-017-006, AD-17-05, AD-17-06
 */
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';
import { validateBackupEnvelopeV33 } from '../../../src/generated/v31/index.ts';
import type { RepositorySet } from '../../../src/application/ports/repositories.port.ts';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { ExportBackupUseCase, ImportBackupUseCase, PreviewBackupImportUseCase } from '../../../src/application/use-cases/backup-use-cases.ts';
import { FixedClockAdapter } from '../../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { closePool, createPostgresPool, type PoolClientLike, type PoolLike } from '../../../src/infrastructure/persistence/postgres/postgres-database.ts';
import { PostgresUnitOfWork } from '../../../src/infrastructure/persistence/postgres/postgres-unit-of-work.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { ANDRES, createDeps } from '../../fixtures/application-harness.ts';
import { digestOf, failure, v3, validBackupState } from '../../fixtures/backup-harness.ts';
import { allPostgresMigrationsSql } from '../../fixtures/postgres-migrations.ts';
import { seedSqlite } from '../../fixtures/sqlite-harness.ts';
import { SpyPasswordHasher } from '../../fixtures/test-doubles.ts';

const require = createRequire(import.meta.url);
// 020 (T2801): la exportacion vigente es 3.5.0 (el 3.4.0 de 017 sigue siendo origen valido de importacion, ver t2801-zona-sintoma-casos-de-uso-020).
const { validateBackupEnvelopeV35 } = require('../../../src/generated/v42/schemas/validators.cjs') as { validateBackupEnvelopeV35: (data: unknown) => boolean };
const TEST_DATABASE_URL = process.env['TEST_DATABASE_URL'];
const REPOSITORIES_PATH = '../../../src/infrastructure/persistence/postgres/postgres-repositories.ts';
const BASELINE = allPostgresMigrationsSql();
const WITH_TIME = 'b1000000-0000-4000-8000-000000000001';
const WITHOUT_TIME = 'b1000000-0000-4000-8000-000000000002';

interface Engine {
  readonly uow: UnitOfWorkPort;
  readonly dispose: () => Promise<void>;
}
type MakeEngine = () => Promise<Engine>;

const memory: MakeEngine = async () => ({ uow: new InMemoryUnitOfWork(validBackupState()), dispose: async () => {} });
const sqlite: MakeEngine = async () => {
  const db: SqliteDatabase = openSqliteDatabase(IN_MEMORY_DATABASE);
  const uow = new SqliteUnitOfWork(db);
  await seedSqlite(uow, validBackupState());
  return { uow, dispose: async () => void (db.open && db.close()) };
};
const postgres: MakeEngine = async () => {
  const schema = `argos_t_${randomUUID().replaceAll('-', '')}`;
  const admin: PoolLike = createPostgresPool({ connectionString: TEST_DATABASE_URL ?? '', pgPoolMax: 1 });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(TEST_DATABASE_URL ?? '');
  url.searchParams.set('options', `-c search_path=${schema}`);
  const pool: PoolLike = createPostgresPool({ connectionString: url.toString(), pgPoolMax: 4 });
  await pool.query(BASELINE);
  const { createPostgresRepositories } = (await import(/* @vite-ignore */ REPOSITORIES_PATH)) as { createPostgresRepositories: (client: PoolClientLike) => RepositorySet };
  const uow = new PostgresUnitOfWork(pool, createPostgresRepositories);
  await seedSqlite(uow, validBackupState());
  return {
    uow,
    dispose: async () => {
      await closePool(pool);
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await closePool(admin);
    },
  };
};

const disposers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const dispose of disposers.splice(0)) await dispose();
});

async function open(make: MakeEngine) {
  const engine = await make();
  disposers.push(engine.dispose);
  const deps = createDeps(engine.uow, new FixedClockAdapter(), new SpyPasswordHasher());
  return { uow: engine.uow, exporter: new ExportBackupUseCase(deps), importer: new ImportBackupUseCase(deps), previewer: new PreviewBackupImportUseCase(deps) };
}

const symptom = (id: string, petId: string, extra: Record<string, unknown>) => ({
  id,
  petId,
  recordedAt: '2026-11-05',
  category: 'SYMPTOM',
  title: 'Vómito',
  description: 'Dos veces en la mañana.',
  notes: null,
  createdAt: '2026-11-05T12:00:00.000Z',
  symptomType: 'VOMIT',
  severity: 'MODERATE',
  ...extra,
});

/** Siembra en Toby un sintoma CON hora (09:30) y otro SIN hora (ausente = anterior a 017). */
async function seedSymptoms(uow: UnitOfWorkPort): Promise<string> {
  const toby = (await uow.runInTransaction((r) => r.pets.listByOwners([ANDRES]))).find((p) => p.name === 'Toby')!;
  await uow.runInTransaction(async (r) => {
    await r.records.add('customParameters', symptom(WITH_TIME, toby.id, { occurredTime: '09:30' }) as never);
    await r.records.add('customParameters', symptom(WITHOUT_TIME, toby.id, {}) as never);
  });
  return toby.id;
}

type Param = Record<string, unknown>;
const paramsOf = (envelope: unknown): Param[] => (envelope as { records: { customParameters: Param[] } }).records.customParameters;
const byId = (rows: Param[], id: string): Param | undefined => rows.find((r) => r['id'] === id);

/** Estado clinico de los parametros del usuario (sin `revision`: importar sobre un id existente la sube). */
async function parametersOf(uow: UnitOfWorkPort): Promise<Param[]> {
  return uow.runInTransaction(async (r) => {
    const rows: Param[] = [];
    for (const pet of await r.pets.listByOwners([ANDRES])) {
      for (const row of (await r.records.listForPet(pet.id)).customParameters as unknown as Param[]) {
        const { revision: _revision, ...rest } = row;
        rows.push(rest);
      }
    }
    return rows.sort((a, b) => (String(a['id']) < String(b['id']) ? -1 : 1));
  });
}

/** Un 3.3.0 valido derivado de la exportacion 3.4.0: sin `occurredTime` y con la version anterior. */
function asV33(json: string): string {
  const envelope = JSON.parse(json) as { schemaVersion: string; records: { customParameters: Param[] } };
  envelope.schemaVersion = '3.3.0';
  envelope.records.customParameters = envelope.records.customParameters.map(({ occurredTime: _t, occurredTimeZone: _z, ...rest }) => rest);
  return JSON.stringify(envelope);
}

function defineRoundTrip(make: MakeEngine) {
  it('[REQ-PAR17-004][SC-017-006] la exportacion es un sobre 3.5.0 valido (hereda occurredTime de 3.4.0): todo parametro lleva occurredTime (09:30, null sin hora, null fuera de Sintoma), sin revision ni campos de propiedad', async () => {
    const { uow, exporter } = await open(make);
    await seedSymptoms(uow);
    const { envelope, json } = await exporter.execute(ANDRES);
    expect(envelope.schemaVersion as string).toBe('3.5.0');
    expect(validateBackupEnvelopeV35(JSON.parse(json))).toBe(true);
    const rows = paramsOf(JSON.parse(json));
    expect(byId(rows, WITH_TIME)).toHaveProperty('occurredTime', '09:30');
    expect(byId(rows, WITHOUT_TIME)).toHaveProperty('occurredTime', null);
    for (const row of rows) {
      expect(row, String(row['id'])).toHaveProperty('occurredTime');
      expect('revision' in row).toBe(false);
      if (row['category'] !== 'SYMPTOM') expect(row['occurredTime']).toBeNull();
    }
  });

  it('[REQ-PAR17-004][EDGE-017-004] ida y vuelta: exportar -> importar conserva la hora, con y sin hora, y una nueva exportacion sale identica', async () => {
    const { uow, exporter, importer } = await open(make);
    await seedSymptoms(uow);
    const before = await parametersOf(uow);
    const exported = await exporter.execute(ANDRES);
    const result = await importer.execute(ANDRES, exported.json, digestOf(exported.json));
    expect([result.finalState, result.sourceSchemaVersion]).toEqual(['COMPLETED', '3.5.0']);
    const after = await parametersOf(uow);
    expect(byId(after, WITH_TIME)).toMatchObject({ occurredTime: '09:30' });
    expect(byId(after, WITHOUT_TIME)?.['occurredTime'] ?? null).toBeNull();
    expect(after).toEqual(before);
    expect((await exporter.execute(ANDRES)).json).toBe(exported.json);
  });

  it('[REQ-PAR17-004][EDGE-017-004] lectura de un 3.3.0: los registros quedan con occurredTime = null y la hora NO se inventa a partir de recordedAt ni de createdAt', async () => {
    const { uow, exporter, importer } = await open(make);
    await seedSymptoms(uow);
    const exported = await exporter.execute(ANDRES); // 3.4.0 con la hora 09:30 (precondicion de la rama roja)
    expect(byId(paramsOf(JSON.parse(exported.json)), WITH_TIME)).toHaveProperty('occurredTime', '09:30');
    const legacy = asV33(exported.json);
    expect(validateBackupEnvelopeV33(JSON.parse(legacy))).toBe(true);
    const result = await importer.execute(ANDRES, legacy, digestOf(legacy));
    expect([result.finalState, result.sourceSchemaVersion]).toEqual(['COMPLETED', '3.3.0']);
    for (const row of await parametersOf(uow)) expect(row['occurredTime'] ?? null, String(row['id'])).toBeNull();
    const reexport = JSON.parse((await exporter.execute(ANDRES)).json) as { schemaVersion: string };
    expect(reexport.schemaVersion).toBe('3.5.0'); // se vuelve a exportar siempre como 3.5.0
    for (const row of paramsOf(reexport)) expect(row, String(row['id'])).toHaveProperty('occurredTime', null);
  });

  it('[REQ-PAR17-004] un 3.0.0 antiguo (cadena de elevaciones hasta 3.4.0) tambien deja occurredTime = null en todos sus parametros', async () => {
    const { uow, exporter, importer } = await open(make);
    const payload = JSON.stringify(v3());
    const result = await importer.execute(ANDRES, payload, digestOf(payload));
    expect([result.finalState, result.sourceSchemaVersion]).toEqual(['COMPLETED', '3.0.0']);
    const rows = paramsOf(JSON.parse((await exporter.execute(ANDRES)).json));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row, String(row['id'])).toHaveProperty('occurredTime', null);
    for (const row of await parametersOf(uow)) expect(row['occurredTime'] ?? null).toBeNull();
  });

  it('[REQ-PAR17-004] la vista previa de un 3.4.0 reconoce la version y cuenta los parametros sin escribir', async () => {
    const { uow, exporter, previewer } = await open(make);
    await seedSymptoms(uow);
    const { json } = await exporter.execute(ANDRES);
    const before = JSON.stringify(await parametersOf(uow));
    const preview = await previewer.execute(ANDRES, json);
    expect(preview.sourceSchemaVersion as string).toBe('3.5.0');
    expect(preview.counts.customParameters).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(await parametersOf(uow))).toBe(before);
  });

  it('[REQ-PAR17-004][R7] un 3.4.0 con hora invalida o con hora en una categoria que no es Sintoma se rechaza (ERR-BACKUP-SCHEMA-INVALID) sin tocar nada y sin reflejar la hora', async () => {
    const { uow, exporter, importer } = await open(make);
    await seedSymptoms(uow);
    const exported = await exporter.execute(ANDRES);
    const good = JSON.stringify(JSON.parse(exported.json));
    expect((await importer.execute(ANDRES, good, digestOf(good))).sourceSchemaVersion as string, 'precondicion: el 3.5.0 valido se importa').toBe('3.5.0');
    const before = JSON.stringify(await parametersOf(uow));
    const tamper = (mutate: (rows: Param[]) => void): string => {
      const envelope = JSON.parse(exported.json) as { records: { customParameters: Param[] } };
      mutate(envelope.records.customParameters);
      return JSON.stringify(envelope);
    };
    const cases: Array<[string, string, string]> = [
      ['24:00 con Sintoma', '24:00', tamper((rows) => void (byId(rows, WITH_TIME)!['occurredTime'] = '24:00'))],
      ['9:5 con Sintoma', '9:5', tamper((rows) => void (byId(rows, WITH_TIME)!['occurredTime'] = '9:5'))],
      ['hora con categoria ALLERGY', '09:30', tamper((rows) => void Object.assign(byId(rows, WITH_TIME)!, { category: 'ALLERGY', symptomType: null, severity: null }))],
    ];
    for (const [label, value, file] of cases) {
      const error = await failure(importer.execute(ANDRES, file, digestOf(file)));
      expect(error.code, label).toBe('ERR-BACKUP-SCHEMA-INVALID');
      if (value !== '09:30') expect(JSON.stringify(error), label).not.toContain(value);
      expect(JSON.stringify(await parametersOf(uow)), label).toBe(before);
    }
  });

  it('[REQ-PAR17-004] un 3.4.0 sin la clave occurredTime en un parametro se rechaza (la clave es obligatoria-nullable en el sobre 3.4.0) y no cambia nada', async () => {
    const { uow, exporter, importer } = await open(make);
    await seedSymptoms(uow);
    const exported = await exporter.execute(ANDRES);
    expect(exported.envelope.schemaVersion as string, 'precondicion: se exporta 3.5.0').toBe('3.5.0');
    const envelope = JSON.parse(exported.json) as { records: { customParameters: Param[] } };
    delete byId(envelope.records.customParameters, WITH_TIME)!['occurredTime'];
    const file = JSON.stringify(envelope);
    const before = JSON.stringify(await parametersOf(uow));
    expect((await failure(importer.execute(ANDRES, file, digestOf(file)))).code).toBe('ERR-BACKUP-SCHEMA-INVALID');
    expect(JSON.stringify(await parametersOf(uow))).toBe(before);
  });
}

describe('T2341 respaldo 3.4.0 con hora del sintoma de ida y vuelta: memoria', () => defineRoundTrip(memory));
describe('T2341 respaldo 3.4.0 con hora del sintoma de ida y vuelta: SQLite', () => defineRoundTrip(sqlite));
describe.skipIf(!TEST_DATABASE_URL)('T2341 respaldo 3.4.0 con hora del sintoma de ida y vuelta: PostgreSQL real (requiere TEST_DATABASE_URL; se omite si no esta definida y NO cuenta como verde local)', { timeout: 60_000 }, () =>
  defineRoundTrip(postgres),
);
