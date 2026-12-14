import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_ROUTE_REGISTRY, PUBLIC_PRE_SESSION, adminRouteAccess } from '../../src/infrastructure/http/admin-role-registry.ts';
import { ADMIN_SECTIONS, visibleSections, type AdminSectionId } from '../../src/presentation/admin/admin-sections.ts';
import { parseTabState } from '../../src/presentation/web/use-url-tab-state.ts';
import { OPERATOR, SUPER_ADMIN, SUPPORT, type PlatformRole } from '../../src/domain/admin/platform-role.ts';
import type { SelfView } from '../../src/presentation/admin/administrators-view.ts';
import { bootEnv, loginRoot, observable, onboard, problemCode, type Env, type Resp } from '../fixtures/admin-delegates-011.ts';

/**
 * T1846 (Feature 013, Bloque D, [GH:#84]; `/seraph`): PRUEBA DE NO REGRESIÓN de seguridad de integración. El Bloque D (secciones por hash) es solo cliente: el servidor autoriza cada operación y NO cambia.
 * Para cada fila de `ADMIN_ROUTE_REGISTRY` y cada rol (SUPER_ADMIN, OPERATOR, SUPPORT) la respuesta debe ser la de antes: 403 `ERR-ADM11-ROLE-NOT-AUTHORIZED` fuera del conjunto de la ruta, y ni 403-de-rol ni el 404 uniforme dentro. En las 7 filas de gobernanza (015) «dentro» exige además ser el administrador raíz: el SUPER_ADMIN delegado no raíz recibe 403 ERR-ADM11-ROLE-NOT-AUTHORIZED.
 * Capa UI: forzar el hash de una sección prohibida no monta el panel (y por tanto no genera petición a la ruta prohibida); Sugerencias y Términos no hacen peticiones.
 *
 * @implements REQ-ADM13-003, INV-ADM13-001, EDGE-013-003, REQ-ADM11-003
 */
let env: Env | null = null;
afterEach(async () => {
  await env?.close();
  env = null;
});

type Role = 'SUPER_ADMIN' | 'OPERATOR' | 'SUPPORT';
const ROLES: readonly Role[] = ['SUPER_ADMIN', 'OPERATOR', 'SUPPORT'];
const NOMINAL: Record<Role, PlatformRole> = { SUPER_ADMIN, OPERATOR, SUPPORT };
const FAKE_ID = '40000000-0000-4000-8000-000000000001';
const concrete = (path: string): string => path.replace(/\{[A-Za-z]+\}/g, FAKE_ID);
const refused = (r: Resp): boolean => r.status === 403 && problemCode(r) === 'ERR-ADM11-ROLE-NOT-AUTHORIZED';
/** suggestions 0.2.0 (D1): en /api/admin/suggestions* el 403 de rol es ERR-SUG-ADMIN-FORBIDDEN (no el genérico de 011). */
const refusedFor = (path: string, r: Resp): boolean => (path.startsWith('/api/admin/suggestions') ? r.status === 403 && problemCode(r) === 'ERR-SUG-ADMIN-FORBIDDEN' : refused(r));
const unmounted = (r: Resp): boolean => r.status === 404 && r.text === 'Not Found';

/** Las 7 operaciones de gobernanza (015) son solo del administrador raíz: el SUPER_ADMIN delegado no raíz es rechazado como OPERATOR y SUPPORT. */
const ROOT_ONLY: ReadonlySet<string> = new Set([
  'POST /api/admin/me/credential', // 021 (Bloque O, DD-21-22): solo el raíz con sesión de Google
  'GET /api/admin/administrators/persons',
  'PUT /api/admin/administrators/{adminId}/person-id',
  'POST /api/admin/governance/step-up',
  'POST /api/admin/users/{userRef}/deactivate', // 023 (T3578): baja con el step-up de gobernanza; solo la raiz lo emite
  'POST /api/admin/users/{userRef}/password-reset', // 023 (T3579, admin-users 0.1.2): clave temporal con el step-up `reset_password`; solo la raiz lo emite
  'GET /api/admin/disputes/{disputeId}/solo-arbitration',
  'POST /api/admin/disputes/{disputeId}/solo-arbitration',
  'DELETE /api/admin/disputes/{disputeId}/solo-arbitration',
  'POST /api/admin/disputes/{disputeId}/solo-arbitration/execute',
]);

