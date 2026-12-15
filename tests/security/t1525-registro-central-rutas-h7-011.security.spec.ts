import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { bootEnv, loginRoot, observable, type Env } from '../fixtures/admin-delegates-011.ts';

/**
 * T1525 (011, Bloque D, #63; PRUEBAS ROJAS hasta T1527; `/keymaker`): PRUEBA META de H-7 (REQ-ADM11-003, anexo §1 regla 1): enumera las rutas `/api/admin/*` realmente MONTADAS por Fastify y falla si alguna no
 * figura en el registro central (la matriz `x-sdd-role-matrix` del contrato y el único módulo de `infrastructure/http/` que la declara en código), o si el registro lista una ruta que no está montada.
 * Una ruta `/api/admin/*` sin declaración responde el 404 uniforme (deny-by-default). El conjunto cerrado de métodos es GET/POST/PUT/PATCH/DELETE (HEAD/OPTIONS/TRACE los añade Fastify).
 *
 * @implements REQ-ADM11-003, INV-ADM11-001, INV-ADM9-002, EDGE-009-008
 */
let env: Env | null = null;
afterEach(async () => {
  await env?.close();
  env = null;
});

const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const OPENAPI = parseYaml(readFileSync('specs/011-pulido-portal-hogares-admin/contracts/openapi/admin.openapi.yaml', 'utf8')) as { info: { 'x-sdd-role-matrix': { operations: Array<{ method: string; path: string; roles: string[] }> } } };
const MATRIX = OPENAPI.info['x-sdd-role-matrix'].operations;
const shape = (path: string): string => path.replace(/\{[A-Za-z]+\}|:[A-Za-z]+/g, ':p');
// Feature 012 (T1636): la cola de disputas de /admin vive en su propio contrato APPROVED (`admin-disputes.openapi.yaml`, sin editar la 011): sus 9 operaciones se suman a lo declarado y se exigen en el registro.
const DISPUTES = parseYaml(readFileSync('specs/012-multiduenio-microchip-cuidador/contracts/openapi/admin-disputes.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const DISPUTE_OPS = Object.entries(DISPUTES.paths).flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 015 (Bloque F): la gobernanza de /admin vive en su propio contrato APPROVED (`admin-governance.openapi.yaml`, 0.3.0): sus 7 operaciones se suman a lo declarado y se exigen en el registro (21 + 9 + 7 = 37). Bloque G (T2094): las 2 operaciones `/admin/promo/*` de `public-metrics.openapi.yaml` (0.2.2) suman 39; los 3 paths públicos del mismo contrato no son `/api/admin`.
const GOVERNANCE = parseYaml(readFileSync('specs/015-invitaciones-cuidador-qr-admin/contracts/openapi/admin-governance.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const GOVERNANCE_OPS = Object.entries(GOVERNANCE.paths).flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
const PROMO = parseYaml(readFileSync('specs/015-invitaciones-cuidador-qr-admin/contracts/openapi/public-metrics.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const PROMO_OPS = Object.entries(PROMO.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 017 (T2423, H-PRE del acta /oracle A2): los limites de escenas de /admin viven en su propio contrato (`scene-limits.openapi.yaml`, sin editar la 011): sus 3 operaciones /admin/* se suman a lo declarado y se exigen en el registro (`GET /scene/allowances` es de usuario, no /admin).
const SCENE_LIMITS = parseYaml(readFileSync('specs/017-pulido-post-pruebas-reales/contracts/openapi/scene-limits.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const SCENE_LIMITS_OPS = Object.entries(SCENE_LIMITS.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 020 (T2776, NFR-020-004): `DELETE /admin/about/photo` vive en su propio contrato (`about-photo-delete.openapi.yaml`, sin editar la 011) y se exige en el registro.
const ABOUT_PHOTO_DELETE = parseYaml(readFileSync('specs/020-pulido-ux-qr-localizacion/contracts/openapi/about-photo-delete.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const ABOUT_PHOTO_DELETE_OPS = Object.entries(ABOUT_PHOTO_DELETE.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 021 (#139): `GET /admin/me/avatar` (y la ampliacion de `GET /admin/me`) viven en su propio contrato DRAFT (`admin-profile.openapi.yaml`, sin editar la 011) y se exigen en el registro.
const ADMIN_PROFILE = parseYaml(readFileSync('specs/021-fotos-invitaciones-pulido-residual/contracts/openapi/admin-profile.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const ADMIN_PROFILE_OPS = Object.entries(ADMIN_PROFILE.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 021 (Bloque P, #139): el estado leido de la campana vive en su propio contrato DRAFT (`admin-notifications.openapi.yaml`, sin editar la 011) y se exige en el registro.
const ADMIN_NOTIFICATIONS = parseYaml(readFileSync('specs/021-fotos-invitaciones-pulido-residual/contracts/openapi/admin-notifications.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const ADMIN_NOTIFICATIONS_OPS = Object.entries(ADMIN_NOTIFICATIONS.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 021 (Bloque O, #139): operaciones de acceso con contrasena que aun NO estan en ningun OpenAPI de rutas /admin/ leido arriba (T3111 declara `admin-credentials`; esta lista se retira al leerlo). Las de
// `/admin/profile*` y `/admin/session/revoke-others` ya salen de `admin-profile.openapi.yaml` 0.2.0 (T3131) y dejaron de estar aqui.
const PENDING_CONTRACT_021_OPS = [
  { method: 'POST', path: '/api/admin/auth/password/login' },
  { method: 'POST', path: '/api/admin/session/password' },
  { method: 'POST', path: '/api/admin/me/credential' },
];
// Feature 022 (Bloque F, T3313/T3314): la gestion de sugerencias vive en su propio contrato APPROVED (`suggestions-0.1.0.openapi.yaml`, sin editar la 011): sus 12 operaciones /admin/* se suman a lo declarado y se exigen en el registro.
// Las operaciones /admin/* se reparten en dos contratos APPROVED aditivos: 0.1.0 (12) y 0.3.0 (+`POST /admin/suggestions/cleanup`; 0.2.0, 0.4.0..0.6.0 no agregan rutas /admin/): se leen ambos (13).
const readSuggestions = (version: string) => parseYaml(readFileSync(`specs/022-integracion-llm-ia-pulido/contracts/openapi/suggestions-${version}.openapi.yaml`, 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const SUGGESTIONS = { paths: { ...readSuggestions('0.1.0').paths, ...readSuggestions('0.3.0').paths } };
const SUGGESTIONS_ADMIN_OPS = Object.entries(SUGGESTIONS.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 023 (Bloque C, #164, T3575..T3579): la Gestion de usuarios de /admin vive en su propio contrato APPROVED (`admin-users-0.1.0.openapi.yaml`, sin editar la 011): sus 8 operaciones /admin/* se suman a lo declarado y se exigen en el registro
// (la baja `deactivateUser` usa el step-up `deactivate_user` de admin-governance 0.4.0, cuya unica ruta, createGovernanceStepUp, ya figura en 0.3.0).
const ADMIN_USERS = parseYaml(readFileSync('specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/admin-users-0.1.0.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const ADMIN_USERS_OPS = Object.entries(ADMIN_USERS.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 023 (Bloque D, #165, T3617): el reinicio de cuota de administradores vive en `admin-parameters-1.15.0.openapi.yaml` (APPROVED, T3829): sus 2 operaciones /admin/* (Asistente IA y Sugerencias; SUPER_ADMIN) se exigen en el registro.
const ADMIN_QUOTA = parseYaml(readFileSync('specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/admin-parameters-1.15.0.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, { operationId?: string }>> };
const ADMIN_QUOTA_OPS = Object.entries(ADMIN_QUOTA.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 023 (R5, T3768, M-05): el aviso de Novedades vive en `admin-novedades-notice-0.1.0.openapi.yaml` (APPROVED por Neo): su unica operacion /admin/* (SUPER_ADMIN) se suma a lo declarado.
const ADMIN_NOVEDADES = parseYaml(readFileSync('specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/admin-novedades-notice-0.1.0.openapi.yaml', 'utf8')) as { paths: Record<string, Record<string, unknown>> };
const ADMIN_NOVEDADES_OPS = Object.entries(ADMIN_NOVEDADES.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
// Feature 024 (T3930, T4136): el historial de reinicios de cuota por usuario (`admin-users-0.2.0`) y las estadisticas de uso (`admin-usage-stats-0.1.0`) viven en contratos propios (sin editar la 011): sus rutas /admin/* se suman a lo declarado.
const readAdmin024 = (file: string) => parseYaml(readFileSync(`specs/024-pulido-ux-gestion-admin/contracts/openapi/${file}`, 'utf8')) as { paths: Record<string, Record<string, unknown>> };
const ADMIN_024 = { paths: { ...readAdmin024('admin-users-0.2.0.openapi.yaml').paths, ...readAdmin024('admin-usage-stats-0.1.0.openapi.yaml').paths } };
const ADMIN_024_OPS = Object.entries(ADMIN_024.paths)
  .filter(([path]) => path.startsWith('/admin/'))
  .flatMap(([path, item]) => Object.keys(item).filter((m) => METHODS.has(m.toUpperCase())).map((m) => ({ method: m.toUpperCase(), path: `/api${path}` })));
const MATRIX_KEYS = [...ADMIN_024_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...ADMIN_NOVEDADES_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...ADMIN_QUOTA_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...SUGGESTIONS_ADMIN_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...MATRIX.map((o) => `${o.method} ${shape(o.path)}`), ...DISPUTE_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...GOVERNANCE_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...PROMO_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...SCENE_LIMITS_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...ABOUT_PHOTO_DELETE_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...ADMIN_PROFILE_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...ADMIN_NOTIFICATIONS_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...PENDING_CONTRACT_021_OPS.map((o) => `${o.method} ${shape(o.path)}`), ...ADMIN_USERS_OPS.map((o) => `${o.method} ${shape(o.path)}`)].sort();

/** Lee el árbol de `printRoutes` (`├── /about (GET, HEAD, PUT)`, hijos con sangría) y devuelve `METODO /ruta/completa` de las rutas bajo /api/admin, sin el comodín de respaldo. */
function mountedAdminRoutes(tree: string): string[] {
  const stack: string[] = [];
  const found: string[] = [];
  for (const line of tree.split('\n')) {
    const m = /^((?:[│ ]   )*)[├└]── (\S+) \(([^)]*)\)/.exec(line);
    if (m === null) continue;
    const depth = m[1]!.length / 4;
    stack.length = depth;
    stack[depth] = m[2]!;
    const full = stack.join('');
    if (!full.startsWith('/api/admin') || full === '/api/admin' || full.endsWith('*')) continue;
    for (const method of m[3]!.split(',').map((x) => x.trim())) if (METHODS.has(method)) found.push(`${method} ${shape(full)}`);
  }
  return found.sort();
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('T1525 prueba meta: las rutas /api/admin/* montadas coinciden con el registro central de roles (H-7)', { timeout: 60_000 }, () => {
  it('[REQ-ADM11-003] toda ruta /api/admin/* montada figura en el registro y todo lo declarado en el registro está montado (ni huérfanas ni fantasmas)', async () => {
    env = await bootEnv('memory');
    const mounted = mountedAdminRoutes(env.app.printRoutes({ commonPrefix: false }));
    const declared = MATRIX_KEYS.filter((key) => !key.endsWith('/auth/google/start') && !key.endsWith('/auth/google/callback'));
    const publicRoutes = ['GET /api/admin/auth/google/callback', 'GET /api/admin/auth/google/start'];
    expect(mounted.filter((key) => !declared.includes(key) && !publicRoutes.includes(key))).toEqual([]);
    expect(declared.filter((key) => !mounted.includes(key))).toEqual([]);
    expect(publicRoutes.filter((key) => !mounted.includes(key))).toEqual([]);
  });

  it('[REQ-ADM11-003][H-7] existe UN ÚNICO módulo de infrastructure/http/ que declara el registro de roles por ruta (marcador PUBLIC_PRE_SESSION) y contiene todas las rutas de la matriz', () => {
    const holders = sourceFiles('src/infrastructure/http').filter((file) => readFileSync(file, 'utf8').includes('PUBLIC_PRE_SESSION'));
    expect(holders).toHaveLength(1);
    const text = readFileSync(holders[0]!, 'utf8');
    for (const op of MATRIX) expect([op.method, op.path, text.includes(op.path)]).toEqual([op.method, op.path, true]);
    for (const op of DISPUTE_OPS) expect([op.method, op.path, text.includes(op.path)]).toEqual([op.method, op.path, true]);
    expect(GOVERNANCE_OPS).toHaveLength(7);
    for (const op of GOVERNANCE_OPS) expect([op.method, op.path, text.includes(op.path)]).toEqual([op.method, op.path, true]);
    expect(PROMO_OPS).toHaveLength(2);
    for (const op of PROMO_OPS) expect([op.method, op.path, text.includes(op.path)]).toEqual([op.method, op.path, true]);
    expect(SCENE_LIMITS_OPS.map((o) => `${o.method} ${o.path}`).sort()).toEqual(['GET /api/admin/scene-limits', 'POST /api/admin/scene-limits/preview', 'PUT /api/admin/scene-limits/{key}']);
    for (const op of SCENE_LIMITS_OPS) expect([op.method, op.path, text.includes(op.path)]).toEqual([op.method, op.path, true]);
    expect(SUGGESTIONS_ADMIN_OPS).toHaveLength(13);
    expect(ADMIN_USERS_OPS).toHaveLength(8); // 023 C: admin-users 0.1.0
    expect(ADMIN_QUOTA_OPS.map((o) => `${o.method} ${o.path}`).sort()).toEqual(['POST /api/admin/ai/quota/reset', 'POST /api/admin/suggestions/quota/reset']); // 023 D: admin-parameters 1.15.0
    for (const op of ADMIN_QUOTA_OPS) expect([op.method, op.path, text.includes(op.path)]).toEqual([op.method, op.path, true]);
    for (const op of SUGGESTIONS_ADMIN_OPS) expect([op.method, op.path, text.includes(op.path)]).toEqual([op.method, op.path, true]);
    expect(ADMIN_024_OPS.map((o) => `${o.method} ${o.path}`).sort()).toEqual(['GET /api/admin/stats/usage', 'GET /api/admin/users/{userRef}/quota-resets']); // 024: admin-users 0.2.0 + admin-usage-stats 0.1.0
    for (const op of ADMIN_024_OPS) expect([op.method, op.path, text.includes(op.path)]).toEqual([op.method, op.path, true]);
  });

  it('[REQ-ADM11-003][H-7] ninguna ruta /api/admin/* literal de infrastructure/http/ queda fuera de la matriz (salvo el respaldo con comodín que responde el 404 uniforme)', () => {
    const literal = /\bapp\.(?:get|post|put|patch|delete|all)(?:<[^>]*>)?\(\s*[`'"](\/api\/admin[^`'"]*)[`'"]/g;
    const orphans: string[] = [];
    const known = new Set([...MATRIX, ...DISPUTE_OPS, ...GOVERNANCE_OPS, ...PROMO_OPS, ...SCENE_LIMITS_OPS, ...ADMIN_PROFILE_OPS, ...ADMIN_NOTIFICATIONS_OPS, ...PENDING_CONTRACT_021_OPS, ...SUGGESTIONS_ADMIN_OPS, ...ADMIN_USERS_OPS, ...ADMIN_QUOTA_OPS, ...ADMIN_NOVEDADES_OPS, ...ADMIN_024_OPS].map((o) => shape(o.path)));
    for (const file of sourceFiles('src/infrastructure/http')) {
      for (const m of readFileSync(file, 'utf8').matchAll(literal)) {
        // Una ruta con plantilla (`${action}`) no se puede leer del literal: la cubre la primera prueba (rutas montadas).
        if (m[1]!.includes('${')) continue;
        const route = shape(m[1]!);
        if (route === '/api/admin' || route.endsWith('*')) continue;
        if (!known.has(route)) orphans.push(`${file}: ${m[1]}`);
      }
    }
    expect(orphans).toEqual([]);
  });

  it('[REQ-ADM11-003][EDGE-009-008] una ruta /api/admin/* sin declaración se rechaza con el 404 uniforme, con y sin sesión, igual que una ruta inexistente de /api/', async () => {
    env = await bootEnv('memory');
    const root = await loginRoot(env);
    const reference = observable(await env.call('GET', '/api/ruta-que-no-existe', {}));
    for (const [method, url] of [['GET', '/api/admin/ruta-sin-declarar'], ['POST', '/api/admin/administrators/42/eliminar'], ['PUT', '/api/admin/roles'], ['DELETE', '/api/admin/administrators']] as const) {
      for (const cookie of [root, null]) {
        const r = await env.call(method, url, { cookie, body: method === 'GET' ? undefined : {} });
        expect([method, url, r.status, r.text]).toEqual([method, url, 404, 'Not Found']);
        expect(observable(r).headers['content-type']).toBe(reference.headers['content-type']);
      }
    }
  });

  it('[REQ-ADM11-003][H-7] la matriz declara exactamente los tres roles cerrados y el marcador público solo en el inicio y el callback de Google', () => {
    const roles = new Set(MATRIX.flatMap((o) => o.roles));
    expect([...roles].sort()).toEqual(['OPERATOR', 'PUBLIC_PRE_SESSION', 'SUPER_ADMIN', 'SUPPORT']);
    expect(MATRIX.filter((o) => o.roles.includes('PUBLIC_PRE_SESSION')).map((o) => o.path).sort()).toEqual(['/api/admin/auth/google/callback', '/api/admin/auth/google/start']);
    expect(MATRIX.every((o) => o.roles.includes('SUPER_ADMIN') || o.roles.includes('PUBLIC_PRE_SESSION'))).toBe(true);
  });
});
