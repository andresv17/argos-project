/**
 * Rutas de administracion de Sugerencias (022, T3313; contrato `suggestions` 0.1.0): `/api/admin/suggestions*`. Solo con `argos_admin_session` (404 uniforme sin ella; la puerta unica de 011 aplica
 * el registro de roles); orden de las mutantes: 403 CSRF (guardia global) -> sesion (404) -> origen ajeno (403) -> grupo inexistente (404) -> 422. Respuestas con `Cache-Control: no-store` y CSP restrictiva.
 * NUNCA se devuelve autor ni correo. No depende de `suggestions.enabled`.
 *
 * @implements REQ-SUG22-006, REQ-SUG22-012, REQ-SUG22-013, EDGE-022-007
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { SuggestionNotFoundError, type AdminListQuery } from '../../../application/use-cases/admin-suggestions-use-cases.ts';
import { DomainError } from '../../../generated/index.ts';
import { adminSessionOfRequest } from '../admin-session-context.ts';
import { jsonBody } from '../request-input.ts';
import { ADMIN_API_CONTENT_SECURITY_POLICY, hasForeignOrigin, uniformNotFound } from './admin.routes.ts';
import type { RouteContext } from './use-cases.ts';

export function registerAdminSuggestionsRoutes(app: FastifyInstance, { useCases }: Pick<RouteContext, 'useCases'>): void {
  const noStore = (reply: FastifyReply): FastifyReply => reply.header('cache-control', 'no-store').header('content-security-policy', ADMIN_API_CONTENT_SECURITY_POLICY).header('x-content-type-options', 'nosniff');
  const adminGate = (write: boolean) => async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    if (adminSessionOfRequest(request) === undefined) return uniformNotFound(reply);
    if (write && hasForeignOrigin(request)) throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'Origin');
    return undefined;
  };
  /** Inexistente = 404 uniforme de /api/admin; lo demas sigue al manejador de problemas. */
  const guarded = async (reply: FastifyReply, run: () => Promise<unknown>, status: 200 | 201 | 204 = 200): Promise<unknown> => {
    try {
      const result = await run();
      return status === 204 ? noStore(reply).status(204).send() : noStore(reply).status(status).send(result);
    } catch (error) {
      if (error instanceof SuggestionNotFoundError) return uniformNotFound(reply);
      throw error;
    }
  };

  app.get<{ Querystring: AdminListQuery }>('/api/admin/suggestions', { onRequest: adminGate(false) }, async (request, reply) => guarded(reply, () => useCases.listAdminSuggestionGroups.execute(request.query)));
  app.get<{ Params: { groupId: string } }>('/api/admin/suggestions/:groupId', { onRequest: adminGate(false) }, async (request, reply) => guarded(reply, () => useCases.getAdminSuggestionGroup.execute(request.params.groupId)));
  app.patch<{ Params: { groupId: string } }>('/api/admin/suggestions/:groupId', { onRequest: adminGate(true) }, async (request, reply) =>
    guarded(reply, () => useCases.updateAdminSuggestionGroup.execute(request.params.groupId, jsonBody(request.body))),
  );
  app.post<{ Params: { groupId: string } }>('/api/admin/suggestions/:groupId/merge', { onRequest: adminGate(true) }, async (request, reply) =>
    guarded(reply, () => useCases.mergeAdminSuggestionGroup.execute(request.params.groupId, jsonBody(request.body))),
  );
  app.post<{ Params: { suggestionId: string } }>('/api/admin/suggestions/items/:suggestionId/move', { onRequest: adminGate(true) }, async (request, reply) =>
    guarded(reply, () => useCases.moveAdminSuggestion.execute(request.params.suggestionId, jsonBody(request.body))),
  );
}
