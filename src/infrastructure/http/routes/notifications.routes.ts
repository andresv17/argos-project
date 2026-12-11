/**
 * Rutas de la bandeja de notificaciones (Feature 016, Bloque B, T2224, GH #95; `contracts/openapi/notifications.openapi.yaml` 0.1.2):
 * `GET /api/notifications`, `GET /api/notifications/summary`, `POST /api/notifications/{notificationId}/read` y `POST /api/notifications/read-all`; y (Bloque E, T2252, GH #96) `GET`/`PUT /api/notifications/preferences`
 * (lectura = cubo READ, `PUT` = cubo MUTATE; mismo orden 403 -> 401 -> 429 -> 422 y mismas cabeceras `no-store`, sin ETag).
 *
 * ORDEN de comprobaciones: 403 CSRF (guarda global, antes de la sesión) -> 401 (sesión; una cuenta que no es `ACTIVE` recibe el MISMO 401, EDGE-016-020) -> 429 (cuota por usuario consumida ANTES de resolver
 * el id; los `404` cuentan en su cubo) -> 404 (`ERR-NOT16-NOT-FOUND` uniforme y BYTE-IDÉNTICO, también con un id mal formado) -> 422 (cursor, `limit`, `section`).
 * TODA respuesta de estas rutas, incluidas las `4xx`/`5xx` y la `403` del guarda CSRF, lleva `Cache-Control: private, no-store` (`X-Content-Type-Options: nosniff` ya lo fija la capa de seguridad), sin `ETag`,
 * `Last-Modified` ni `304`, sin CORS. Los errores usan la PLANTILLA de la ruta como `instance` (nunca el id ni `?cursor=`, REQ-NOT16-011) y el registro de peticiones ya reduce la petición a esa plantilla.
 * Limitador por usuario, en memoria por instancia: 120/min lectura, 60/min mutación, 30/min de `404` (cifras firmadas).
 *
 * @implements REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, REQ-NOT16-011, INV-NOT16-002, NFR-016-005, ERR-NOT16-NOT-FOUND, ERR-NOT16-INVALID-CURSOR, EDGE-016-020, EDGE-016-037, SC-016-023
 */
import type { FastifyInstance, FastifyReply, FastifyRequest, RouteShorthandOptions } from 'fastify';
import { DomainError } from '../../../generated/v40/index.ts';
import { jsonBody } from '../request-input.ts';
import type { NotificationRateLimiter } from '../notification-rate-limit.ts';
import { PROBLEM_CONTENT_TYPE, logServerProblem, problemBodyOf, toDomainError } from '../plugins/problem-details.ts';
import { RENEWAL_HEADER, sessionTokenOf } from '../plugins/session-auth.ts';
import type { RouteContext } from './use-cases.ts';

const NO_STORE = 'private, no-store';
/** Códigos con los que `authenticate` rechaza a una cuenta que ya no está `ACTIVE`: aquí se responden como el 401 uniforme (EDGE-016-020). */
const INACTIVE_ACCOUNT_CODES: ReadonlySet<unknown> = new Set(['ERR-ACCOUNT-PENDING', 'ERR-ACCOUNT-REJECTED']);

/** `POST /api/notifications/{id}/read` con el id tal como llegó (también el que el router rechaza antes de llamar a un gancho). */
const READ_PATH = /^\/api\/notifications\/[^/?]*\/read(?:\?.*)?$/;

/**
 * `frameworkErrors` de la instancia: un `notificationId` que el router rechaza antes de ejecutar ningún gancho (más de `maxParamLength` caracteres o una codificación `%` inválida) responde el MISMO `404
 * ERR-NOT16-NOT-FOUND` del id mal formado (REQ-NOT16-011: nunca un `400` distinto); fuera de esa ruta se delega en `next`. Limitación declarada: al no haber pasado por los ganchos, esta respuesta lleva
 * `no-store` y `nosniff` pero no la CSP ni el `Referrer-Policy` de la capa de seguridad, y no consume cuota (no hay sesión resuelta).
 * @implements REQ-NOT16-011, INV-NOT16-002, ERR-NOT16-NOT-FOUND
 */
export function notificationFrameworkErrors(next: (error: Error, request: FastifyRequest, reply: FastifyReply) => void): (error: Error, request: FastifyRequest, reply: FastifyReply) => void {
  return (error, request, reply) => {
    const code = (error as { code?: unknown }).code;
    if ((code === 'FST_ERR_MAX_PARAM_LENGTH' || code === 'FST_ERR_BAD_URL') && READ_PATH.test(request.raw.url ?? '')) {
      void reply
        .status(404)
        .type(PROBLEM_CONTENT_TYPE)
        .header('cache-control', NO_STORE)
        .header('x-content-type-options', 'nosniff')
        .send(new DomainError('ERR-NOT16-NOT-FOUND').toProblemDetails('/api/notifications/:notificationId/read'));
      return;
    }
    next(error, request, reply);
  };
}

