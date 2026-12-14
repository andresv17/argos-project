import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ALL_PET_ACTIONS, canActOnPet, type ActOnPetAction } from '../../src/domain/access/can-act-on-pet.ts';
import type { RbacRole } from '../../src/domain/access/rbac.ts';
import { can } from '../../src/domain/access/rbac.ts';
import { adminKit } from '../fixtures/admin-fixtures.ts';
import { canonicalState } from '../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';
import { sceneFixture } from '../fixtures/scene-services-fixtures.ts';
import { createApi, type Api } from '../integration/api/api-harness.ts';

/**
 * T2536 (018, Bloque B, B2; `/seraph`; REQ-SEC18-001): matriz rol×accion DOCUMENTADA (acta `claude/seraph-018-bloqueB-2026-12-02.md`) y CONTRASTADA con el codigo.
 * (1) Tabla dorada de `can()` y `canActOnPet()` fila a fila (si alguien cambia un permiso, esta prueba falla: el cambio exige actualizar la matriz).
 * (2) Barrido anonimo: toda ruta montada de `/api/**` (salvo `/api/admin/**`, que cubre la prueba meta `t1525-registro-central-rutas-h7-011`) responde 401 sin sesion,
 *     excepto la lista cerrada de rutas publicas por capacidad; una ruta nueva sin clasificar rompe la prueba (deny-by-default por deriva).
 * (3) Estatico: toda ruta `/api/**` con literal en `routes/` declara `onRequest` (puerta de sesion) o figura en la lista publica.
 * Solo contra `app.inject` local (sin red).
 *
 * @implements REQ-SEC18-001, REQ-RBAC-001, INV-ACC2-001, INV-ACC2-002, INV-AUTH-004
 */

// ---------- (1) Tabla dorada ----------
const ROLES: readonly RbacRole[] = ['OWNER', 'ADMIN', 'CAREGIVER', 'READER'];
/** Acciones sobre la mascota segun la matriz de 002/004/005/017 (Y = permitido). Orden de columnas: OWNER, ADMIN, CAREGIVER, READER. */
const GOLDEN: Readonly<Record<string, readonly [boolean, boolean, boolean, boolean]>> = {
  EDIT_PET_BASICS: [true, true, false, false],
  DELETE_PET: [true, false, false, false],
  WRITE_HEALTH_EVENTS: [true, true, true, false],
  DELETE_HEALTH_EVENTS: [true, true, false, false],
  WRITE_WEIGHTS_AND_MEASUREMENTS: [true, true, true, false],
  WRITE_APPOINTMENTS_AND_PARAMETERS: [true, true, false, false],
  DELETE_OTHER_RECORDS: [true, true, false, false],
  MANAGE_HOUSEHOLD_MEMBERS: [true, true, false, false],
  TRANSFER_PET_OWNERSHIP: [true, false, false, false],
  ASSIGN_PET_TO_HOUSEHOLDS: [true, false, false, false],
  EXPORT_IMPORT_BACKUP: [true, true, true, true],
  READ_MEDIA: [true, true, true, true],
  WRITE_MEDIA: [true, true, true, false],
  DELETE_MEDIA: [true, true, false, false],
  CREATE_SHARE_LINK: [true, true, false, false],
};

