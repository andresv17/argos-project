/**
 * Rutas de Gestión de usuarios de `/admin` (023, Bloque C, #164; contrato `admin-users` 0.1.0 APPROVED por Neo, T3572): `/api/admin/users*` y `/api/admin/signup-requests/accepted`. Solo con `argos_admin_session` (404 uniforme sin ella;
 * la puerta única de 011 aplica el registro de roles y el 403 de rol). Orden de las mutantes: 403 CSRF (guardia global) -> sesión (404) -> origen ajeno (403) -> referencia inexistente (404) -> esquema (422) -> efecto.
 * Todas las respuestas llevan `Cache-Control: no-store` y CSP restrictiva. Nunca correo, fecha de nacimiento, edad ni contraseña salvo la clave temporal, que sale UNA vez en su propia respuesta.
 *
 * 024 (Bloque B, T3930, admin-users 0.2.0): `GET /api/admin/users/:userRef/quota-resets` (solo lectura, paginado por cursor) y `lastActiveAt` en la lista y el detalle (SUPER_ADMIN y OPERATOR).
 *
 * @implements REQ-USR24-004, REQ-USR24-007, REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-006, REQ-USR23-007, REQ-USR23-009, REQ-USR23-010, REQ-USR23-011, INV-023-001
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { DomainError } from '../../../generated/index.ts';
import { adminSessionOfRequest } from '../admin-session-context.ts';
import { jsonBody } from '../request-input.ts';
import { ADMIN_API_CONTENT_SECURITY_POLICY, hasForeignOrigin, uniformNotFound } from './admin.routes.ts';
import type { AdminGovernanceRateLimiter, GovernanceRateScope } from '../admin-governance-rate-limit.ts';
import type { RouteContext } from './use-cases.ts';
import type { AdminActor } from '../../../application/use-cases/admin-users-use-cases.ts';

export function registerAdminUsersRoutes(app: FastifyInstance, { useCases }: Pick<RouteContext, 'useCases'>, limiter: AdminGovernanceRateLimiter): void {
  const noStore = (reply: FastifyReply): FastifyReply => reply.header('cache-control', 'no-store').header('content-security-policy', ADMIN_API_CONTENT_SECURITY_POLICY).header('x-content-type-options', 'nosniff');
  const gate = (write: boolean) => async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    if (adminSessionOfRequest(request) === undefined) return uniformNotFound(reply);
    if (write && hasForeignOrigin(request)) throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'Origin');
    return undefined;
  };
  /** Administrador de la petición (la puerta única ya validó sesión y rol desde la base). */
  const actor = (request: FastifyRequest): AdminActor => {
    const session = adminSessionOfRequest(request);
    if (session === undefined) throw new Error('La puerta de administracion no resolvio la sesion.');
    return { adminId: session.adminId, role: session.role };
  };
  /** Limite 429 por accion, administrador e IP (cupo de la baja, 10/15 min): tras la puerta (sesion, origen) y ANTES del efecto; cuenta tambien los intentos que fallaran. */
  const limited = (scope: GovernanceRateScope) => async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    const denied = await gate(true)(request, reply);
    if (denied !== undefined) return denied;
    const { adminId } = actor(request);
    limiter.consume(scope, adminId, request.ip);
    return undefined;
  };

  /** Lectura con limite 429 holgado (024, trinity MEDIA-1): puerta de sesion (sin origen, es GET) y luego el cupo por administrador e IP. */
  const limitedRead = (scope: GovernanceRateScope) => async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    const denied = await gate(false)(request, reply);
    if (denied !== undefined) return denied;
    limiter.consume(scope, actor(request).adminId, request.ip);
    return undefined;
  };

  app.get<{ Querystring: { q?: unknown; status?: unknown; cursor?: unknown; limit?: unknown } }>('/api/admin/users', { onRequest: gate(false) }, async (request, reply) =>
    noStore(reply).status(200).send(await useCases.adminListUsers.execute(request.query, actor(request))),
  );
  app.get<{ Params: { userRef: string } }>('/api/admin/users/:userRef', { onRequest: gate(false) }, async (request, reply) => noStore(reply).status(200).send(await useCases.adminGetUser.execute(request.params.userRef, actor(request))));
  app.get<{ Params: { userRef: string }; Querystring: { cursor?: unknown; limit?: unknown } }>('/api/admin/users/:userRef/quota-resets', { onRequest: limitedRead('USER_QUOTA_RESETS_READ') }, async (request, reply) =>
    noStore(reply).status(200).send(await useCases.adminListUserQuotaResets.execute(actor(request), request.params.userRef, request.query)),
  );
  // 024 (T4136, admin-usage-stats 0.1.0): totales agregados por metrica y dia; rol por la puerta unica (SUPPORT 403); 429 y no-store; sin identificadores de persona (INV-024-003).
  app.get<{ Querystring: { from?: unknown; to?: unknown; granularity?: unknown } }>('/api/admin/stats/usage', { onRequest: limitedRead('USAGE_STATS_READ') }, async (request, reply) =>
    noStore(reply).status(200).send(await useCases.adminUsageStats.execute(request.query)),
  );
  app.get('/api/admin/signup-requests/accepted', { onRequest: gate(false) }, async (_request, reply) => noStore(reply).status(200).send(await useCases.adminListAcceptedSignups.execute()));

  app.post<{ Params: { userRef: string }; Body: unknown }>('/api/admin/users/:userRef/quota/reset', { onRequest: limited('USER_QUOTA_RESET') }, async (request, reply) => {
    await useCases.adminResetUserQuota.execute(actor(request), request.params.userRef, jsonBody(request.body));
    return noStore(reply).status(200).send({});
  });
  app.post<{ Params: { userRef: string } }>('/api/admin/users/:userRef/sessions/revoke', { onRequest: limited('USER_SESSIONS_REVOKE') }, async (request, reply) => {
    await useCases.adminRevokeUserSessions.execute(actor(request), request.params.userRef);
    return noStore(reply).status(200).send({});
  });
  app.post<{ Params: { userRef: string } }>('/api/admin/users/:userRef/unlock', { onRequest: limited('USER_UNLOCK') }, async (request, reply) => {
    await useCases.adminUnlockUser.execute(actor(request), request.params.userRef);
    return noStore(reply).status(200).send({});
  });
  // `password-reset` vive en admin-governance.routes.ts (step-up `reset_password`, admin-users 0.1.2).
}