type ListQuery = { Querystring: { section?: unknown; limit?: unknown; cursor?: unknown } };
type ReadParams = { Params: { notificationId: string } };

/** @implements REQ-NOT16-011, INV-NOT16-002, NFR-016-005, EDGE-016-020 */
export function registerNotificationRoutes(app: FastifyInstance, { useCases }: RouteContext, limiter: NotificationRateLimiter): void {
  const onRequest = async (request: FastifyRequest): Promise<void> => {
    try {
      request.userId = await useCases.authenticate.execute(sessionTokenOf(request));
    } catch (error) {
      if (INACTIVE_ACCOUNT_CODES.has((error as { code?: unknown }).code)) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      throw error;
    }
  };
  const onSend = async (_request: FastifyRequest, reply: FastifyReply, payload: unknown): Promise<unknown> => {
    reply.header('cache-control', NO_STORE);
    return payload;
  };
  /** Problema RFC 9457 con la plantilla de la ruta como `instance` (sin id ni cursor) y `Retry-After` en el 429. */
  const errorHandler = (error: unknown, request: FastifyRequest, reply: FastifyReply): FastifyReply => {
    const problem = toDomainError(error, request);
    logServerProblem(request, problem, problem === (error as unknown) ? undefined : error);
    const retryAfter = (error as { retryAfterSeconds?: unknown }).retryAfterSeconds;
    if (problem.code === 'ERR-RATE-LIMITED' && typeof retryAfter === 'number') reply.header('retry-after', String(retryAfter));
    return reply.status(problem.status).type(PROBLEM_CONTENT_TYPE).send(problemBodyOf(problem, request.routeOptions.url ?? null));
  };
  const options: RouteShorthandOptions = { onRequest, onSend, errorHandler };

  app.get<ListQuery>('/api/notifications', options, async (request) => {
    limiter.consume('READ', request.userId);
    return useCases.listNotifications.execute(request.userId, request.query);
  });

  /**
   * Renovación pasiva (Decisión 7, `notifications.openapi.yaml` 0.1.2, INV-AUTH2-002): SOLO este `GET` valida la sesión sin renovar `lastActivityAt` cuando `X-Argos-Renewal` vale EXACTAMENTE `1` (el sondeo de
   * 60 s del centro); cualquier otro valor, repetido o ausente renueva (fail-safe). Mismo mapeo 401 uniforme para cuentas no `ACTIVE`. Las demás rutas de 016 ignoran la cabecera.
   */
  const summaryOnRequest = async (request: FastifyRequest): Promise<void> => {
    try {
      request.userId = await useCases.authenticate.execute(sessionTokenOf(request), { renew: request.headers[RENEWAL_HEADER] !== '1' });
    } catch (error) {
      if (INACTIVE_ACCOUNT_CODES.has((error as { code?: unknown }).code)) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      throw error;
    }
  };
  app.get('/api/notifications/summary', { ...options, onRequest: summaryOnRequest }, async (request) => {
    limiter.consume('READ', request.userId);
    return useCases.getNotificationSummary.execute(request.userId);
  });

  app.post<ReadParams>('/api/notifications/:notificationId/read', options, async (request) => {
    const userId = request.userId;
    limiter.consume('MUTATE', userId);
    limiter.assertNotFoundBudget(userId);
    try {
      return await useCases.markNotificationRead.execute(userId, request.params.notificationId);
    } catch (error) {
      if ((error as { code?: unknown }).code === 'ERR-NOT16-NOT-FOUND') limiter.recordNotFound(userId);
      throw error;
    }
  });

  app.get('/api/notifications/preferences', options, async (request) => {
    limiter.consume('READ', request.userId);
    return useCases.getNotificationPreferences.execute(request.userId);
  });

  app.put('/api/notifications/preferences', options, async (request) => {
    limiter.consume('MUTATE', request.userId);
    return useCases.putNotificationPreferences.execute(request.userId, jsonBody(request.body));
  });

  // 023 F R3 (T3752; `notification-email-preferences` 0.1.0): canal de correo, mismos cubos y orden de comprobaciones que las preferencias in-app.
  app.get('/api/notifications/email-preferences', options, async (request) => {
    limiter.consume('READ', request.userId);
    return useCases.getNotificationEmailPreferences.execute(request.userId);
  });

  app.put('/api/notifications/email-preferences', options, async (request) => {
    limiter.consume('MUTATE', request.userId);
    return useCases.putNotificationEmailPreferences.execute(request.userId, jsonBody(request.body));
  });

  app.post('/api/notifications/read-all', options, async (request) => {
    limiter.consume('MUTATE', request.userId);
    return useCases.markAllNotificationsRead.execute(request.userId);
  });
}
