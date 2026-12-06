import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coverageThresholds } from '../../vitest.thresholds';

/**
 * Feature 018, trazabilidad estricta (T2501): pruebas estáticas de la configuración de cobertura (Bloque C), del módulo
 * `feature-012-limits` (higiene IaC) y de la protección de la versión del secreto de origen (R3). No ejecutan cobertura ni Terraform.
 */
const ROOT = process.cwd();
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((n) => {
    const rel = `${dir}/${n}`;
    return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : [rel];
  });

describe('cobertura de ramas 95 % local y 92 % en CI (Bloque C, dispensa T3081 / DD-21-11)', () => {
  const vite = read('vite.config.ts');
  const coverage = vite.slice(vite.indexOf('coverage:'));

  it('[REQ-COV18-001][SC-018-006] la cobertura se mide con v8 sobre src/domain/** y src/application/**', () => {
    expect(coverage).toMatch(/provider:\s*'v8'/);
    expect(coverage).toMatch(/include:\s*\['src\/domain\/\*\*',\s*'src\/application\/\*\*'\]/);
  });

  it('[REQ-COV18-002][SC-018-006] el umbral efectivo de ramas es 95 local y 92 con GITHUB_ACTIONS=true (dispensa T3081, DD-21-11), y no se excluye código funcional', () => {
    expect(coverage).toMatch(/thresholds:\s*coverageThresholds\(process\.env\)/);
    expect(coverageThresholds({}).branches).toBe(95);
    expect(coverageThresholds({ GITHUB_ACTIONS: 'false' }).branches).toBe(95);
    expect(coverageThresholds({ GITHUB_ACTIONS: 'true' }).branches).toBe(92);
    expect(coverageThresholds({}).lines).toBe(95);
    expect(coverageThresholds({ GITHUB_ACTIONS: 'true' }).lines).toBe(92);
    expect(coverage).toMatch(/exclude:\s*\['src\/application\/ports\/\*\*'\]/);
    expect(coverage).not.toMatch(/process\.env\.GITHUB_ACTIONS\s*\?/);
  });

  it('[REQ-COV18-002] no hay `v8 ignore` en src/ (prohibido para ganar cobertura)', () => {
    const offenders = walk('src')
      .filter((f) => /\.(ts|tsx|mts)$/.test(f) && !f.startsWith('src/generated/'))
      .filter((f) => /v8 ignore/.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it('[REQ-COV18-003] verify-oracles.sh no encuentra oráculos débiles en las pruebas (incluidas las cov18-*)', () => {
    const covSuites = readdirSync(join(ROOT, 'tests/unit')).filter((n) => n.startsWith('cov18-'));
    expect(covSuites.length).toBeGreaterThan(0);
    const res = spawnSync('bash', ['scripts/verify-oracles.sh'], { cwd: ROOT, encoding: 'utf8' });
    expect(res.stdout).toMatch(/oráculos débiles: 0\b/);
    expect(res.status).toBe(0);
  });
});

describe('higiene IaC y protección del secreto de origen', () => {
  it('[REQ-IAC18-009] feature-012-limits.ts permanece en src/domain/platform/ y no importa infraestructura ni aplicación (Constitución II)', () => {
    const rel = 'src/domain/platform/feature-012-limits.ts';
    expect(existsSync(join(ROOT, rel))).toBe(true);
    const imports = read(rel).match(/^\s*(?:import|export)\b[^;]*?from\s+'([^']+)'/gm) ?? [];
    const outward = imports.filter((l) => /\/(infrastructure|application|presentation)\//.test(l));
    expect(outward).toEqual([]);
  });

  it('[EDGE-018-012] vaciar o acortar la variable falla en validación y el bloque moved evita delete+create al quitar el count', () => {
    const tf = read('terraform/secret_manager.tf');
    expect(tf).toMatch(
      /moved\s*\{\s*from\s*=\s*google_secret_manager_secret_version\.origin_verify_secret\[0\]\s*to\s*=\s*google_secret_manager_secret_version\.origin_verify_secret\s*\}/,
    );
    const vars = read('terraform/variables.tf');
    const decl = vars.match(/variable\s+"origin_verify_secret"\s*\{[^]*?\n\}/)?.[0] ?? '';
    expect(decl).not.toMatch(/\bdefault\s*=/);
    expect(decl).toMatch(/length\(var\.origin_verify_secret\)\s*>=\s*32/);
    expect(decl).toMatch(/sensitive\s*=\s*true/);
  });
});
