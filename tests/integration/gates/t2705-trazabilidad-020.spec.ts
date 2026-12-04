import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// T2705 [GOV]: soporte --feature 020 en verify-traceability.sh [NFR-020-001].
const ROOT = resolve(import.meta.dirname, '../../..');
const run = (args: string[]) => spawnSync('bash', ['scripts/verify-traceability.sh', ...args], { cwd: ROOT, encoding: 'utf8' });

describe('T2705: verify-traceability.sh --feature 020', () => {
  it('[NFR-020-001] compuerta final de 020: sale con 0, 1:1 spec->tasks completo y evidencia de codigo informativa', () => {
    const r = run(['--feature', '020']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('feature 020');
    expect(r.stdout).toMatch(/Spec→tasks 1:1: (\d+)\/\1 IDs propios de la 020 mapeados en tasks\.md \(evidencia de código informativa\)/);
  });

  it('[NFR-020-001] el catalogo propio de 020 (lista errors[].code) cuenta ERR-SCENE-NO-PETS como ID propio y no un indice «0»', () => {
    const r = run(['--feature', '020', '--task', 'T2709']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('ERR-SCENE-NO-PETS');
    expect(`${r.stdout}${r.stderr}`).not.toMatch(/ {2}(FAIL|PENDING) {2}0 /);
  });

  it('[NFR-020-001] una feature sin carpeta sigue siendo uso invalido (2)', () => {
    expect(run(['--feature', '099']).status).toBe(2);
  });
});
