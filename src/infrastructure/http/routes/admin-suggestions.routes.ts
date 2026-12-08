/**
 * Rutas de administracion de Sugerencias (022, T3313; contrato `suggestions` 0.1.0): `/api/admin/suggestions*`. Solo con `argos_admin_session` (404 uniforme sin ella; la puerta unica de 011 aplica
 * el registro de roles); orden de las mutantes: 403 CSRF (guardia global) -> sesion (404) -> origen ajeno (403) -> grupo inexistente (404) -> 422. Respuestas con `Cache-Control: no-store` y CSP restrictiva.
 * NUNCA se devuelve autor ni correo. No depende de `suggestions.enabled`.
 *
 * @implements REQ-SUG22-006, REQ-SUG22-012, REQ-SUG22-013, EDGE-022-007
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { SUGGESTION_PHOTO_MAX_BYTES } from '../../../application/use-cases/admin-suggestion-operators-use-cases.ts';
import { SuggestionNotFoundError, type AdminListQuery } from '../../../application/use-cases/admin-suggestions-use-cases.ts';
import { DomainError } from '../../../generated/index.ts';
import { adminSessionOfRequest } from '../admin-session-context.ts';
import { PROBLEM_CONTENT_TYPE, requestPath } from '../plugins/problem-details.ts';
import { jsonBody, rawBody } from '../request-input.ts';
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

  /** Administrador de la peticion (la puerta unica ya valido sesion y rol; el rol nunca llega al caso de uso). */
  const actor = (request: FastifyRequest): string => {
    const session = adminSessionOfRequest(request);
    if (session === undefined) throw new Error('La puerta de administracion no resolvio la sesion.');
    return session.adminId;
  };

  /** Cuerpo crudo de una foto: mas de 512 KiB = 413 (`ERR-SCHEMA-VALIDATION-FAILED`, contrato); el resto de la politica la aplica el caso de uso (422). */
  const photoBytes = (request: FastifyRequest, reply: FastifyReply): Uint8Array | null => {
    const bytes = rawBody(request.body);
    if (bytes.length <= SUGGESTION_PHOTO_MAX_BYTES) return bytes;
    noStore(reply).status(413).type(PROBLEM_CONTENT_TYPE).send({ ...new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La foto supera los 512 KiB.', null).toProblemDetails(requestPath(request)), status: 413 });
    return null;
  };
  const PHOTO_BODY_LIMIT = 2 * 1024 * 1024;

  app.get('/api/admin/suggestions/operators', { onRequest: adminGate(false) }, async (_request, reply) => guarded(reply, () => useCases.listAdminSuggestionOperators.execute()));
  app.post('/api/admin/suggestions/operators', { onRequest: adminGate(true) }, async (request, reply) => guarded(reply, () => useCases.createAdminSuggestionOperator.execute(actor(request), jsonBody(request.body)), 201));
  app.patch<{ Params: { operatorId: string } }>('/api/admin/suggestions/operators/:operatorId', { onRequest: adminGate(true) }, async (request, reply) =>
    guarded(reply, () => useCases.updateAdminSuggestionOperator.execute(actor(request), request.params.operatorId, jsonBody(request.body))),
  );
  app.delete<{ Params: { operatorId: string } }>('/api/admin/suggestions/operators/:operatorId', { onRequest: adminGate(true) }, async (request, reply) =>
    guarded(reply, () => useCases.deleteAdminSuggestionOperator.execute(actor(request), request.params.operatorId), 204),
  );
  app.put<{ Params: { operatorId: string } }>('/api/admin/suggestions/operators/:operatorId/photo', { onRequest: adminGate(true), bodyLimit: PHOTO_BODY_LIMIT }, async (request, reply) => {
    const bytes = photoBytes(request, reply);
    return bytes === null ? reply : guarded(reply, () => useCases.putAdminSuggestionOperatorPhoto.execute(actor(request), request.params.operatorId, bytes));
  });
  app.get('/api/admin/suggestions/header', { onRequest: adminGate(false) }, async (_request, reply) => guarded(reply, () => useCases.getAdminSuggestionsHeader.execute()));
  app.put('/api/admin/suggestions/header/photo', { onRequest: adminGate(true), bodyLimit: PHOTO_BODY_LIMIT }, async (request, reply) => {
    const bytes = photoBytes(request, reply);
    return bytes === null ? reply : guarded(reply, () => useCases.putAdminSuggestionsHeaderPhoto.execute(actor(request), bytes));
  });

  app.post('/api/admin/suggestions/cleanup', { onRequest: adminGate(true) }, async (request, reply) => guarded(reply, () => useCases.cleanupAdminSuggestions.execute(actor(request), jsonBody(request.body))));
  app.get<{ Querystring: AdminListQuery }>('/api/admin/suggestions', { onRequest: adminGate(false) }, async (request, reply) => guarded(reply, () => useCases.listAdminSuggestionGroups.execute(request.query)));
  app.get<{ Params: { groupId: string } }>('/api/admin/suggestions/:groupId', { onRequest: adminGate(false) }, async (request, reply) => guarded(reply, () => useCases.getAdminSuggestionGroup.execute(request.params.groupId)));
  app.patch<{ Params: { groupId: string } }>('/api/admin/suggestions/:groupId', { onRequest: adminGate(true) }, async (request, reply) =>
    guarded(reply, () => useCases.updateAdminSuggestionGroup.execute(actor(request), request.params.groupId, jsonBody(request.body))),
  );
  app.post<{ Params: { groupId: string } }>('/api/admin/suggestions/:groupId/merge', { onRequest: adminGate(true) }, async (request, reply) =>
    guarded(reply, () => useCases.mergeAdminSuggestionGroup.execute(actor(request), request.params.groupId, jsonBody(request.body))),
  );
  app.post<{ Params: { suggestionId: string } }>('/api/admin/suggestions/items/:suggestionId/move', { onRequest: adminGate(true) }, async (request, reply) =>
    guarded(reply, () => useCases.moveAdminSuggestion.execute(actor(request), request.params.suggestionId, jsonBody(request.body))),
  );
}
