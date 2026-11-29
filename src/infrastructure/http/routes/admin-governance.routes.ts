/**
 * Rutas de gobernanza de `/admin` (Feature 015, Bloque F, T2075, GH #91; `contracts/openapi/admin-governance.openapi.yaml` 0.3.0 APPROVED): `listAdministratorPersons`, `createGovernanceStepUp` y `setAdministratorPersonId`.
 * Las rutas del arbitraje solitario (`/disputes/{id}/solo-arbitration`) llegan con T2077 y comparten estos limitadores y el almacén de grants.
 * ORDEN de la frontera: `X-Argos-Request` (403, guarda CSRF global) -> sesión (404 uniforme) -> rol (403, puerta única) -> SOLO raíz (403 de rol) -> límite 429 por administrador e IP ANTES de leer el cuerpo ni
 * reverificar o consumir el grant (cuenta los fallidos) -> origen ajeno / grant (403 genérico sin código, UN solo uso, consumido aunque falle la precondición) -> existencia (404 uniforme) -> esquema (422) -> precondición (409).
 * Todas las respuestas, también los errores de la puerta, llevan `Cache-Control: no-store`. El valor completo del `person_id` sale UNA sola vez (respuesta 200 de `setAdministratorPersonId`).
 *
 * @implements REQ-ADM15-002, INV-ADM15-002, INV-ADM15-004, INV-ADM15-006, TRI-F-01, TRI-F-05, TRI-F-06, TRI-F-21, TRI-F-22, TRI-F-23, TRI-F-28, TRI-F-29, TRI-F-30, M-1, M-2
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { DomainError } from '../../../generated/index.ts';
import { DomainError as DomainErrorV37 } from '../../../generated/v37/index.ts';
import { GOVERNANCE_STEP_UP_ACTIONS, GovernanceNotFoundError, type GovernanceActor, type GovernanceStepUpAction } from '../../../application/use-cases/admin-governance-use-cases.ts';
import type { CareRateLimitedError } from '../care-rate-limit.ts';
import { AdminForbiddenError } from '../../../application/use-cases/chip-dispute-admin-use-cases.ts';
import { hashSessionToken } from '../../../domain/auth/session-policy.ts';
import { AdminGovernanceRateLimiter } from '../admin-governance-rate-limit.ts';
import { AdminGovernanceStepUpStore } from '../admin-governance-stepup-store.ts';
import { adminSessionOfRequest } from '../admin-session-context.ts';
import { PROBLEM_CONTENT_TYPE, requestPath } from '../plugins/problem-details.ts';
import { jsonBody } from '../request-input.ts';
import { adminSessionTokenOf, hasForeignOrigin, uniformNotFound } from './admin.routes.ts';
import type { RouteContext } from './use-cases.ts';

const OPAQUE_ID = /^[A-Za-z0-9_-]{8,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const invalid = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La petición no cumple el formato esperado.', field);

/** `instance` CONSTANTE del 429: sin la ruta ni el identificador del administrador (el 429 no revela nada más que el código del catálogo). */
const RATE_LIMITED_INSTANCE = '/governance';
const GOVERNANCE_ROUTES = ['/api/admin/administrators/persons', '/api/admin/administrators/:adminId/person-id', '/api/admin/governance/step-up'];

/** Objeto JSON sin campos fuera de la lista (`additionalProperties: false`); cuerpo ausente o no objeto = 422 (sin repetir el valor recibido). */
function strictBody(body: unknown, allowed: readonly string[]): Record<string, unknown> {
  const parsed = jsonBody(body);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw invalid('body');
  const extra = Object.keys(parsed).find((key) => !allowed.includes(key));
  if (extra !== undefined) throw invalid('body');
  return parsed as Record<string, unknown>;
}

/**
 * `Cache-Control: no-store` desde la entrada de la petición para que lo lleven TAMBIÉN los rechazos de la puerta única (403 de rol) y los 404/422/409. DEBE registrarse ANTES de `registerAdminGate`
 * (los hooks globales corren en orden de registro). Solo marca las rutas de gobernanza montadas.
 */
export function registerAdminGovernanceNoStore(app: FastifyInstance): void {
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply): Promise<undefined> => {
    const routeUrl = request.routeOptions.url;
    if (routeUrl !== undefined && GOVERNANCE_ROUTES.includes(routeUrl)) reply.header('cache-control', 'no-store');
    return undefined;
  });
}

