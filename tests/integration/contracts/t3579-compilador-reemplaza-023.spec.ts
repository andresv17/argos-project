import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// T3579 [ARCH]: la rama --feature 023 admite el modo REEMPLAZA: auth-registration 0.5.0 sustituye /auth/login de 0.4.0 y se compilan admin-governance 0.4.1 y admin-users 0.1.2.
const ROOT = resolve(import.meta.dirname, '../../..');

describe('T3579: compilador 023 en modo REEMPLAZA (v46)', () => {
  let out = '';
  let status: number | null = -1;
  let stderr = '';
  let types = '';

  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'argos-contracts-023-'));
    const r = spawnSync('bash', ['scripts/compile-contracts.sh', '--feature', '023', '--out', out], { cwd: ROOT, encoding: 'utf8' });
    status = r.status;
    stderr = r.stderr;
    if (status === 0) types = readFileSync(join(out, 'v46/api/openapi-types.ts'), 'utf8');
  }, 240_000);

  afterAll(() => {
    if (out) rmSync(out, { recursive: true, force: true });
  });

  it('compila con exit 0 sin duplicar loginLocal', () => {
    expect(status, stderr).toBe(0);
    expect(types.match(/\n\s+loginLocal: \{/g)?.length).toBe(1);
  });

  it('la ruta /auth/login es la de 0.5.0 (passwordChangeRequired) y se añade changeTemporaryPassword', () => {
    expect(types).toContain('passwordChangeRequired');
    expect(types).toContain('changeTemporaryPassword');
  });

  it('incluye admin-governance 0.4.1 y admin-users 0.1.2', () => {
    for (const op of ['createGovernanceStepUp', 'adminResetUserPassword', 'listAdminUsers', 'unlockUserAccount']) expect(types).toContain(op);
  });

  it('sin el modo REEMPLAZA la compilación se detiene por ruta duplicada', () => {
    const script = readFileSync(join(ROOT, 'scripts/compile-contracts.sh'), 'utf8');
    expect(script).toMatch(/REPLACES23 = new Set\(\[[^\]]*auth-registration-0\.5\.0/);
    expect(script).toContain('ruta duplicada entre contratos de la 023');
  });

  it('el relajamiento 4xx de /admin/ exige descripción no vacía y no usa la condición redundante', () => {
    const script = readFileSync(join(ROOT, 'scripts/compile-contracts.sh'), 'utf8');
    const line = script.split('\n').find((l) => l.includes('no cita un código ERR-* ni es ProblemDetails/uniforme') && l.includes("route.startsWith('/admin/')"));
    expect(typeof line).toBe('string');
    expect(line).toContain("description.trim() !== ''");
    expect(line).not.toContain('!/ERR-/.test(description)');
    // Descripción ausente o vacía en un 4xx de /admin/ ya no se relaja: cited=0, sin ProblemDetails y trim()==='' => die.
    const relax = (route: string, status: string, description: string) => route.startsWith('/admin/') && /^4\d\d$/.test(status) && description.trim() !== '';
    expect(relax('/admin/users', '409', '')).toBe(false);
    expect(relax('/admin/users', '409', '   ')).toBe(false);
    expect(relax('/admin/users', '409', 'Conflicto')).toBe(true);
    expect(relax('/auth/login', '409', 'Conflicto')).toBe(false);
    expect(relax('/admin/users', '500', 'Fallo')).toBe(false);
  });
});