async function sessions(e: Env): Promise<Record<Role, string | null> & { root: string }> {
  const root = await loginRoot(e);
  const sa = await onboard(e, root, 'super@example.test', 'SUPER_ADMIN');
  const op = await onboard(e, root, 'operador@example.test', 'OPERATOR');
  const sup = await onboard(e, root, 'soporte@example.test', 'SUPPORT');
  return { root, SUPER_ADMIN: sa.cookie, OPERATOR: op.cookie, SUPPORT: sup.cookie };
}

/** Matriz de LECTURAS esperadas (códigos reales previos al Bloque D). */
const GET_MATRIX: ReadonlyArray<readonly [string, Record<Role, number>]> = [
  ['/api/admin/session', { SUPER_ADMIN: 200, OPERATOR: 200, SUPPORT: 200 }],
  ['/api/admin/me', { SUPER_ADMIN: 200, OPERATOR: 200, SUPPORT: 200 }],
  ['/api/admin/pending-count', { SUPER_ADMIN: 200, OPERATOR: 200, SUPPORT: 200 }],
  ['/api/admin/registrations', { SUPER_ADMIN: 200, OPERATOR: 200, SUPPORT: 200 }],
  ['/api/admin/parameters', { SUPER_ADMIN: 200, OPERATOR: 200, SUPPORT: 403 }],
  ['/api/admin/about', { SUPER_ADMIN: 200, OPERATOR: 200, SUPPORT: 403 }],
  ['/api/admin/administrators', { SUPER_ADMIN: 200, OPERATOR: 403, SUPPORT: 403 }],
  ['/api/admin/disputes', { SUPER_ADMIN: 200, OPERATOR: 200, SUPPORT: 403 }],
];

