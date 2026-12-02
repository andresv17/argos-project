/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2344; `/keymaker`): la hora del sintoma `occurredTime` en el repositorio de PostgreSQL SIN DDL ni columna nueva (AD-17-05), con el doble del cliente
 * (sin base real; la paridad con PostgreSQL REAL va en `t2341-respaldo-340-hora-017.spec.ts` bajo TEST_DATABASE_URL y NO cuenta como verde local si esa variable no esta definida): el INSERT/UPDATE de
 * `custom_parameters` conserva EXACTAMENTE las columnas (id, pet_id, data, revision) y la hora viaja dentro del JSONB `data`; `listForPet` lee filas con y sin hora (ausente = anterior a 017) y la comprobacion
 * de columnas de `encodeRecord`/`decode` queda intacta (una fila cuyo `pet_id` no coincide con `data` sigue siendo dato corrupto).
 * Entradas legitimas en verde HOY: la sentencia fija de listado y el rechazo de una fila corrupta.
 *
 * @implements REQ-PAR17-004, EDGE-017-004, AD-17-05, REQ-PG-002, INV-ARCH-004
 */
import { describe, expect, it } from 'vitest';
import type { MedicalRecordRepositoryPort } from '../../../src/application/ports/repositories.port.ts';
import type { RecordOf } from '../../../src/domain/records/record-invariants.ts';
import { ARGOS } from '../../fixtures/application-harness.ts';
import { expectParametrized, fakeClient, type Reply } from '../../fixtures/pg-fake-client.ts';

const MODULE_PATH = '../../../src/infrastructure/persistence/postgres/postgres-repositories.ts';
const load = async () => (await import(/* @vite-ignore */ MODULE_PATH)) as { createPostgresRepositoriesPart2(client: unknown): { records: MedicalRecordRepositoryPort } };
async function repos(...replies: Reply[]) {
  const client = fakeClient(...replies);
  const { createPostgresRepositoriesPart2 } = await load();
  return { client, r: createPostgresRepositoriesPart2(client) };
}
const SYMPTOM = {
  id: 'b1000000-0000-4000-8000-000000000001',
  petId: ARGOS.id,
  recordedAt: '2026-11-05',
  category: 'SYMPTOM',
  title: 'Vómito',
  description: 'Dos veces.',
  notes: null,
  createdAt: '2026-11-05T12:00:00.000Z',
  symptomType: 'VOMIT',
  severity: 'MODERATE',
};
const withTime = { ...SYMPTOM, occurredTime: '09:30' };
const COLS = 'SELECT id, pet_id, data, revision FROM custom_parameters WHERE pet_id = $1';

describe('T2341 PostgreSQL (doble del cliente): occurredTime dentro de data, sin columna nueva (AD-17-05)', () => {
  it('[REQ-PAR17-004][AD-17-05] add de un sintoma con hora: el INSERT de custom_parameters es el de siempre (id, pet_id, data, revision) y data (JSONB) lleva occurredTime «09:30»', async () => {
    const { client, r } = await repos({ rowCount: 1 });
    await r.records.add('customParameters', withTime as unknown as RecordOf<'customParameters'>);
    const call = client.calls[0]!;
    expect(call.sql).toBe('INSERT INTO custom_parameters (id, pet_id, data, revision) VALUES ($1, $2, $3::jsonb, $4)');
    expect(call.values.filter((_, i) => i !== 2)).toEqual([withTime.id, withTime.petId, 0]);
    expect(JSON.parse(call.values[2] as string)).toEqual({ ...withTime });
    expectParametrized(client.calls);
  });

  it('[REQ-PAR17-004][AD-17-05] replace (PATCH con otra hora y con null): el UPDATE es el de siempre y la hora nueva o null viaja en data', async () => {
    for (const next of ['21:05', null] as const) {
      const { client, r } = await repos({ rowCount: 1 });
      await r.records.replace('customParameters', { ...withTime, occurredTime: next, revision: 1 } as unknown as RecordOf<'customParameters'>);
      const call = client.calls[0]!;
      expect(call.sql).toBe('UPDATE custom_parameters SET data = $1::jsonb, revision = $2 WHERE id = $3 AND pet_id = $4');
      expect(JSON.parse(call.values[0] as string)).toMatchObject({ occurredTime: next });
      expect(call.values.slice(1)).toEqual([1, withTime.id, withTime.petId]);
    }
  });

  it('[REQ-PAR17-004] add rechaza una hora invalida sin emitir SQL (el almacenamiento no guarda lo que el contrato rechaza)', async () => {
    const valid = await repos({ rowCount: 1 });
    await valid.r.records.add('customParameters', withTime as unknown as RecordOf<'customParameters'>);
    expect(valid.client.calls.length, 'precondicion: la hora valida si emite el INSERT').toBe(1);
    for (const occurredTime of ['24:00', '9:5']) {
      const bad = await repos();
      await expect(bad.r.records.add('customParameters', { ...SYMPTOM, occurredTime } as unknown as RecordOf<'customParameters'>)).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
      expect(bad.client.calls).toEqual([]);
    }
  });

  it('[REQ-PAR17-004][EDGE-017-004] listForPet lee filas con hora y filas anteriores a 017 (sin la clave): ambas se leen y el registro previo queda con occurredTime null, sin inventar la hora', async () => {
    const empty: Reply = { rows: [] };
    const replies: Reply[] = [empty, empty, empty, empty, empty, { rows: [{ id: withTime.id, pet_id: withTime.petId, data: withTime, revision: 0 }, { id: 'b1000000-0000-4000-8000-000000000002', pet_id: withTime.petId, data: { ...SYMPTOM, id: 'b1000000-0000-4000-8000-000000000002' }, revision: 0 }] }];
    const { r } = await repos(...replies);
    const rows = (await r.records.listForPet(ARGOS.id)).customParameters as unknown as Array<Record<string, unknown>>;
    expect(rows.map((x) => x['occurredTime'] ?? null)).toEqual(['09:30', null]);
  });

  it('[AD-17-05] la sentencia de listado de custom_parameters no cambia y una fila con pet_id distinto de data sigue siendo dato corrupto — entrada legitima en verde', async () => {
    const empty: Reply = { rows: [] };
    const ok = await repos(empty, empty, empty, empty, empty, empty);
    await ok.r.records.listForPet(ARGOS.id);
    expect(ok.client.calls.map((c) => c.sql)).toContain(COLS);
    const corrupt = await repos(empty, empty, empty, empty, empty, { rows: [{ id: SYMPTOM.id, pet_id: 'otra', data: SYMPTOM, revision: 0 }] });
    await expect(corrupt.r.records.listForPet(ARGOS.id)).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });
});
