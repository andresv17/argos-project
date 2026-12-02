import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T2391/T2393 (Feature 017; cierre): el cron de mantenimiento corre cada 15 minutos (REQ-OPS17-001, Q16-13 = B) y las compuertas por etapa
 * existen como scripts versionados (NFR-017-001, CLAUDE.md §7). Solo lee archivos versionados: no aplica Terraform (el apply lo aprueba Neo, T2395).
 *
 * @implements REQ-OPS17-001, SC-017-010, NFR-017-001, SC-017-011
 */
const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

describe('T2391 cron de mantenimiento y compuertas de cierre 017', () => {
  it('[REQ-OPS17-001][SC-017-010] terraform/scheduler.tf programa el job de mantenimiento con «*/15 * * * *» y no conserva «0 6 * * *» como schedule', () => {
    const tf = read('terraform/scheduler.tf');
    expect(tf).toMatch(/schedule\s*=\s*"\*\/15 \* \* \* \*"/);
    expect(tf).not.toMatch(/schedule\s*=\s*"0 6 \* \* \*"/);
  });

  it('[NFR-017-001][SC-017-011] las compuertas por etapa existen: scripts de trazabilidad y oraculos y el script test:gate de cierre', () => {
    expect(read('scripts/verify-traceability.sh')).toContain('SDD_STRICT_EVIDENCE');
    expect(read('scripts/verify-oracles.sh').length).toBeGreaterThan(0);
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['test:gate']).toBeTypeOf('string');
  });
});
