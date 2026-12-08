/**
 * Rutas del asistente de IA del dueno (022, T3269; contrato `ai-assistant` 0.1.0): `POST /api/pets/:petId/assistant`, `GET /api/assistant/status`, `GET`/`POST /api/assistant/consent` y `POST /api/assistant/consent/withdraw` (0.2.0, retiro; 200 aun con la funcion apagada). Sesion de usuario
 * (una sesion de /api/admin es 401), CSRF en las mutaciones (guardia global), limitador de abuso por usuario y por IP efectiva ANTES de tocar la base, y TODA respuesta con `Cache-Control: no-store`
 * (la pregunta y la respuesta son datos de salud: nunca se cachean ni se guardan en el navegador). NO se registran cuerpos. Solo existen con `deps.ai`; sin el, 404 uniforme del servidor.
 *
 * @implements REQ-IAD22-001, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-007, REQ-IAD22-011, INV-022-002, INV-022-004
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { requireSession } from '../plugins/session-auth.ts';
import { jsonBody } from '../request-input.ts';
import type { SceneRateLimiter } from '../scene-rate-limit.ts';
import type { RouteContext } from './use-cases.ts';

export const AI_PATH = /^\/api\/(?:assistant\/(?:status|consent(?:\/withdraw)?)|pets\/[^/?]+\/assistant)(?:[/?]|$)/;

export function registerAiAssistantRoutes(app: FastifyInstance, { useCases }: RouteContext, limiter: SceneRateLimiter): void {
  const onRequest = requireSession(useCases.authenticate);
  app.addHook('onSend', async (request, reply, payload) => {
    if (AI_PATH.test(request.url.split('?')[0] ?? request.url)) {
      reply.header('cache-control', 'no-store');
      reply.header('referrer-policy', 'no-referrer');
      reply.header('x-content-type-options', 'nosniff');
    }
    return payload;
  });
  const askLimited = async (request: FastifyRequest): Promise<void> => {
    limiter.consume('AI_ASK_IP', `ip:${request.ip}`);
    limiter.consume('AI_ASK', request.userId);
  };
  const consentLimited = async (request: FastifyRequest): Promise<void> => limiter.consume('AI_CONSENT', request.userId);

  app.post<{ Params: { petId: string } }>('/api/pets/:petId/assistant', { onRequest: [onRequest, askLimited] }, async (request) =>
    useCases.askPetAssistant.execute(request.userId, request.params.petId, jsonBody(request.body)),
  );
  app.get('/api/assistant/status', { onRequest }, async (request) => useCases.getAssistantStatus.execute(request.userId));
  app.get('/api/assistant/consent', { onRequest }, async (request) => useCases.getAssistantConsent.execute(request.userId));
  app.post('/api/assistant/consent', { onRequest: [onRequest, consentLimited] }, async (request) => useCases.grantAssistantConsent.execute(request.userId, jsonBody(request.body)));
  app.post('/api/assistant/consent/withdraw', { onRequest: [onRequest, consentLimited] }, async (request) => useCases.withdrawAssistantConsent.execute(request.userId, jsonBody(request.body)));
}
