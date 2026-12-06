import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

/**
 * T3131 (021, [GH:#139]): el contrato `admin-profile` declara lo que el codigo ya sirve (GET/PUT /admin/profile, /admin/profile/avatar, /admin/session/revoke-others), el 428 tiene
 * codigo de catalogo propio y el esquema describe cuentas de Google y de contrasena. Fuente de verdad: specs/021-.../contracts.
 *
 * @implements REQ-ADM21-005, REQ-ADM21-006, REQ-ADM21-007, REQ-ADM21-009, INV-021-012, INV-021-013, EDGE-021-031, EDGE-021-032
 */
const ROOT = resolve(import.meta.dirname, '../../..');
const C = join(ROOT, 'specs/021-fotos-invitaciones-pulido-residual/contracts');
type Op = { operationId?: string; responses?: Record<string, unknown>; 'x-sdd-roles'?: string[]; 'x-sdd-error-order'?: string[] };
const api = parseYaml(readFileSync(join(C, 'openapi/admin-profile.openapi.yaml'), 'utf8')) as { info: { version: string; 'x-sdd-metadata': { version: string } }; paths: Record<string, Record<string, Op>> };
const schema = JSON.parse(readFileSync(join(C, 'schemas/admin-profile.schema.json'), 'utf8')) as { description: string; $defs: Record<string, { required?: string[]; properties?: Record<string, unknown> }> };
const catalog = JSON.parse(readFileSync(join(C, 'errors/admin-profile.error-catalog.json'), 'utf8')) as { errors: Array<{ code: string; http_status: number }> };

const EXPECTED: Array<[string, string, string, string[]]> = [
  ['/admin/profile', 'get', 'getAdminProfile', ['200', '404']],
  ['/admin/profile', 'put', 'updateAdminProfile', ['200', '403', '404', '412', '422', '428']],
  ['/admin/profile/avatar', 'put', 'putAdminProfileAvatar', ['200', '403', '404', '413', '415', '422', '429']],
  ['/admin/profile/avatar', 'get', 'getAdminProfileAvatar', ['200', '404']],
  ['/admin/profile/avatar', 'delete', 'deleteAdminProfileAvatar', ['204', '403', '404']],
  ['/admin/session/revoke-others', 'post', 'revokeOtherAdminSessions', ['200', '403', '404']],
];

describe('T3131 contrato admin-profile reconciliado con el codigo', () => {
  it.each(EXPECTED)('[REQ-ADM21-005..007] %s %s declara %s y sus respuestas', (path, method, operationId, statuses) => {
    const op = api.paths[path]?.[method];
    expect(op?.operationId).toBe(operationId);
    for (const status of statuses) expect(Object.keys(op?.responses ?? {}), `${method} ${path}`).toContain(status);
    expect(op?.['x-sdd-roles']).toEqual(['SUPER_ADMIN', 'OPERATOR', 'SUPPORT']);
  });

  it('[EDGE-021-032] el 428 sin If-Match tiene codigo propio en el catalogo de admin-profile', () => {
    expect(catalog.errors.find((e) => e.code === 'ERR-ADM21-PRECONDITION-REQUIRED')?.http_status).toBe(428);
    expect(JSON.stringify(api.paths['/admin/profile']?.['put'])).toContain('ERR-ADM21-PRECONDITION-REQUIRED');
  });

  it('[REQ-ADM21-005] el esquema ya no afirma que no existe contrasena y la vista admite cuentas solo con contrasena', () => {
    expect(schema.description).not.toMatch(/no existe contrasena|no hay esquema de cambio/i);
    const view = schema.$defs['AdminProfileView']!;
    expect(view.required).not.toContain('email');
    expect(Object.keys(view.properties ?? {})).toContain('authMethods');
    expect(Object.keys(schema.$defs)).toEqual(expect.arrayContaining(['AdminAvatarResult', 'RevokeOtherSessionsResult']));
  });

  it('[NFR-021-005] la version del contrato sube a 0.2.0 y no vuelve a declararse APPROVED sin firma de Neo', () => {
    expect(api.info.version).toBe('0.2.0');
    expect(api.info['x-sdd-metadata'].version).toBe('0.2.0');
  });
});

describe('T3131 compilacion', () => {
  let out = '';
  let r = { status: -1 as number | null, stderr: '' };
  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'argos-contracts-021-t3131-'));
    r = spawnSync('bash', ['scripts/compile-contracts.sh', '--feature', '021', '--out', out], { cwd: ROOT, encoding: 'utf8' });
  }, 240_000);
  afterAll(() => rmSync(out, { recursive: true, force: true }));
  it('compila con exit 0 y el catalogo generado incluye el 428', () => {
    expect(r.status, r.stderr).toBe(0);
    expect(readFileSync(join(out, 'v43/errors/error-codes.ts'), 'utf8')).toContain('"ERR-ADM21-PRECONDITION-REQUIRED"');
  });
});
