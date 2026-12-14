/** @implements EDGE-015-044 */
/**
 * Rutas `auth` del OpenAPI: registro (201), login (200), logout idempotente (204, también sin sesión, D-04) y
 * sesión actual (200). Registro y login envían la cookie `argos_session`; logout la borra.
 *
 * @implements REQ-AUTH2-001, REQ-AUTH2-002, REQ-AUTH-003, REQ-AUTH-004, REQ-APR9-002, EDGE-009-040, ERR-ACCOUNT-REGISTRATION-RATE-LIMITED, EDGE-018-014
 */

import { EmailInUseError } from '../../../domain/auth/email-in-use.ts';
import type { FastifyInstance } from 'fastify';
import { isAccountStatusResult } from '../../../application/use-cases/auth-use-cases.ts';
import { jsonBody } from '../request-input.ts';
import { clearSessionCookie, requireSession, sessionTokenOf, setSessionCookie } from '../plugins/session-auth.ts';
import type { LoginIpRateLimiter } from '../login-rate-limit.ts';
import type { RegistrationRateLimiter } from '../registration-rate-limit.ts';
import { clearRegistrationTicketCookie, type RegistrationTicketCodec, setRegistrationTicketCookie } from '../registration-ticket.ts';
import type { RouteContext } from './use-cases.ts';

/** @implements REQ-AUTH2-001, REQ-AUTH2-002, REQ-AUTH-003, REQ-AUTH-004, INV-AUTH2-002, REQ-APR9-002, EDGE-009-040, ERR-ACCOUNT-REGISTRATION-RATE-LIMITED, EDGE-018-014 */
export function registerAuthRoutes(app: FastifyInstance, { useCases, cookieSecure }: RouteContext, tickets: RegistrationTicketCodec, nowMs: () => number, registrationLimiter: RegistrationRateLimiter, loginLimiter: LoginIpRateLimiter, emailProbeLimiter: LoginIpRateLimiter): void {
  app.post('/api/auth/register', async (request, reply) => {
    // 009 (REQ-APR9-001, REQ-APR9-002): la cuenta nace PENDING; el cuerpo es solo el estado y NO hay Set-Cookie ni fila de sesión.
    // EDGE-009-040: el tope por IP efectiva se consulta ANTES (sin consumir) y solo cuenta la cuenta ya creada; un 409/400 no gasta cupo.
    registrationLimiter.assertAllowed(request.ip);
    // 023 (MEDIA-1 /trinity T3805, INV-023-010): limitador PROPIO por IP de sondeos «correo en uso»; solo el 409 ERR-AUTH23-EMAIL-IN-USE gasta cupo (independiente del de cuentas creadas).
    emailProbeLimiter.assertAllowed(request.ip);
    let created;
    try {
      created = await useCases.register.executeWithAccount(jsonBody(request.body));
    } catch (error) {
      if (error instanceof EmailInUseError) emailProbeLimiter.recordFailure(request.ip);
      throw error;
    }
    registrationLimiter.recordCreated(request.ip);
    // 024-02 (D24-09 = B): el ticket solo se emite con el 201 (un 409 EMAIL-IN-USE ya lanzó antes); lleva el id firmado, nunca viaja en el cuerpo.
    setRegistrationTicketCookie(reply, tickets.issue(created.userId, nowMs()), cookieSecure);
    return reply.header('cache-control', 'no-store').status(201).send(created.result);
  });

  app.post('/api/auth/login', async (request, reply) => {
    // 018 (B9, EDGE-018-014): el tope por IP efectiva se consulta ANTES de scrypt y de escribir `login_attempts`; solo un fallo de credenciales gasta cupo.
    loginLimiter.assertAllowed(request.ip);
    let result;
    try {
      result = await useCases.login.execute(jsonBody(request.body));
    } catch (error) {
      if ((error as { code?: unknown }).code === 'ERR-AUTH-INVALID-CREDENTIALS') loginLimiter.recordFailure(request.ip);
      throw error;
    }
    // EDGE-009-005: una cuenta PENDING o REJECTED con credenciales válidas recibe su estado, sin cookie.
    if (isAccountStatusResult(result)) return reply.status(200).send(result);
    setSessionCookie(reply, result.sessionToken, cookieSecure);
    // 024-02 (D24-09 = B): el inicio de sesión con éxito consume el ticket «en revisión»: la cookie se borra en esta respuesta (la otra pestaña recibe después el 404 indistinto).
    clearRegistrationTicketCookie(reply, cookieSecure);
    return reply.header('cache-control', 'no-store').status(200).send(result.session);
  });

  app.post('/api/auth/logout', async (request, reply) => {
    await useCases.logout.execute(sessionTokenOf(request));
    clearSessionCookie(reply, cookieSecure);
    return reply.status(204).send();
  });

  // INV-SES15-003, EDGE-015-044: la respuesta con sesión viva no se reutiliza desde la caché (botón «atrás», proxies).
  app.get('/api/auth/me', { onRequest: requireSession(useCases.authenticate) }, async (request, reply) => {
    reply.header('cache-control', 'private, no-store');
    return useCases.currentSession.execute(sessionTokenOf(request));
  });
}
