import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coverageThresholds } from '../../vitest.thresholds';

/**
 * T3082 (REQ-CIC21-001, REQ-CIC21-002, EDGE-021-020, DD-21-11): umbral de cobertura 95 % local y 92 % en GitHub Actions.
 */
describe('umbral de cobertura (T3082)', () => {
  it('con GITHUB_ACTIONS=true: lines 92 y branches 92', () => {
    expect(coverageThresholds({ GITHUB_ACTIONS: 'true' })).toEqual({ lines: 92, branches: 92 });
  });

  it('sin la variable (local): lines 95 y branches 95', () => {
    expect(coverageThresholds({})).toEqual({ lines: 95, branches: 95 });
  });

  it('valores distintos de "true" no relajan el umbral', () => {
    expect(coverageThresholds({ GITHUB_ACTIONS: 'false' })).toEqual({ lines: 95, branches: 95 });
    expect(coverageThresholds({ GITHUB_ACTIONS: '1' })).toEqual({ lines: 95, branches: 95 });
    expect(coverageThresholds({ GITHUB_ACTIONS: '' })).toEqual({ lines: 95, branches: 95 });
  });

  it('vite.config.ts usa coverageThresholds(process.env) y el comentario obsoleto 90/92 ya no existe', () => {
    const cfg = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(cfg).toMatch(/thresholds:\s*coverageThresholds\(process\.env\)/);
    expect(cfg).not.toMatch(/90 % en GitHub Actions/);
    expect(cfg).toMatch(/DD-21-11/);
  });

  it('la constitución no se edita: sigue citando 95 %', () => {
    const c = readFileSync(join(process.cwd(), '.specify', 'memory', 'constitution.md'), 'utf8');
    expect(c).toMatch(/95\s*%/);
  });
});
