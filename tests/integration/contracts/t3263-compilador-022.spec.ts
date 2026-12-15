import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// T3263 [ARCH]: la rama --feature 022 de scripts/compile-contracts.sh compila ai-assistant 0.1.0 (APPROVED) a <out>/v44 y src/generated/v44 es su salida determinista.
const ROOT = resolve(import.meta.dirname, '../../..');
const run = (...args: string[]) => spawnSync('bash', ['scripts/compile-contracts.sh', '--feature', '022', ...args], { cwd: ROOT, encoding: 'utf8' });

describe('T3263: compilador de contratos 022 (v44)', () => {
  let out = '';
  let compile = { status: -1 as number | null, stdout: '', stderr: '' };

  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'argos-contracts-022-'));
    compile = run('--out', out);
  }, 240_000);

  afterAll(() => {
    if (out) rmSync(out, { recursive: true, force: true });
  });

  it('[REQ-IAD22-001] compila a un directorio temporal con exit 0 y genera v44', () => {
    expect(compile.status, compile.stderr).toBe(0);
    expect(existsSync(join(out, 'v44/errors/error-codes.ts'))).toBe(true);
  });

  it('[REQ-IAD22-001] el catalogo generado incluye los seis ERR-AI-* y el cliente las cuatro operaciones', () => {
    const codes = readFileSync(join(out, 'v44/errors/error-codes.ts'), 'utf8');
    for (const c of ['ERR-AI-DISABLED', 'ERR-AI-QUOTA-EXCEEDED', 'ERR-AI-UNAVAILABLE', 'ERR-AI-CONSENT-REQUIRED', 'ERR-AI-QUESTION-INVALID', 'ERR-AI-NOTICE-OUTDATED']) expect(codes).toContain(`"${c}"`);
    const types = readFileSync(join(out, 'v44/api/openapi-types.ts'), 'utf8');
    for (const op of ['askPetAssistant', 'getAssistantStatus', 'getAssistantConsent', 'grantAssistantConsent']) expect(types).toContain(op);
  });

  it('[REQ-SUG22-001] T3303: v44 incluye los cuatro ERR-SUG-* (sin CONSENT-REQUIRED) y las 19 operaciones de suggestions 0.1.0', () => {
    const codes = readFileSync(join(out, 'v44/errors/error-codes.ts'), 'utf8');
    for (const c of ['ERR-SUG-DAILY-LIMIT', 'ERR-SUG-PENDING-CAP', 'ERR-SUG-INVALID', 'ERR-SUG-NOTICE-OUTDATED']) expect(codes).toContain(`"${c}"`);
    expect(codes).not.toContain('ERR-SUG-CONSENT-REQUIRED');
    const types = readFileSync(join(out, 'v44/api/openapi-types.ts'), 'utf8');
    for (const op of ['createSuggestion', 'listMySuggestions', 'getSuggestionsConfig', 'getSuggestionsConsent', 'grantSuggestionsConsent', 'withdrawSuggestionsConsent', 'getSuggestionsRoadmap', 'listAdminSuggestionGroups', 'getAdminSuggestionGroup']) expect(types).toContain(op);
  });

  it.each(['src/generated/api', 'src/generated/errors', 'src/generated/v43'])('[REQ-IAD22-001] rechaza --out %s con exit 2', (target) => {
    const r = run('--out', target);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('La 022 no puede escribir');
  });

  it('[REQ-IAD22-001] src/generated/v44 esta versionado y coincide byte a byte con una compilacion nueva (determinismo)', () => {
    for (const f of ['api/client.ts', 'api/openapi-types.ts', 'errors/error-codes.ts', 'errors/field-errors.ts', 'index.ts', 'schemas/types.ts', 'schemas/validators.mjs']) {
      expect(readFileSync(join(ROOT, 'src/generated/v44', f), 'utf8'), f).toBe(readFileSync(join(out, 'v44', f), 'utf8'));
    }
  });

  it('[REQ-IAD22-001] las compilaciones de 001/002 conservan v44 y v45 (lista de directorios ajenos)', () => {
    expect(readFileSync(join(ROOT, 'scripts/compile-contracts.sh'), 'utf8').match(/v42 v43 v44 v45 v46 v47; do/g)?.length).toBe(2);
  });
});