describe('T2536 [REQ-SEC18-001] matriz de roles sobre la mascota: tabla dorada contra `can()`', () => {
  it('[REQ-SEC18-001] el catalogo de acciones es exactamente el de la tabla dorada (ni acciones nuevas sin documentar ni fantasmas)', () => {
    expect([...ALL_PET_ACTIONS].sort()).toEqual(Object.keys(GOLDEN).sort());
  });

  for (const [action, expected] of Object.entries(GOLDEN)) {
    it(`[${action}] OWNER/ADMIN/CAREGIVER/READER = ${expected.map((x) => (x ? 'Y' : 'N')).join('/')}`, () => {
      expect(ROLES.map((role) => can(role, action as ActOnPetAction))).toEqual([...expected]);
    });
  }

  it('[REQ-OWN12-010] `canActOnPet`: sin relacion (incluido un OPERATOR de plataforma) no hay NINGUNA accion; un co-propietario ACTIVE equivale al propietario salvo el respaldo; otro estado no otorga nada', () => {
    const pet = { id: 'p1', ownerUserId: 'owner', coOwners: [{ userId: 'co', status: 'ACTIVE' }, { userId: 'inv', status: 'INVITED' }, { userId: 'left', status: 'LEFT' }, { userId: null, status: 'ACTIVE' }] };
    const none = { memberships: [], assignments: [] };
    for (const action of ALL_PET_ACTIONS) {
      expect([action, canActOnPet({ id: 'stranger', platformRole: 'SUPER_ADMIN' }, pet, action, none)]).toEqual([action, false]);
      expect([action, canActOnPet({ id: 'inv' }, pet, action, none)]).toEqual([action, false]);
      expect([action, canActOnPet({ id: 'left' }, pet, action, none)]).toEqual([action, false]);
      expect([action, canActOnPet({ id: 'owner' }, pet, action, none)]).toEqual([action, true]);
      expect([action, canActOnPet({ id: 'co' }, pet, action, none)]).toEqual([action, action !== 'EXPORT_IMPORT_BACKUP']);
    }
  });

  it('[INV-ACC2-001] el rol del hogar solo cuenta ACTIVE y con la mascota asignada a ESE hogar; DECLINED/REMOVED/LEFT/INVITED no otorgan lectura ni escritura', () => {
    const pet = { id: 'p1', ownerUserId: 'owner', coOwners: [] };
    const assign = [{ petId: 'p1', householdId: 'h1' }];
    for (const status of ['INVITED', 'DECLINED', 'REMOVED', 'LEFT', 'CANCELLED']) {
      const households = { memberships: [{ userId: 'm', householdId: 'h1', status, role: 'ADMIN' as const }], assignments: assign };
      for (const action of ALL_PET_ACTIONS) expect([status, action, canActOnPet({ id: 'm' }, pet, action, households)]).toEqual([status, action, false]);
    }
    const otherHousehold = { memberships: [{ userId: 'm', householdId: 'h2', status: 'ACTIVE', role: 'ADMIN' as const }], assignments: assign };
    for (const action of ALL_PET_ACTIONS) expect([action, canActOnPet({ id: 'm' }, pet, action, otherHousehold)]).toEqual([action, false]);
  });
});

// ---------- (2) Barrido anonimo ----------
/** Rutas que NO exigen sesion de usuario por diseno (`METODO ruta` tal como la imprime Fastify). Cualquier otra debe responder 401 sin sesion. */
const PUBLIC_BY_DESIGN: ReadonlySet<string> = new Set([
  'POST /api/auth/register',
  'GET /api/auth/registration-status', // 024-02: público por diseño; responde solo al portador del ticket (404 indistinto en cualquier otro caso)
  'POST /api/auth/login',
  'POST /api/auth/logout',
  'GET /api/auth/google/start',
  'GET /api/auth/google/callback',
  'POST /api/auth/google/start-invite', // 023 F (4B): inicio del alta con Google desde una invitacion; capacidad = token en el cuerpo, 404 uniforme
  'POST /api/auth/email/verify', // 023 (T3810): verificacion de correo por enlace; capacidad = token en el cuerpo, 404 uniforme
  'POST /api/auth/password-reset/request', // 023 (R1, T3738): solicitud publica con 202 neutro; limitada por IP y por correo
  'POST /api/auth/password-reset/confirm', // 023 (R1, T3739): capacidad = token en el cuerpo, 404 uniforme
  'POST /api/auth/email/verification/resend', // 023 (T3810): reenvio con credenciales como el login, 202 neutro
  'POST /api/auth/google/username', // sesion de flujo OAuth (cookie `argos_oauth`), no de usuario
  'GET /api/about',
  'GET /api/about/photo',
  'GET /api/suggestions/roadmap', // 022 (T3312): zona publica «En esto estamos trabajando»; anonima, solo titulos curados
  'GET /api/version',
  'GET /api/public/stats',
  'POST /api/public/visits',
  'POST /api/invitations/email/validate', // 023 (T3628): validacion publica del token de invitacion por correo; capacidad = token en el cuerpo, 404 uniforme
  'GET /api/shared/:token/summary', // capacidad: token de enlace veterinario
  'GET /api/shared/:token/files/:mediaId',
  'POST /api/shared/:token/assistant', // 022 (ai-assistant 0.3.0): asistente del veterinario por enlace; capacidad = token (token invalido = 404 uniforme, probado en asistente-veterinario-022)
  'GET /api/shared/:token/assistant/status',
  'GET /api/shared/:token/pets/:petId/avatar',
  'POST /api/care-links/open', // capacidad: token de cuidador temporal
  'POST /api/care-links/log',
  'POST /api/care-links/log/revert',
  'POST /api/care-links/photo', // 023 (T3693): foto del cuidador por enlace; capacidad por enlace (el token viaja en el cuerpo), sin sesion de usuario; respuesta uniforme sin cuenta (confirmado por Neo 2026-12-13)
  'POST /api/email/unsubscribe', // 023: baja en un clic RFC 8058; token HMAC en la consulta o el cuerpo; 204 o 404 uniforme (confirmado por Neo 2026-12-13)
  'POST /api/email/unsubscribe/validate', // 023: validacion HMAC del token del tema; publico por diseno (confirmado por Neo 2026-12-13)
  'POST /api/email/webhooks/:provider', // 023: autentica por firma del proveedor (no cookie); 202 o 401 uniforme (confirmado por Neo 2026-12-13)
]);
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa99';

