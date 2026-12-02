import { describe, expect, it } from 'vitest';
import { liftEnvelopeV3ToV31, liftEnvelopeV33ToV34, migrateEnvelopeV2ToV3 } from '../../src/domain/backup/backup-migration.ts';

/**
 * Cobertura de ramas de backup-migration (Feature 018, Bloque C, T2581; REQ-COV18-001, REQ-COV18-003): un respaldo antiguo sin alguna colección la migra como lista vacía y completa los campos nuevos.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
describe('migración de envolturas de respaldo', () => {
  it('2.x a 3.0.0 sin vacunas ni desparasitaciones produce listas vacías y con filas agrega categoría y campos nulos', () => {
    const empty = migrateEnvelopeV2ToV3({ schemaVersion: '2.0.0', exportedAt: '2026-01-01T00:00:00.000Z', pets: [], records: {} } as never);
    expect(empty.records).toMatchObject({ vaccinations: [], dewormings: [] });
    const filled = migrateEnvelopeV2ToV3({ schemaVersion: '2.0.0', exportedAt: '2026-01-01T00:00:00.000Z', pets: [], records: { vaccinations: [{ id: 'v1' }], dewormings: [{ id: 'd1' }] } } as never);
    expect(filled.records['vaccinations']).toEqual([{ category: 'VACCINE', veterinarianName: null, veterinarianLicense: null, id: 'v1' }]);
    expect(filled.records['dewormings']).toEqual([{ category: 'DEWORMING', batchOrClinic: null, veterinarianName: null, veterinarianLicense: null, id: 'd1' }]);
  });
  it('3.0.0 a 3.1.0 y 3.3.0 a 3.4.0 sin parámetros personalizados dan lista vacía y con filas completan sus campos', () => {
    const base = { exportedAt: '2026-01-01T00:00:00.000Z', pets: [{ id: 'p1' }] };
    expect(liftEnvelopeV3ToV31({ ...base, records: {} }).records).toMatchObject({ customParameters: [] });
    expect(liftEnvelopeV3ToV31({ ...base, records: { customParameters: [{ id: 'c1' }] } }).records['customParameters']).toEqual([{ id: 'c1', symptomType: null, severity: null }]);
    expect(liftEnvelopeV33ToV34({ ...base, records: {} }).records).toMatchObject({ customParameters: [] });
    expect(liftEnvelopeV33ToV34({ ...base, records: { customParameters: [{ id: 'c1' }, { id: 'c2', occurredTime: '08:00' }] } }).records['customParameters']).toEqual([
      { id: 'c1', occurredTime: null },
      { id: 'c2', occurredTime: '08:00' },
    ]);
  });
});
