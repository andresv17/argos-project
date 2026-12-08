/**
 * Rutas de Sugerencias de usuarios (022, T3312; contrato `suggestions` 0.1.0): `GET /api/suggestions/config` y `POST /api/suggestions` (la zona publica `roadmap` vive en `suggestions-public.routes.ts`).
 * Sesion de usuario (una sesion de /api/admin es 401), CSRF en la mutacion (guardia global), limitador de abuso ANTES de tocar la base y TODA respuesta con `Cache-Control: no-store`.
 * Funcion apagada = 404 uniforme (text/plain `Not Found`, el mismo cuerpo que el manejador de rutas inexistentes de /api). NO se registran cuerpos (el texto del usuario es dato personal indirecto).
 *
 * @implements REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, INV-022-003, INV-022-005
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { SuggestionsDisabledError } from '../../../application/use-cases/suggestions-use-cases.ts';
import { registerSuggestionsPublicRoutes } from './suggestions-public.routes.ts';
import { requireSession } from '../plugins/session-auth.ts';
import { jsonBody } from '../request-input.ts';
import type { SceneRateLimiter } from '../scene-rate-limit.ts';
import type { RouteContext } from './use-cases.ts';

export const SUGGESTIONS_PATH = /^\/api\/suggestions(?:[/?]|$)/;

export function registerSuggestionsRoutes(app: FastifyInstance, { useCases }: RouteContext, limiter: SceneRateLimiter): void {
  registerSuggestionsPublicRoutes(app, { useCases });
  const onRequest = requireSession(useCases.authenticate);
  app.addHook('onSend', async (request, reply, payload) => {
    if (SUGGESTIONS_PATH.test(request.url.split('?')[0] ?? request.url) && reply.statusCode !== 404) {
      reply.header('cache-control', 'no-store');
      reply.header('x-content-type-options', 'nosniff');
    }
    return payload;
  });
  const sendLimited = async (request: FastifyRequest): Promise<void> => {
    limiter.consume('SUGGEST_IP', `ip:${request.ip}`);
    limiter.consume('SUGGEST', request.userId);
  };
  /** Apagado = 404 uniforme del servidor; cualquier otro error sigue al manejador de problemas. */
  const guarded = async (reply: FastifyReply, run: () => Promise<unknown>): Promise<unknown> => {
    try {
      return await run();
    } catch (error) {
      if (error instanceof SuggestionsDisabledError) return reply.status(404).type('text/plain; charset=utf-8').send('Not Found');
      throw error;
    }
  };

  app.get('/api/suggestions/config', { onRequest }, async (request, reply) => guarded(reply, () => useCases.getSuggestionsConfig.execute(request.userId)));
  app.post('/api/suggestions', { onRequest: [onRequest, sendLimited] }, async (request, reply) =>
    guarded(reply, async () => {
      const created = await useCases.createSuggestion.execute(request.userId, jsonBody(request.body));
      return reply.status(201).send(created);
    }),
  );
}
