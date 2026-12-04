/**
 * T2801 (020, Bloque D; REQ-LOC20-002, EDGE-020-004, NFR-020-003): `occurredTimeZone` cableada a los casos de uso de síntomas (alta y edición) en memoria y SQLite; 422 sin reflejar el valor;
 * lectura tolerante (registro sin zona); respaldo 3.5.0 de ida y vuelta (importa 3.4.0 y anteriores). PostgreSQL comparte el mismo codificador (`encodeRecord`) y la misma validación.
 *
 * @implements REQ-LOC20-002, EDGE-020-004, NFR-020-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { ExportBackupUseCase, ImportBackupUseCase } from '../../../src/application/use-cases/backup-use-cases.ts';
import { AddCustomParameterUseCase, UpdateRecordUseCase } from '../../../src/application/use-cases/record-use-cases.ts';
import { validateBackupEnvelopeV35 } from '../../../src/generated/v42/index.ts';
import { FixedClockAdapter } from '../../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { ANDRES, createDeps } from '../../fixtures/application-harness.ts';
import { digestOf, validBackupState } from '../../fixtures/backup-harness.ts';
import { seedSqlite } from '../../fixtures/sqlite-harness.ts';
import { SpyPasswordHasher } from '../../fixtures/test-doubles.ts';

interface Engine {
  readonly uow: UnitOfWorkPort;
  readonly dispose: () => void;
}
const memory = async (): Promise<Engine> => ({ uow: new InMemoryUnitOfWork(validBackupState()), dispose: () => {} });
const sqlite = async (): Promise<Engine> => {
  const db: SqliteDatabase = openSqliteDatabase(IN_MEMORY_DATABASE);
  const uow = new SqliteUnitOfWork(db);
  await seedSqlite(uow, validBackupState());
  return { uow, dispose: () => void (db.open && db.close()) };
};
const disposers: Array<() => void> = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
});

async function open(make: () => Promise<Engine>) {
  const engine = await make();
  disposers.push(engine.dispose);
  const deps = createDeps(engine.uow, new FixedClockAdapter(), new SpyPasswordHasher());
  const pet = (await engine.uow.runInTransaction((r) => r.pets.listByOwners([ANDRES]))).find((p) => p.name === 'Toby')!;
  return { uow: engine.uow, petId: pet.id, add: new AddCustomParameterUseCase(deps), update: new UpdateRecordUseCase(deps), exporter: new ExportBackupUseCase(deps), importer: new ImportBackupUseCase(deps) };
}

const symptom = (extra: Record<string, unknown>) => ({ recordedAt: '2026-11-05', category: 'SYMPTOM', title: 'Vómito', description: 'Dos veces.', symptomType: 'VOMIT', severity: 'MODERATE', occurredTime: '09:30', ...extra });

function defineSuite(name: string, make: () => Promise<Engine>) {
  describe(`T2801 zona del síntoma (${name})`, () => {
    it('alta con zona IANA válida la guarda; sin zona queda sin zona (lectura tolerante); null explícito vale como sin zona', async () => {
      const { add, petId } = await open(make);
      const withZone = (await add.execute(ANDRES, petId, symptom({ occurredTimeZone: 'America/Mexico_City' }))) as unknown as Record<string, unknown>;
      const without = (await add.execute(ANDRES, petId, symptom({}))) as unknown as Record<string, unknown>;
      const nulled = (await add.execute(ANDRES, petId, symptom({ occurredTimeZone: null }))) as unknown as Record<string, unknown>;
      expect([withZone['occurredTimeZone'], without['occurredTimeZone'] ?? null, nulled['occurredTimeZone'] ?? null]).toEqual(['America/Mexico_City', null, null]);
    });

    it('zona desconocida, mal formada o en un registro que no es SYMPTOM: 422 ERR-SCHEMA-VALIDATION-FAILED sin reflejar el valor', async () => {
      const { add, petId } = await open(make);
      const cases: Array<Record<string, unknown>> = [
        symptom({ occurredTimeZone: 'Mars/Olympus' }),
        symptom({ occurredTimeZone: '../etc/passwd' }),
        symptom({ occurredTimeZone: 7 }),
        { recordedAt: '2026-11-05', category: 'OTHER', title: 'Nota', description: 'Algo', symptomType: null, severity: null, occurredTimeZone: 'America/Bogota' },
      ];
      for (const input of cases) {
        const error = (await add.execute(ANDRES, petId, input).then(
          () => null,
          (e: unknown) => e as { code?: string; message?: string; field?: string },
        ))!;
        expect(error.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
        expect(error.field).toBe('occurredTimeZone');
        expect(JSON.stringify(error)).not.toContain('Mars');
        expect(JSON.stringify(error)).not.toContain('passwd');
        expect(String(error.message)).not.toContain('Olympus');
      }
    });

    it('edición: cambiar la zona, conservarla al editar otro campo y borrarla con null; una zona inválida es 422 y no cambia el registro', async () => {
      const { add, update, petId } = await open(make);
      const created = (await add.execute(ANDRES, petId, symptom({ occurredTimeZone: 'Europe/Madrid' }))) as unknown as { id: string; revision?: number };
      const patch = (changes: Record<string, unknown>, revision: number) => update.execute(ANDRES, petId, 'custom-parameters', created.id, { collection: 'custom-parameters', ...changes }, revision);
      const changed = (await patch({ occurredTimeZone: 'Asia/Tokyo' }, 0)) as unknown as Record<string, unknown>;
      const kept = (await patch({ title: 'Vómito x2' }, 1)) as unknown as Record<string, unknown>;
      expect([changed['occurredTimeZone'], kept['occurredTimeZone'], kept['title']]).toEqual(['Asia/Tokyo', 'Asia/Tokyo', 'Vómito x2']);
      const bad = await patch({ occurredTimeZone: 'No/Existe' }, 2).then(
        () => null,
        (e: unknown) => e as { code?: string },
      );
      expect(bad?.code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
      const cleared = (await patch({ occurredTimeZone: null }, 2)) as unknown as Record<string, unknown>;
      expect(cleared['occurredTimeZone'] ?? null).toBeNull();
    });

    it('respaldo 3.5.0 de ida y vuelta: la zona sale en el sobre (null sin zona), se reimporta igual y la reexportación es idéntica; un 3.4.0 se sigue leyendo', async () => {
      const { uow, add, petId, exporter, importer } = await open(make);
      const withZone = (await add.execute(ANDRES, petId, symptom({ occurredTimeZone: 'America/Argentina/Buenos_Aires' }))) as unknown as { id: string };
      const withoutZone = (await add.execute(ANDRES, petId, symptom({}))) as unknown as { id: string };
      const exported = await exporter.execute(ANDRES);
      const parsed = JSON.parse(exported.json) as { schemaVersion: string; records: { customParameters: Array<Record<string, unknown>> } };
      expect(parsed.schemaVersion).toBe('3.5.0');
      expect(validateBackupEnvelopeV35(parsed)).toBe(true);
      const row = (id: string) => parsed.records.customParameters.find((r) => r['id'] === id)!;
      expect([row(withZone.id)['occurredTimeZone'], row(withoutZone.id)['occurredTimeZone']]).toEqual(['America/Argentina/Buenos_Aires', null]);
      for (const r of parsed.records.customParameters) expect(r).toHaveProperty('occurredTimeZone');
      const result = await importer.execute(ANDRES, exported.json, digestOf(exported.json));
      expect([result.finalState, result.sourceSchemaVersion]).toEqual(['COMPLETED', '3.5.0']);
      expect((await exporter.execute(ANDRES)).json).toBe(exported.json);
      const stored = await uow.runInTransaction(async (r) => (await r.records.listForPet(petId)).customParameters as unknown as Array<Record<string, unknown>>);
      expect(stored.find((r) => r['id'] === withZone.id)?.['occurredTimeZone']).toBe('America/Argentina/Buenos_Aires');
      // 3.4.0 derivado: sin zona y con la versión anterior.
      const asV34 = JSON.stringify({ ...parsed, schemaVersion: '3.4.0', records: { ...parsed.records, customParameters: parsed.records.customParameters.map(({ occurredTimeZone: _z, ...rest }) => rest) } });
      const old = await importer.execute(ANDRES, asV34, digestOf(asV34));
      expect([old.finalState, old.sourceSchemaVersion]).toEqual(['COMPLETED', '3.4.0']);
    });

    it('un respaldo 3.5.0 con zona inválida o en un registro no SYMPTOM se rechaza sin tocar el estado', async () => {
      const { uow, add, petId, exporter, importer } = await open(make);
      await add.execute(ANDRES, petId, symptom({ occurredTimeZone: 'Europe/Madrid' }));
      const exported = JSON.parse((await exporter.execute(ANDRES)).json) as { records: { customParameters: Array<Record<string, unknown>> } };
      const before = JSON.stringify(await uow.runInTransaction((r) => r.records.listForPet(petId)));
      const tamper = (edit: (rows: Array<Record<string, unknown>>) => void): string => {
        const copy = structuredClone(exported);
        edit(copy.records.customParameters);
        return JSON.stringify(copy);
      };
      const badZone = tamper((rows) => void (rows.find((r) => r['occurredTimeZone'] === 'Europe/Madrid')!['occurredTimeZone'] = 'Mars/Olympus'));
      const wrongCategory = tamper((rows) => {
        const first = rows.find((r) => r['category'] !== 'SYMPTOM');
        if (first !== undefined) first['occurredTimeZone'] = 'Europe/Madrid';
      });
      for (const payload of [badZone, wrongCategory]) {
        const outcome = await importer.execute(ANDRES, payload, digestOf(payload)).then(
          (r) => r.finalState,
          () => 'REJECTED',
        );
        expect(outcome).not.toBe('COMPLETED');
      }
      expect(JSON.stringify(await uow.runInTransaction((r) => r.records.listForPet(petId)))).toBe(before);
    });
  });
}

defineSuite('memoria', memory);
defineSuite('SQLite', sqlite);
