import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// T2319 [GOV]: contratos propios de 017 (C: households-pets, D: symptom-time + backup-envelope-v34) compilados SOLO por el script
// [REQ-MPT17-003, REQ-PAR17-004, INV-MPT17-001, SC-017-011, EDGE-017-004].
const ROOT = resolve(import.meta.dirname, '../../..');
const V41 = join(ROOT, 'src/generated/v41');
const require = createRequire(import.meta.url);
type Validators = { validateOccurredTime: (d: unknown) => boolean; validateBackupEnvelopeV34: (d: unknown) => boolean };

describe('T2319: compilacion de contratos propios 017 (v41)', () => {
  it('[SC-017-011] el compilador declara los tres contratos propios y los validadores v41 los exponen', () => {
    const script = readFileSync(join(ROOT, 'scripts/compile-contracts.sh'), 'utf8');
    for (const f of ['openapi/households-pets.openapi.yaml', 'schemas/symptom-time.schema.json', 'schemas/backup-envelope-v34.schema.json']) {
      expect(script).toContain(`"${f}"`);
    }
    const v = require(join(V41, 'schemas/validators.cjs')) as Validators;
    expect(typeof v.validateOccurredTime).toBe('function');
    expect(typeof v.validateBackupEnvelopeV34).toBe('function');
    expect(v.validateOccurredTime('08:30')).toBe(true);
    expect(v.validateOccurredTime(null)).toBe(true);
    expect(v.validateOccurredTime('24:00')).toBe(false);
    expect(v.validateOccurredTime('7:5')).toBe(false);
  });

  it('el sobre 3.4.0 rechaza campos extra y version distinta; acepta el vacio valido', () => {
    const v = require(join(V41, 'schemas/validators.cjs')) as Validators;
    const empty = { weights: [], bodyMeasurements: [], vaccinations: [], dewormings: [], medicalVisits: [], customParameters: [] };
    const ok = { schemaVersion: '3.4.0', exportedAt: '2026-12-01T10:00:00.000Z', pets: [], records: empty };
    expect(v.validateBackupEnvelopeV34(ok)).toBe(true);
    expect(v.validateBackupEnvelopeV34({ ...ok, extra: 1 })).toBe(false);
    expect(v.validateBackupEnvelopeV34({ ...ok, schemaVersion: '3.3.0' })).toBe(false);
  });

  it('el OpenAPI compilado incluye createHousehold con petIds y assignPetsToHousehold, y HouseholdView resuelto desde 004', () => {
    const types = readFileSync(join(V41, 'api/openapi-types.ts'), 'utf8');
    expect(existsSync(join(V41, 'api/client.ts'))).toBe(true);
    expect(types).toContain('assignPetsToHousehold');
    expect(types).toContain('CreateHouseholdWithPetsInput');
    expect(types).toContain('HouseholdView');
    expect(types).toContain('/admin/scene-limits');
  });

  it('el script es idempotente: recompilar no cambia src/generated/v41', () => {
    const before = readFileSync(join(V41, 'schemas/types.ts'), 'utf8');
    const r = spawnSync('bash', ['scripts/compile-contracts.sh', '--feature', '017'], { cwd: ROOT, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(readFileSync(join(V41, 'schemas/types.ts'), 'utf8')).toBe(before);
  }, 180_000);
});
