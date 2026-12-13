/**
 * Rutas de las listas de correo, la baja en un clic y el webhook del proveedor (feature 023, Bloque F, R4, T3761..T3764; contratos `email-subscriptions` 0.1.0 y `email-provider-webhooks` 0.1.0).
 * - `GET/PUT /api/account/email-subscriptions` (sesion; CSRF global).
 * - `POST /api/email/unsubscribe` (publico, sin sesion ni CSRF): token en la consulta (URL de `List-Unsubscribe`, RFC 8058), luego en el JSON del boton de `/baja-correo`, luego en el campo `token` de un form; 204 o el 404 uniforme.
 *   Cualquier cuerpo no reconocido es el mismo 404. Respuestas `no-store` y `Referrer-Policy: no-referrer`.
 * - `POST /api/email/unsubscribe/validate` (publico): solo el nombre del tema.
 * - `POST /api/email/webhooks/:provider` (publico; autentica la firma, no la cookie): 202 o el 401 uniforme; cuerpo <= 64 KB.
 *
 * @implements REQ-INV23-021, REQ-INV23-023, REQ-INV23-024, INV-023-013, EDGE-023-028
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { DomainError } from '../../../generated/index.ts';
import { PROBLEM_CONTENT_TYPE, requestPath } from '../plugins/problem-details.ts';
import { UNSUBSCRIBE_TOKEN_MAX_LENGTH } from '../../../domain/email/unsubscribe-token.ts';
import { requireSession } from '../plugins/session-auth.ts';
import { jsonBody, rawBody } from '../request-input.ts';
import type { RouteContext } from './use-cases.ts';

export const EMAIL_WEBHOOK_BODY_LIMIT = 65_536;
export const UNSUBSCRIBE_BODY_LIMIT = 4096;

/** Token de baja del URL (consulta), del JSON o del form, en ese orden; `undefined` si no hay o el cuerpo no se reconoce (no es un 422: todo es el 404 uniforme). */
export function unsubscribeTokenOf(request: FastifyRequest): unknown {
  const query = (request.query ?? {}) as Record<string, unknown>;
  if (typeof query['token'] === 'string' && query['token'].length > 0) return query['token'];
  const bytes = rawBody(request.body);
  if (bytes.byteLength === 0 || bytes.byteLength > 2048) return undefined;
  const type = String(request.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (type === 'application/json') {
      const body = JSON.parse(text) as unknown;
      return typeof body === 'object' && body !== null && !Array.isArray(body) && typeof (body as Record<string, unknown>)['token'] === 'string' ? (body as Record<string, string>)['token'] : undefined;
    }
    if (type === 'application/x-www-form-urlencoded') {
      const value = new URLSearchParams(text).get('token');
      return value === null || value.length > UNSUBSCRIBE_TOKEN_MAX_LENGTH ? undefined : value;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function registerEmailListsRoutes(app: FastifyInstance, { useCases }: RouteContext): void {
  const onRequest = requireSession(useCases.authenticate);
  const noStore = (reply: { header: (name: string, value: string) => unknown }): void => {
    reply.header('cache-control', 'no-store');
    reply.header('referrer-policy', 'no-referrer');
  };

  app.get('/api/account/email-subscriptions', { onRequest }, async (request, reply) => {
    reply.header('cache-control', 'no-store');
    return useCases.getEmailSubscriptions.execute(request.userId);
  });

  app.put('/api/account/email-subscriptions', { onRequest }, async (request, reply) => {
    reply.header('cache-control', 'no-store');
    return useCases.putEmailSubscriptions.execute(request.userId, jsonBody(request.body));
  });

  app.post('/api/email/unsubscribe', { bodyLimit: UNSUBSCRIBE_BODY_LIMIT }, async (request, reply) => {
    noStore(reply);
    await useCases.unsubscribeEmail.execute(unsubscribeTokenOf(request), request.ip);
    return reply.status(204).send();
  });

  app.post('/api/email/unsubscribe/validate', { bodyLimit: UNSUBSCRIBE_BODY_LIMIT }, async (request, reply) => {
    noStore(reply);
    return useCases.validateUnsubscribeToken.execute(jsonBody(request.body), request.ip);
  });

  // 413 del contrato para el cuerpo > 64 KB (sin procesarlo); todo lo demas lo resuelve el manejador global (el 401 uniforme, el 429).
  const errorHandler = (error: Error & { code?: string }, request: FastifyRequest, reply: FastifyReply): FastifyReply | void => {
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') return reply.status(413).type(PROBLEM_CONTENT_TYPE).send({ ...new DomainError('ERR-SCHEMA-VALIDATION-FAILED').toProblemDetails(requestPath(request)) });
    return app.errorHandler(error, request, reply) as FastifyReply | void;
  };
  app.post('/api/email/webhooks/:provider', { bodyLimit: EMAIL_WEBHOOK_BODY_LIMIT, errorHandler }, async (request, reply) => {
    const { provider } = request.params as { provider: string };
    await useCases.receiveEmailProviderEvent.execute(provider, rawBody(request.body), request.headers, request.ip);
    return reply.status(202).send();
  });
}
