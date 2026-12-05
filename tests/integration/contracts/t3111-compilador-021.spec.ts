import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// T3111 [GOV]: la rama --feature 021 de scripts/compile-contracts.sh compila a <out>/v43, rechaza destinos ajenos y no escribe en src/generated.
const ROOT = resolve(import.meta.dirname, '../../..');
const run = (...args: string[]) => spawnSync('bash', ['scripts/compile-contracts.sh', '--feature', '021', ...args], { cwd: ROOT, encoding: 'utf8' });
const generatedStatus = () => spawnSync('git', ['status', '--short', 'src/generated'], { cwd: ROOT, encoding: 'utf8' }).stdout;

describe('T3111: compilador de contratos 021 (v43)', () => {
  let out = '';
  let statusBefore = '';
  let compile = { status: -1 as number | null, stdout: '', stderr: '' };

  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'argos-contracts-021-'));
    statusBefore = generatedStatus();
    compile = run('--out', out);
  }, 240_000);

  afterAll(() => {
    if (out) rmSync(out, { recursive: true, force: true });
  });

  it('[NFR-021-005] compila la rama 021 a un directorio temporal con exit 0 y genera v43', () => {
    expect(compile.status, compile.stderr).toBe(0);
    expect(existsSync(join(out, 'v43/errors/error-codes.ts'))).toBe(true);
  });

  it('[NFR-021-005] el catalogo generado incluye ERR-ADM21-PASSWORD-CHANGE-REQUIRED y ERR-PRF21-AVATAR-FOCUS-INVALID', () => {
    const codes = readFileSync(join(out, 'v43/errors/error-codes.ts'), 'utf8');
    expect(codes).toContain('"ERR-ADM21-PASSWORD-CHANGE-REQUIRED"');
    expect(codes).toContain('"ERR-PRF21-AVATAR-FOCUS-INVALID"');
  });

  it.each(['src/generated/api', 'src/generated/errors', 'src/generated/v42'])('[NFR-021-005] rechaza --out %s con exit 2', (target) => {
    const r = run('--out', target);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('La 021 no puede escribir');
  });

  it('[NFR-021-005] no escribe en src/generated (git status vacio y sin v43)', () => {
    expect(generatedStatus()).toBe(statusBefore);
    expect(generatedStatus().trim()).toBe('');
    expect(existsSync(join(ROOT, 'src/generated/v43'))).toBe(false);
  });
});