function mountedRoutes(tree: string): Array<{ method: string; path: string }> {
  const stack: string[] = [];
  const found: Array<{ method: string; path: string }> = [];
  for (const line of tree.split('\n')) {
    const m = /^((?:[│ ]   )*)[├└]── (\S+) \(([^)]*)\)/.exec(line);
    if (m === null) continue;
    const depth = m[1]!.length / 4;
    stack.length = depth;
    stack[depth] = m[2]!;
    const full = stack.join('');
    if (full.startsWith('/api/admin') || full.endsWith('*')) continue;
    for (const method of m[3]!.split(',').map((x) => x.trim())) if (METHODS.has(method)) found.push({ method, path: full });
  }
  return found;
}

let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

describe('T2536 [REQ-SEC18-001] barrido anonimo de toda la superficie `/api/**` montada (con medios, escena y administracion conectados)', () => {
  it('[REQ-SEC18-001] toda ruta montada fuera de `/api/admin/**` responde 401 ERR-AUTH-UNAUTHENTICATED sin sesion, salvo la lista publica cerrada; y la lista publica no tiene fantasmas', async () => {
    const fixture = sceneFixture({});
    api = await createApi(canonicalState(), { admin: adminKit().admin, scene: fixture.services, media: { storage: new ControlledStorage(() => new Date('2026-11-05T12:00:00.000Z')), limits: DEFAULT_LIMITS } });
    const routes = mountedRoutes(api.app.printRoutes({ commonPrefix: false }));
    expect(routes.length).toBeGreaterThan(100);
    const unprotected: string[] = [];
    const seen = new Set<string>();
    for (const { method, path } of routes) {
      const key = `${method} ${path}`;
      seen.add(key);
      if (PUBLIC_BY_DESIGN.has(key)) continue;
      const url = path.replace(/:[A-Za-z]+/g, UUID);
      const r = await api.call(method, url, { contract: false, ...(method === 'GET' || method === 'DELETE' ? {} : { body: {} }) });
      if (r.status !== 401 || (r.json as { code?: string } | undefined)?.code !== 'ERR-AUTH-UNAUTHENTICATED') unprotected.push(`${key} -> ${r.status}`);
    }
    expect(unprotected).toEqual([]);
    expect([...PUBLIC_BY_DESIGN].filter((key) => !seen.has(key))).toEqual([]);
  });

  it('con un token de sesion inventado (43 caracteres validos) o con una cookie de administracion, el resultado es el mismo 401 (la cookie de admin no abre la API de usuario)', async () => {
    api = await createApi(canonicalState(), { admin: adminKit().admin });
    for (const cookie of ['argos_session=' + 'A'.repeat(43), 'argos_admin_session=' + 'A'.repeat(43), 'argos_session=']) {
      const r = await api.call('GET', '/api/pets', { cookie, contract: false });
      expect([cookie.slice(0, 18), r.status, (r.json as { code?: string }).code]).toEqual([cookie.slice(0, 18), 401, 'ERR-AUTH-UNAUTHENTICATED']);
    }
  });
});

// ---------- (3) Estatico ----------
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sourceFiles(join(dir, entry.name)) : entry.name.endsWith('.ts') ? [join(dir, entry.name)] : []));
}

