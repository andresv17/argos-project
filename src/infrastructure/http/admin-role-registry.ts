/**
 * REGISTRO CENTRAL de roles por ruta de `/api/admin/*` (feature 011, ADR-011-01, H-7, REQ-ADM11-003): el ÚNICO módulo de `infrastructure/http/` que declara `método + ruta -> roles` (o el marcador
 * `PUBLIC_PRE_SESSION`, solo el inicio y el callback de Google). Es la copia en código de la matriz `x-sdd-role-matrix` de `admin.openapi.yaml` 1.8.0 y la prueba meta de T1525 compara ambas con las
 * rutas realmente montadas. DENY-BY-DEFAULT: una ruta `/api/admin/*` montada y ausente de este registro se rechaza con el 404 uniforme; un rol fuera del conjunto de la ruta recibe 403
 * `ERR-ADM11-ROLE-NOT-AUTHORIZED` antes de leer el cuerpo. Los roles se comparan por IGUALDAD EXACTA del tipo nominal `PlatformRole` (H-8), nunca por subcadena.
 *
 * `SUPER_ADMIN` figura en toda fila. `SUPPORT`: solo aprobaciones, `session` y `me`. `OPERATOR`: lo anterior más parámetros, reinicio de cuota y Acerca de.
 *
 * @implements REQ-ADM11-003, REQ-ADM11-002, INV-ADM11-001, SC-011-021, EDGE-009-008
 */

import { OPERATOR, SUPER_ADMIN, SUPPORT, type PlatformRole } from '../../domain/admin/platform-role.ts';

/** Marcador de una ruta anterior a la sesión (acceso con Google): sin sesión ni rol. */
export const PUBLIC_PRE_SESSION = 'PUBLIC_PRE_SESSION';

type Access = typeof PUBLIC_PRE_SESSION | readonly PlatformRole[];
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface AdminRouteEntry {
  readonly method: Method;
  /** Ruta en la forma del contrato OpenAPI (`{param}`). */
  readonly path: string;
  readonly access: Access;
}

const ALL_ROLES: readonly PlatformRole[] = [SUPER_ADMIN, OPERATOR, SUPPORT];
const OPERATIONS: readonly PlatformRole[] = [SUPER_ADMIN, OPERATOR];
const SUPER_ONLY: readonly PlatformRole[] = [SUPER_ADMIN];