describe('T1846 servidor: matriz rol x ruta de /api/admin/* intacta tras el Bloque D (REQ-ADM13-003, INV-ADM13-001)', { timeout: 120_000 }, () => {
  it('[REQ-ADM13-003] lecturas: códigos exactos por rol (SUPPORT 403 en parameters/about/administrators/disputes; OPERATOR 403 en administrators; los tres 200 en registrations y pending-count)', async () => {
    env = await bootEnv('sqlite');
    const s = await sessions(env);
    const seen: string[] = [];
    for (const [path, expected] of GET_MATRIX) {
      for (const role of ROLES) {
        const r = await env.call('GET', path, { cookie: s[role] });
        seen.push(`${role} GET ${path} -> ${r.status}`);
        expect(r.status, `${role} GET ${path}`).toBe(expected[role]);
        if (expected[role] === 403) expect(problemCode(r), `${role} GET ${path}`).toBe('ERR-ADM11-ROLE-NOT-AUTHORIZED');
        else expect(refused(r) || unmounted(r)).toBe(false);
      }
    }
    expect(seen).toHaveLength(GET_MATRIX.length * 3);
  });

  it('[REQ-ADM13-003][INV-ADM13-001] TODA fila del registro (incluidas las 9 de disputas, las 7 de gobernanza 015 y las escrituras) x cada rol: fuera del conjunto -> 403 ERR-ADM11-ROLE-NOT-AUTHORIZED; dentro -> ni ese 403 ni el 404 uniforme', async () => {
    env = await bootEnv('sqlite');
    const s = await sessions(env);
    const rows = ADMIN_ROUTE_REGISTRY.filter((e) => e.access !== PUBLIC_PRE_SESSION && !(e.method === 'DELETE' && e.path === '/api/admin/session'));
    // 021 (Bloque O): el acceso con contrasena (`POST /api/admin/auth/password/login`) tambien es PUBLIC_PRE_SESSION: se excluyen inicio, callback, login y DELETE /session.
    expect(rows.length).toBe(ADMIN_ROUTE_REGISTRY.length - 4);
    const failures: string[] = [];
    for (const row of rows) {
      const access = adminRouteAccess(row.method, row.path);
      for (const role of ROLES) {
        const r = await env.call(row.method, concrete(row.path), { cookie: s[role], body: row.method === 'GET' ? undefined : {}, headers: { 'if-match': '"abcdefgh12"' } });
        const rootOnly = ROOT_ONLY.has(`${row.method} ${row.path}`);
        const allowed = !rootOnly && access !== undefined && !access.pre_session && access.allows(NOMINAL[role]);
        // El detalle de una disputa inexistente es el 404 uniforme DOCUMENTADO del handler (admin-disputes.routes.ts, línea 6): no es «ruta no montada».
        const documentedMissing = (row.method === 'GET' && row.path === '/api/admin/disputes/{disputeId}') || (row.method === 'POST' && row.path === '/api/admin/session/password') || row.path.startsWith('/api/admin/suggestions/'); // 022 (T3313): un grupo o sugerencia inexistente es el 404 uniforme documentado del contrato `suggestions`; // 021: el cambio de contraseña no aplica a una sesión de Google (404 uniforme documentado)
        const ok = allowed ? !refused(r) && !refusedFor(row.path, r) && (documentedMissing || !unmounted(r)) : refusedFor(row.path, r);
        if (!ok) failures.push(`${role} ${row.method} ${row.path} -> ${r.status} ${problemCode(r) ?? r.text.slice(0, 20)}`);
      }
      if (ROOT_ONLY.has(`${row.method} ${row.path}`)) {
        const r = await env.call(row.method, concrete(row.path), { cookie: s.root, body: row.method === 'GET' ? undefined : {}, headers: { 'if-match': '"abcdefgh12"' } });
        if (refused(r) || unmounted(r)) failures.push(`raíz ${row.method} ${row.path} -> ${r.status} ${problemCode(r) ?? r.text.slice(0, 20)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('[REQ-ADM13-003] el 403 del rol es el problema+json estable (mismo cuerpo observable entre rutas y roles rechazados)', async () => {
    env = await bootEnv('memory');
    const s = await sessions(env);
    const a = await env.call('GET', '/api/admin/administrators', { cookie: s.SUPPORT });
    const b = await env.call('GET', '/api/admin/parameters', { cookie: s.SUPPORT });
    const c = await env.call('GET', '/api/admin/administrators', { cookie: s.OPERATOR });
    for (const r of [a, b, c]) expect([r.status, problemCode(r)]).toEqual([403, 'ERR-ADM11-ROLE-NOT-AUTHORIZED']);
    expect(observable(a).headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('[REQ-ADM13-003] cero endpoints nuevos: el registro tiene exactamente las 81 operaciones (1 de 024 Bloque M T4136 (admin-usage-stats 0.1.0): GET /api/admin/stats/usage, SUPER_ADMIN y OPERATOR, SUPPORT 403; 1 de 024 B T3930 (admin-users 0.2.0): historial de reinicios de cuota, SUPER_ADMIN y OPERATOR; 1 de 023 R5 T3768 (admin-novedades-notice 0.1.0): aviso de Novedades por correo, solo SUPER_ADMIN; 2 de 023 Bloque D #165 (T3617, admin-parameters 1.15.0): reinicio de cuota de administradores del Asistente IA y de Sugerencias, solo SUPER_ADMIN; 8 de 023 Bloque C #164 (T3575-T3579, admin-users 0.1.0 + admin-governance 0.4.0): listado, detalle, historial de aceptados, reinicio de cuota, baja, clave temporal, revocar sesiones y desbloquear; 55 previas = 37 previas + 2 de promoción 015 + 3 de limites de escenas 017 + 1 de 020: DELETE /api/admin/about/photo, REQ-MED20-004, enmienda aprobada por Neo en claude/enmienda-013-admin-about-photo.md + 1 de 021 #139: GET /api/admin/me/avatar + 9 de 021 Bloques O e I-bis: login con contraseña, cambio de contraseña, credencial del raíz, perfil GET/PUT, foto propia GET/PUT/DELETE y revoke-others + 2 de 021 Bloque P (T3159, REQ-ADM21-015, admin-notifications.openapi.yaml 0.1.0): GET /api/admin/notifications/read-state y PUT /api/admin/notifications/read; ninguna ruta de sección ni legal + 13 de 022 (12 de gestion + 1 de limpieza suggestions 0.3.0) Bloque F (T3313/T3314, suggestions 0.1.0: bandeja, detalle, PATCH, fusión, mover, 5 de personajes y 2 de cabecera; ALL_ROLES))', () => {
    const keys = ADMIN_ROUTE_REGISTRY.map((e) => `${e.method} ${e.path}`);
    expect(keys).toHaveLength(81);
    expect(new Set(keys).size).toBe(81);
    // 024 (T4136): totales de uso, OPERATIONS (SUPER_ADMIN y OPERATOR; SUPPORT = 403).
    expect(keys.filter((k) => k.includes('/api/admin/stats'))).toEqual(['GET /api/admin/stats/usage']);
    // 023 (Bloque C): lectura OPERATIONS; acciones solo SUPER_ADMIN; historial de aceptados para los tres roles (vive en Solicitudes).
    expect(keys.filter((k) => k.includes('/api/admin/users') || k.includes('signup-requests')).sort()).toEqual([
      'GET /api/admin/signup-requests/accepted',
      'GET /api/admin/users',
      'GET /api/admin/users/{userRef}',
      'GET /api/admin/users/{userRef}/quota-resets',
      'POST /api/admin/users/{userRef}/deactivate',
      'POST /api/admin/users/{userRef}/password-reset',
      'POST /api/admin/users/{userRef}/quota/reset',
      'POST /api/admin/users/{userRef}/sessions/revoke',
      'POST /api/admin/users/{userRef}/unlock',
    ]);
    // 017 (T2412): tres operaciones de limites de escenas (OPERATIONS, como los parametros de 009).
    expect(keys.filter((k) => k.includes('/api/admin/scene-limits')).sort()).toEqual(['GET /api/admin/scene-limits', 'POST /api/admin/scene-limits/preview', 'PUT /api/admin/scene-limits/{key}']);
    // Bloque G (T2094, public-metrics.openapi.yaml 0.2.2): las dos operaciones de promoción son ALL_ROLES (lectura de visitas y QR sin escribir estado).
    expect(keys.filter((k) => k.includes('/api/admin/promo/')).sort()).toEqual(['GET /api/admin/promo/visits', 'POST /api/admin/promo/qr']);
    const governance = keys.filter((k) => /\/api\/admin\/(administrators\/persons|administrators\/\{adminId\}\/person-id|governance\/|disputes\/\{disputeId\}\/solo-arbitration)/.test(k)).sort();
    expect(governance).toEqual([
      'DELETE /api/admin/disputes/{disputeId}/solo-arbitration',
      'GET /api/admin/administrators/persons',
      'GET /api/admin/disputes/{disputeId}/solo-arbitration',
      'POST /api/admin/disputes/{disputeId}/solo-arbitration',
      'POST /api/admin/disputes/{disputeId}/solo-arbitration/execute',
      'POST /api/admin/governance/step-up',
      'PUT /api/admin/administrators/{adminId}/person-id',
    ]);
    for (const forbidden of ['sections', 'sugerencias', 'legal', 'terms', 'privacy']) expect(keys.filter((k) => k.includes(forbidden))).toEqual([]);
    // 022 (T3313): las 5 operaciones de /api/admin/suggestions* del contrato `suggestions` 0.1.0 (12 en total; todas ALL_ROLES).
    expect(keys.filter((k) => k.includes('suggestions')).sort()).toEqual([
      'DELETE /api/admin/suggestions/operators/{operatorId}',
      'GET /api/admin/suggestions',
      'GET /api/admin/suggestions/header',
      'GET /api/admin/suggestions/operators',
      'GET /api/admin/suggestions/{groupId}',
      'PATCH /api/admin/suggestions/operators/{operatorId}',
      'PATCH /api/admin/suggestions/{groupId}',
      'POST /api/admin/suggestions/cleanup',
      'POST /api/admin/suggestions/items/{suggestionId}/move',
      'POST /api/admin/suggestions/operators',
      'POST /api/admin/suggestions/quota/reset', // 023 (T3617): reinicio de cuota de administradores, solo SUPER_ADMIN
      'POST /api/admin/suggestions/{groupId}/merge',
      'PUT /api/admin/suggestions/header/photo',
      'PUT /api/admin/suggestions/operators/{operatorId}/photo',
    ]);
    const prefixes = new Set(keys.map((k) => (k.split(' ')[1] as string).split('/').slice(0, 4).join('/')));
    expect([...prefixes].sort()).toEqual(['/api/admin/about', '/api/admin/administrators', '/api/admin/ai', '/api/admin/auth', '/api/admin/disputes', '/api/admin/email', '/api/admin/governance', '/api/admin/me', '/api/admin/notifications', '/api/admin/parameters', '/api/admin/pending-count', '/api/admin/profile', '/api/admin/promo', '/api/admin/registrations', '/api/admin/scene-limits', '/api/admin/session', '/api/admin/signup-requests', '/api/admin/stats', '/api/admin/suggestions', '/api/admin/users']);
  });

  it('[EDGE-013-003] sesión vencida: la misma cookie vencida es indistinguible de no tener sesión (404 uniforme) en toda ruta autenticada y rol', async () => {
    env = await bootEnv('sqlite');
    const s = await sessions(env);
    const anonymous = await env.call('GET', '/api/admin/parameters');
    expect(unmounted(anonymous)).toBe(true);
    env.at(31 * 60 * 1000 + 1000);
    for (const [path] of GET_MATRIX) {
      for (const role of ROLES) {
        const r = await env.call('GET', path, { cookie: s[role] });
        const none = await env.call('GET', path);
        expect(observable(r), `${role} ${path}`).toEqual(observable(none));
        expect(r.status, `${role} ${path}`).not.toBe(200);
      }
    }
  });
});

/* ---- Capa UI (cliente): el hash solo es comodidad; una sección prohibida nunca llega a montarse ---- */
const self = (role: Role): SelfView => ({ role, isRoot: false, delegateId: 'd1' }) as SelfView;
/** Rutas de /api/admin/* que cada sección monta al estar activa (según `ActiveSection` y las `*-api.ts`). */
const SECTION_ROUTES = (id: AdminSectionId, role: Role): ReadonlyArray<readonly [string, string]> => {
  switch (id) {
    case 'solicitudes':
      return [['GET', '/api/admin/registrations'], ['GET', '/api/admin/pending-count'], ...(role === 'SUPPORT' ? [] : ([['GET', '/api/admin/disputes']] as const))];
    case 'parametros':
      return [['GET', '/api/admin/parameters']];
    case 'perfiles':
      return [['GET', '/api/admin/administrators']];
    case 'acerca-de':
      return [['GET', '/api/admin/about']];
    default:
      return [];
  }
};

describe('T1846 UI: hash forzado no genera petición a una ruta prohibida (REQ-ADM13-003)', () => {
  const HASHES = ['', '#', '#solicitudes', '#parametros', '#perfiles', '#sugerencias', '#legal', '#acerca-de', '#main-content', '#xyz'];
  it('[REQ-ADM13-003] para cada rol y cada hash (rol ya resuelto) la sección resuelta solo monta rutas que el registro permite a ese rol', () => {
    const offenders: string[] = [];
    for (const role of ROLES) {
      const visible = visibleSections(self(role));
      for (const hash of HASHES) {
        const { tab, pending } = parseTabState(hash === '' ? '' : `?tab=${hash.slice(1)}`, 'admin', { tabs: visible.map((x) => x.id), subs: [] });
        if (pending) continue;
        const id = tab as AdminSectionId;
        for (const [method, path] of SECTION_ROUTES(id, role)) {
          const access = adminRouteAccess(method, path);
          if (access === undefined || access.pre_session || !access.allows(NOMINAL[role])) offenders.push(`${role} ${hash || '(vacío)'} -> #${id} -> ${method} ${path}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('[REQ-ADM13-003] casos exigidos: #perfiles con OPERATOR y SUPPORT, #parametros y #acerca-de con SUPPORT caen a «Solicitudes» y se reescriben', () => {
    for (const [role, hash] of [['OPERATOR', '#perfiles'], ['SUPPORT', '#perfiles'], ['SUPPORT', '#parametros'], ['SUPPORT', '#acerca-de']] as const) {
      expect(parseTabState(`?tab=${hash.slice(1)}`, 'admin', { tabs: visibleSections(self(role)).map((x) => x.id), subs: [] }), `${role} ${hash}`).toEqual({ tab: 'solicitudes', sub: null, pending: false, canonical: '' });
    }
  });

  it('[REQ-ADM13-003] el mapa sección -> rutas cubre todas las secciones y coincide con la visibilidad: lo que una sección monta lo autoriza el registro al rol que la ve', () => {
    for (const role of ROLES) {
      for (const section of ADMIN_SECTIONS.filter((x) => x.visible(self(role)))) {
        for (const [method, path] of SECTION_ROUTES(section.id, role)) {
          const access = adminRouteAccess(method, path);
          expect(access !== undefined && !access.pre_session && access.allows(NOMINAL[role]), `${role} ${section.id} ${path}`).toBe(true);
        }
      }
    }
  });

  it('[REQ-ADM13-003] Términos y privacidad no hace peticiones (sin fetch ni módulos *-api); Sugerencias (022, T3313) si, pero solo a /api/admin/suggestions*', () => {
    for (const file of ['LegalReferencePanel.tsx']) {
      const source = readFileSync(`src/presentation/admin/${file}`, 'utf8');
      expect(source, file).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|-api\.ts|useEffect/);
      expect(source, file).not.toContain('/api/');
    }
    const api = readFileSync('src/presentation/admin/suggestions-api.ts', 'utf8');
    expect([...api.matchAll(/'(\/api\/[^']*)'/g)].map((m) => m[1])).toEqual(['/api/admin/suggestions']);
  });
});