/** Archivos cuyas rutas `/api` son publicas por diseno o las protege una puerta propia (admin: `admin-gate.ts`; capacidad por token). */
const STATIC_EXEMPT_FILES = ['auth.routes.ts', 'google-auth.routes.ts', 'about.routes.ts', 'suggestions-public.routes.ts', 'version.routes.ts', 'public-metrics.routes.ts', 'email-invitations-public.routes.ts', 'email-verification.routes.ts', 'password-reset.routes.ts', 'shared.routes.ts', 'care-links.routes.ts', 'emergency.routes.ts', 'admin.routes.ts', 'admin-disputes.routes.ts', 'admin-governance.routes.ts', 'scene-worker.routes.ts', 'maintenance-routes.ts', 'ops-routes.ts', 'admin-credential.routes.ts', 'admin-profile.routes.ts'];

/** Exenciones por RUTA (archivo + metodo + ruta), nunca por archivo completo: el resto de `email-lists.routes.ts` (GET y PUT `/api/account/email-subscriptions`) sigue vigilado. */
const STATIC_EXEMPT_ROUTES: ReadonlyArray<{ file: string; route: string; why: string }> = [
  { file: 'email-lists.routes.ts', route: 'POST /api/email/unsubscribe', why: 'baja con un clic (RFC 8058): capacidad por token firmado en el enlace, sin sesion' },
  { file: 'email-lists.routes.ts', route: 'POST /api/email/unsubscribe/validate', why: 'validacion HMAC del token de baja: capacidad por enlace, sin sesion' },
  { file: 'email-lists.routes.ts', route: 'POST /api/email/webhooks/:provider', why: 'webhook del proveedor de correo: autenticado por la firma del proveedor, sin sesion' },
];

/** Rutas `/api` sin `onRequest` en un archivo, descontadas las exenciones por ruta que se le apliquen. */
function missingOnRequest(file: string, text: string, exemptRoutes: ReadonlyArray<{ file: string; route: string }> = STATIC_EXEMPT_ROUTES): string[] {
  const missing: string[] = [];
  const re = /\bapp\.(get|post|put|patch|delete)(?:<[^(]*>)?\(\s*(['"`])(\/api\/[^'"`]*)\2(?=([^]{0,400}))/g; // el cuerpo va en lookahead: asi una declaracion no se "come" a la siguiente (con 400 caracteres consumidos, la ruta vecina quedaba sin vigilar)
  for (const m of text.matchAll(re)) {
    const head = m[4]!.split('async (')[0]!;
    const route = `${m[1]!.toUpperCase()} ${m[3]!}`;
    if (exemptRoutes.some((e) => file.endsWith(e.file) && e.route === route)) continue;
    // `options` es el objeto compartido que ya lleva `onRequest` (notifications.routes.ts); el barrido anonimo dinamico lo confirma.
    if (!/onRequest|,\s*options\s*,/.test(head)) missing.push(`${file}: ${route}`);
  }
  return missing;
}

describe('T2536 [REQ-SEC18-001] cada declaracion `app.<verbo>("/api/...")` de `routes/` lleva su puerta de sesion `onRequest` (analisis estatico)', () => {
  it('ninguna ruta con literal `/api/**` fuera de los archivos publicos por diseno omite `onRequest`', () => {
    const missing: string[] = [];
    for (const file of sourceFiles('src/infrastructure/http/routes')) {
      if (STATIC_EXEMPT_FILES.some((name) => file.endsWith(name))) continue;
      missing.push(...missingOnRequest(file, readFileSync(file, 'utf8')));
    }
    expect(missing).toEqual([]);
  });

  it('oraculo de sensibilidad: sin exenciones, email-lists.routes.ts marca solo las 3 rutas publicas; quitando `onRequest` a GET y PUT `/api/account/email-subscriptions` tambien se marcan', () => {
    const file = 'src/infrastructure/http/routes/email-lists.routes.ts';
    const text = readFileSync(file, 'utf8');
    expect(missingOnRequest(file, text, []).sort()).toEqual(STATIC_EXEMPT_ROUTES.map((e) => `${file}: ${e.route}`).sort());
    const mutated = text.replace(/(app\.(?:get|put)\('\/api\/account\/email-subscriptions',\s*)\{ onRequest \}/g, '$1{}');
    expect(mutated).not.toBe(text);
    expect(missingOnRequest(file, mutated)).toEqual([`${file}: GET /api/account/email-subscriptions`, `${file}: PUT /api/account/email-subscriptions`]);
  });
});