/** @implements REQ-ADM15-002, INV-ADM15-004, INV-ADM15-006 */
export function registerAdminGovernanceRoutes(
  app: FastifyInstance,
  { useCases }: RouteContext,
  limiter: AdminGovernanceRateLimiter,
  stepUps: AdminGovernanceStepUpStore = new AdminGovernanceStepUpStore(),
): void {
  const noStore = (reply: FastifyReply): FastifyReply => reply.header('cache-control', 'no-store');
  const forbidden = (request: FastifyRequest, reply: FastifyReply): FastifyReply => noStore(reply).status(403).type(PROBLEM_CONTENT_TYPE).send({ type: 'about:blank', title: 'Forbidden', status: 403, instance: requestPath(request) });

  /** 429 `ERR-RATE-LIMITED` con `Retry-After`, sin caché y con `instance` constante. */
  const consume = (reply: FastifyReply, scope: 'STEP_UP' | 'PERSON_ID', actor: GovernanceActor, ip: string): boolean => {
    try {
      limiter.consume(scope, actor.adminId, ip); // M-2: ANTES de la reverificación y del consumo del grant, contando los intentos fallidos
      return true;
    } catch (error) {
      if ((error as { code?: unknown }).code !== 'ERR-RATE-LIMITED') throw error;
      const limited = error as CareRateLimitedError;
      noStore(reply).header('retry-after', String(limited.retryAfterSeconds)).status(429).type(PROBLEM_CONTENT_TYPE).send(limited.toProblemDetails(RATE_LIMITED_INSTANCE));
      return false;
    }
  };

  /** Raíz autenticado o `null` (sin sesión: 404 uniforme). Un SUPER_ADMIN no raíz u otro rol recibe el mismo 403 de rol de la puerta única, sin consumir el límite. */
  const rootActor = (request: FastifyRequest): GovernanceActor | null => {
    const session = adminSessionOfRequest(request);
    if (session === undefined) return null;
    if (session.role !== 'SUPER_ADMIN' || !session.isRoot) throw new DomainErrorV37('ERR-ADM11-ROLE-NOT-AUTHORIZED');
    return { adminId: session.adminId, role: session.role, isRoot: session.isRoot };
  };

  const sessionHashOf = (request: FastifyRequest): string => hashSessionToken(adminSessionTokenOf(request) ?? '');

  /** Traduce el 404 uniforme y el 403 genérico; el resto sigue al manejador de errores. */
  const guarded = async (request: FastifyRequest, reply: FastifyReply, work: () => Promise<unknown>): Promise<FastifyReply> => {
    try {
      return noStore(reply).status(200).send(await work());
    } catch (error) {
      if (error instanceof GovernanceNotFoundError) return noStore(uniformNotFound(reply));
      if (error instanceof AdminForbiddenError) return forbidden(request, reply);
      throw error;
    }
  };

  app.get('/api/admin/administrators/persons', async (request, reply) => {
    const actor = rootActor(request);
    if (actor === null) return uniformNotFound(reply);
    return guarded(request, reply, () => useCases.adminListPersons.execute(actor));
  });

  app.post<{ Body: unknown }>('/api/admin/governance/step-up', async (request, reply) => {
    const actor = rootActor(request);
    if (actor === null) return uniformNotFound(reply);
    if (!consume(reply, 'STEP_UP', actor, request.ip)) return reply;
    if (hasForeignOrigin(request)) return forbidden(request, reply);
    const body = strictBody(request.body, ['action', 'targetId']);
    const action = body['action'];
    if (typeof action !== 'string' || !(GOVERNANCE_STEP_UP_ACTIONS as readonly string[]).includes(action)) throw invalid('action');
    const targetId = body['targetId'];
    if (typeof targetId !== 'string' || !UUID.test(targetId)) throw invalid('targetId');
    return guarded(request, reply, async () => {
      await useCases.adminAuthorizeGovernanceStepUp.execute(actor, action as GovernanceStepUpAction, targetId);
      return stepUps.issue({ adminId: actor.adminId, targetId, action: action as GovernanceStepUpAction, sessionHash: sessionHashOf(request) }, useCases.nowIso());
    });
  });

  app.put<{ Params: { adminId: string }; Body: unknown }>('/api/admin/administrators/:adminId/person-id', async (request, reply) => {
    const actor = rootActor(request);
    if (actor === null) return uniformNotFound(reply);
    if (!consume(reply, 'PERSON_ID', actor, request.ip)) return reply;
    if (hasForeignOrigin(request)) return forbidden(request, reply);
    const targetId = request.params.adminId;
    if (!UUID.test(targetId)) return noStore(uniformNotFound(reply));
    const body = strictBody(request.body, ['personId', 'stepUpGrantId', 'reason']);
    const grantId = body['stepUpGrantId'];
    if (typeof grantId !== 'string' || !OPAQUE_ID.test(grantId)) throw invalid('stepUpGrantId');
    return guarded(request, reply, async () => {
      stepUps.claim(grantId, { adminId: actor.adminId, targetId, action: 'set_person_id', sessionHash: sessionHashOf(request) }, useCases.nowIso());
      return useCases.adminSetPersonId.execute(actor, targetId, { personId: body['personId'], reason: body['reason'] });
    });
  });
}
