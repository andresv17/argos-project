import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// T2705/T2709 [GOV]: contratos de 020 que NO dependen de Q20-01, compilados SOLO por el script a src/generated/v42 [NFR-020-004]. T2801: el script compila ahora tambien la zona del sintoma y el sobre 3.5.0.
const ROOT = resolve(import.meta.dirname, '../../..');
const V42 = join(ROOT, 'src/generated/v42');
const require = createRequire(import.meta.url);
type Validators = Record<string, (d: unknown) => boolean>;

describe('T2709: compilacion de contratos 020 sin Q20-01 (v42)', () => {
  it('[NFR-020-004] el compilador declara los contratos que no dependen de Q20-01 y, desde T2801, la zona del sintoma y el sobre 3.5.0', () => {
    const script = readFileSync(join(ROOT, 'scripts/compile-contracts.sh'), 'utf8');
    for (const f of ['schemas/scene-eligibility.schema.json', 'schemas/emergency-photo.schema.json', 'schemas/invite-by-email.schema.json', 'openapi/emergency-photo.openapi.yaml', 'openapi/about-photo-delete.openapi.yaml', 'openapi/country-hint.openapi.yaml', 'openapi/invite-by-email.openapi.yaml', 'errors/error-catalog.json']) {
      expect(script).toContain(`"${f}"`);
    }
    expect(script).toContain("'symptom-time-zone.schema.json', 'backup-envelope-v35.schema.json'");
    const v = require(join(V42, 'schemas/validators.cjs')) as Validators;
    expect(typeof v['validateBackupEnvelopeV35']).toBe('function');
  });

  it('[NFR-020-004] los validadores v42 exponen los esquemas nuevos y cierran los objetos', () => {
    const v = require(join(V42, 'schemas/validators.cjs')) as Validators;
    for (const name of ['validateSceneBlockedReasonV20', 'validateEmergencyCardPublicViewV20', 'validateEmergencyPhotoUrl', 'validateInviteMemberInputV20', 'validateInviteCoOwnerByEmail']) {
      expect(typeof v[name]).toBe('function');
    }
    expect(v['validateSceneBlockedReasonV20']?.('NO_PETS')).toBe(true);
    expect(v['validateSceneBlockedReasonV20']?.('OTRA_CAUSA')).toBe(false);
    expect(v['validateInviteCoOwnerByEmail']?.({ email: 'persona@example.test', extra: 1 })).toBe(false);
  });

  it('[NFR-020-004] el OpenAPI compilado incluye las cuatro operaciones nuevas y el catalogo v42 lleva ERR-SCENE-NO-PETS (409)', () => {
    const types = readFileSync(join(V42, 'api/openapi-types.ts'), 'utf8');
    for (const op of ['getEmergencyPhoto', 'deleteAboutPhoto', 'getCountryHint', 'inviteMember', 'inviteCoOwner']) expect(types).toContain(op);
    const codes = readFileSync(join(V42, 'errors/error-codes.ts'), 'utf8');
    expect(codes).toContain('"ERR-SCENE-NO-PETS"');
    expect(codes).toContain('"status": 409');
  });

  it('[NFR-020-004] el script es idempotente: recompilar no cambia src/generated/v42 y no toca v41 ni api', () => {
    const before = readFileSync(join(V42, 'schemas/types.ts'), 'utf8');
    const v41 = readFileSync(join(ROOT, 'src/generated/v41/schemas/types.ts'), 'utf8');
    const r = spawnSync('bash', ['scripts/compile-contracts.sh', '--feature', '020'], { cwd: ROOT, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(readFileSync(join(V42, 'schemas/types.ts'), 'utf8')).toBe(before);
    expect(readFileSync(join(ROOT, 'src/generated/v41/schemas/types.ts'), 'utf8')).toBe(v41);
  }, 180_000);

  it('[NFR-020-004] el compilador rechaza escribir sobre v41', () => {
    const r = spawnSync('bash', ['scripts/compile-contracts.sh', '--feature', '020', '--out', 'src/generated/v41'], { cwd: ROOT, encoding: 'utf8' });
    expect(r.status).toBe(2);
  });
});