export const ADMIN_ROUTE_REGISTRY: readonly AdminRouteEntry[] = [
  { method: 'GET', path: '/api/admin/auth/google/start', access: PUBLIC_PRE_SESSION },
  { method: 'GET', path: '/api/admin/auth/google/callback', access: PUBLIC_PRE_SESSION },
  { method: 'GET', path: '/api/admin/session', access: ALL_ROLES },
  { method: 'DELETE', path: '/api/admin/session', access: ALL_ROLES },
  { method: 'GET', path: '/api/admin/me', access: ALL_ROLES },
  { method: 'GET', path: '/api/admin/me/avatar', access: ALL_ROLES }, // 021 (#139, admin-profile.openapi.yaml 0.1.0)
  // 021 (Bloque O, anexo admin-credentials-annex.md; contrato `admin-credentials` pendiente, T3111): acceso con usuario y contraseña, cambio de contraseña y credencial del raíz.
  { method: 'POST', path: '/api/admin/auth/password/login', access: PUBLIC_PRE_SESSION },
  { method: 'POST', path: '/api/admin/session/password', access: ALL_ROLES },
  { method: 'POST', path: '/api/admin/me/credential', access: SUPER_ONLY }, // además, solo el raíz con sesión de Google (manejador)
  // 021 (Bloque I-bis, REQ-ADM21-005..007; esquema `admin-profile`; OpenAPI de /admin/profile pendiente): perfil propio editable, foto propia y cierre de las demás sesiones; los tres roles, sujeto = sesión.
  { method: 'GET', path: '/api/admin/profile', access: ALL_ROLES },
  { method: 'PUT', path: '/api/admin/profile', access: ALL_ROLES },
  { method: 'GET', path: '/api/admin/profile/avatar', access: ALL_ROLES },
  { method: 'PUT', path: '/api/admin/profile/avatar', access: ALL_ROLES },
  { method: 'DELETE', path: '/api/admin/profile/avatar', access: ALL_ROLES },
  { method: 'POST', path: '/api/admin/session/revoke-others', access: ALL_ROLES },
  // 021 (Bloque P, #139; admin-notifications.openapi.yaml 0.1.0): estado leido de la campana; los tres roles, sujeto = sesion.
  { method: 'GET', path: '/api/admin/notifications/read-state', access: ALL_ROLES },
  { method: 'PUT', path: '/api/admin/notifications/read', access: ALL_ROLES },
  { method: 'GET', path: '/api/admin/pending-count', access: ALL_ROLES },
  { method: 'GET', path: '/api/admin/registrations', access: ALL_ROLES },
  { method: 'POST', path: '/api/admin/registrations/{registrationId}/approve', access: ALL_ROLES },
  { method: 'POST', path: '/api/admin/registrations/{registrationId}/reject', access: ALL_ROLES },
  { method: 'GET', path: '/api/admin/parameters', access: OPERATIONS },
  { method: 'PUT', path: '/api/admin/parameters/{key}', access: OPERATIONS },
  { method: 'POST', path: '/api/admin/parameters/scene-quota/reset', access: OPERATIONS },
  // 023 (T3617, admin-parameters 1.15.0): reinicio de cuota de administradores; solo SUPER_ADMIN (reinicia a todos los SUPER_ADMIN, nunca a usuarios).
  { method: 'POST', path: '/api/admin/ai/quota/reset', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/suggestions/quota/reset', access: SUPER_ONLY },
  // 023 (R5, T3768, admin-novedades-notice 0.1.0): aviso de Novedades por correo; solo SUPER_ADMIN, sin step-up.
  { method: 'POST', path: '/api/admin/email/novedades-notice', access: SUPER_ONLY },
  // 017 (T2412, scene-limits.openapi.yaml 0.1.0): limites de escenas; mismo conjunto que los parametros de 009 (SUPER_ADMIN y OPERATOR).
  { method: 'GET', path: '/api/admin/scene-limits', access: OPERATIONS },
  { method: 'PUT', path: '/api/admin/scene-limits/{key}', access: OPERATIONS },
  { method: 'POST', path: '/api/admin/scene-limits/preview', access: OPERATIONS },
  { method: 'GET', path: '/api/admin/about', access: OPERATIONS },
  { method: 'PUT', path: '/api/admin/about', access: OPERATIONS },
  { method: 'PUT', path: '/api/admin/about/photo', access: OPERATIONS },
  { method: 'DELETE', path: '/api/admin/about/photo', access: OPERATIONS }, // 020 (T2776)
  { method: 'GET', path: '/api/admin/administrators', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/administrators', access: SUPER_ONLY },
  { method: 'PUT', path: '/api/admin/administrators/{adminId}/role', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/administrators/{adminId}/disable', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/administrators/{adminId}/reactivate', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/administrators/{adminId}/reinvite', access: SUPER_ONLY },
  // 015 (T2075, admin-governance.openapi.yaml 0.3.0): person_id y step-up de gobernanza; SOLO SUPER_ADMIN (la raíz se exige además en el manejador); OPERATOR y SUPPORT quedan fuera.
  { method: 'GET', path: '/api/admin/administrators/persons', access: SUPER_ONLY },
  { method: 'PUT', path: '/api/admin/administrators/{adminId}/person-id', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/governance/step-up', access: SUPER_ONLY },
  // 015 (T2077): arbitraje por administrador único; SUPER_ADMIN y la raíz se exige además en el manejador (lecturas incluidas).
  { method: 'GET', path: '/api/admin/disputes/{disputeId}/solo-arbitration', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/disputes/{disputeId}/solo-arbitration', access: SUPER_ONLY },
  { method: 'DELETE', path: '/api/admin/disputes/{disputeId}/solo-arbitration', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/disputes/{disputeId}/solo-arbitration/execute', access: SUPER_ONLY },
  // 015 (T2094, public-metrics.openapi.yaml 0.2.2): visitas por fuente y QR promocionales; lectura para los tres roles (el QR no escribe estado).
  { method: 'GET', path: '/api/admin/promo/visits', access: ALL_ROLES },
  { method: 'POST', path: '/api/admin/promo/qr', access: ALL_ROLES },
  // 012 (T1636, admin-disputes.openapi.yaml): cola de disputas y arbitraje; SUPPORT queda fuera (deny-by-default).
  { method: 'GET', path: '/api/admin/disputes', access: OPERATIONS },
  { method: 'GET', path: '/api/admin/disputes/{disputeId}', access: OPERATIONS },
  { method: 'GET', path: '/api/admin/disputes/{disputeId}/evidence/{evidenceId}', access: OPERATIONS },
  { method: 'POST', path: '/api/admin/disputes/{disputeId}/extend-freeze', access: OPERATIONS },
  { method: 'POST', path: '/api/admin/disputes/{disputeId}/step-up', access: OPERATIONS },
  { method: 'POST', path: '/api/admin/disputes/{disputeId}/resolve', access: OPERATIONS },
  { method: 'POST', path: '/api/admin/disputes/{disputeId}/confirm', access: OPERATIONS },
  { method: 'POST', path: '/api/admin/disputes/{disputeId}/cancel-execution', access: OPERATIONS },
  { method: 'POST', path: '/api/admin/disputes/{disputeId}/close-moot', access: OPERATIONS },
  // 022 (suggestions 0.2.0 APPROVED, Neo 2026-12-08, D1): las 12 operaciones de gestion de sugerencias son solo PLATFORM_ADMIN = SUPER_ADMIN de 011 (mapeo derivado por /architect, a confirmar por Neo); otro rol de administracion recibe 403 ERR-SUG-ADMIN-FORBIDDEN (ver admin-gate.ts).
  { method: 'GET', path: '/api/admin/suggestions', access: SUPER_ONLY },
  { method: 'GET', path: '/api/admin/suggestions/{groupId}', access: SUPER_ONLY },
  { method: 'PATCH', path: '/api/admin/suggestions/{groupId}', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/suggestions/{groupId}/merge', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/suggestions/items/{suggestionId}/move', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/suggestions/cleanup', access: SUPER_ONLY }, // 022 (suggestions 0.3.0): limpieza de la bandeja
  // 022 (T3314): personajes de presentacion y cabecera de sugerencias.
  { method: 'GET', path: '/api/admin/suggestions/operators', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/suggestions/operators', access: SUPER_ONLY },
  { method: 'PATCH', path: '/api/admin/suggestions/operators/{operatorId}', access: SUPER_ONLY },
  { method: 'DELETE', path: '/api/admin/suggestions/operators/{operatorId}', access: SUPER_ONLY },
  { method: 'PUT', path: '/api/admin/suggestions/operators/{operatorId}/photo', access: SUPER_ONLY },
  { method: 'GET', path: '/api/admin/suggestions/header', access: SUPER_ONLY },
  { method: 'PUT', path: '/api/admin/suggestions/header/photo', access: SUPER_ONLY },
  // 023 (Bloque C, #164; admin-users 0.1.0 + admin-governance 0.4.0, firmados por Neo T3572): Gestion de usuarios. Lectura: SUPER_ADMIN y OPERATOR (mapeo derivado del «ADMIN» de D23-11; a confirmar por Neo); acciones: solo SUPER_ADMIN
  // (baja con step-up y la raiz; el historial de aceptados vive en Solicitudes, igual que sus aprobaciones: los tres roles).
  { method: 'GET', path: '/api/admin/users', access: OPERATIONS },
  { method: 'GET', path: '/api/admin/users/{userRef}', access: OPERATIONS },
  { method: 'GET', path: '/api/admin/stats/usage', access: OPERATIONS }, // 024 (T4136, admin-usage-stats 0.1.0): totales agregados; SUPPORT = 403
  { method: 'GET', path: '/api/admin/users/{userRef}/quota-resets', access: OPERATIONS }, // 024 (T3930, admin-users 0.2.0): historial de reinicios de cuota; SUPPORT = 403
  { method: 'POST', path: '/api/admin/users/{userRef}/quota/reset', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/users/{userRef}/deactivate', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/users/{userRef}/password-reset', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/users/{userRef}/sessions/revoke', access: SUPER_ONLY },
  { method: 'POST', path: '/api/admin/users/{userRef}/unlock', access: SUPER_ONLY },
  { method: 'GET', path: '/api/admin/signup-requests/accepted', access: ALL_ROLES },
];

/** Resultado de consultar el registro para una ruta montada. */
export type AdminRouteAccess = { readonly pre_session: true } | { readonly pre_session: false; allows(role: PlatformRole): boolean };

/** Forma de una ruta sin los nombres de sus parámetros (`{id}` de OpenAPI y `:id` de Fastify coinciden). */
const shapeOf = (path: string): string => path.replace(/\{[A-Za-z]+\}|:[A-Za-z]+/g, ':p');

const INDEX: ReadonlyMap<string, AdminRouteEntry> = new Map(ADMIN_ROUTE_REGISTRY.map((entry) => [`${entry.method} ${shapeOf(entry.path)}`, entry]));

function allowsRole(allowed: readonly PlatformRole[], role: PlatformRole): boolean {
  for (const candidate of allowed) {
    if (candidate === role) return true;
  }
  return false;
}

/**
 * Acceso declarado para `método + ruta montada` (la forma `routeOptions.url` de Fastify); `undefined` si la ruta no figura en el registro (deny-by-default). HEAD se declara como GET.
 */
export function adminRouteAccess(method: string, routeUrl: string): AdminRouteAccess | undefined {
  const entry = INDEX.get(`${method === 'HEAD' ? 'GET' : method} ${shapeOf(routeUrl)}`);
  if (entry === undefined) return undefined;
  if (entry.access === PUBLIC_PRE_SESSION) return { pre_session: true };
  const allowed = entry.access;
  return { pre_session: false, allows: (role) => allowsRole(allowed, role) };
}
