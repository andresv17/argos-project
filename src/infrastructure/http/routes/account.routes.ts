/**
 * Rutas `account` del OpenAPI 3.0.0: cambio de contraseña (204), perfil (200) y eliminación de cuenta en dos fases
 * (204 con la cookie expirada). Todas exigen CSRF (global) y sesión vigente (`onRequest`) antes de leer el cuerpo.
 * La eliminación va por `POST /account/deletion` porque el contrato lo fija así (STATE-ACCOUNT-DELETE-001).
 *
 * @implements REQ-ACC-001, REQ-ACC-002, REQ-AUTH2-003, REQ-TIME-001, STATE-ACCOUNT-DELETE-001
 */

import { EmailInUseError } from '../../../domain/auth/email-in-use.ts';
import type { FastifyInstance } from 'fastify';
import type { LoginIpRateLimiter } from '../login-rate-limit.ts';
import { jsonBody } from '../request-input.ts';
import { clearSessionCookie, requireSession, sessionTokenOf } from '../plugins/session-auth.ts';
import type { RouteContext } from './use-cases.ts';

/** @implements REQ-ACC-001, REQ-ACC-002, REQ-AUTH2-003 */
export function registerAccountRoutes(app: FastifyInstance, { useCases, cookieSecure }: RouteContext, emailProbeLimiter: LoginIpRateLimiter): void {
  const onRequest = requireSession(useCases.authenticate);

  app.post('/api/account/password', { onRequest }, async (request, reply) => {
    await useCases.changePassword.execute(request.userId, sessionTokenOf(request), jsonBody(request.body));
    return reply.status(204).send();
  });

  // 023 (T3579; `changeTemporaryPassword`): UNICA ruta autenticada que admite la sesion restringida (y la exige); sin contrasena actual. Sin cache.
  app.post('/api/account/password/temporary', { onRequest: requireSession(useCases.authenticate, 'REQUIRE') }, async (request, reply) => {
    await useCases.changeTemporaryPassword.execute(request.userId, sessionTokenOf(request), jsonBody(request.body));
    return reply.header('cache-control', 'no-store').status(204).send();
  });

  app.patch('/api/account/profile', { onRequest }, async (request, reply) => {
    // 023 (BAJA-1 /trinity T3522, INV-023-010): el PATCH que trae correo comparte el limitador de sondeos «correo en uso» con el registro; solo el 409 ERR-AUTH23-EMAIL-IN-USE gasta cupo (cambiar solo el nombre o repetir el propio correo no).
    const body = jsonBody(request.body);
    const probes = typeof body === 'object' && body !== null && typeof (body as { email?: unknown }).email === 'string';
    if (probes) emailProbeLimiter.assertAllowed(request.ip);
    try {
      return reply.header('cache-control', 'no-store').send(await useCases.updateProfile.execute(request.userId, body)); // E3: el perfil propio lleva birthDateSet
    } catch (error) {
      if (probes && error instanceof EmailInUseError) emailProbeLimiter.recordFailure(request.ip);
      throw error;
    }
  });

  // 023 (REQ-AUT23-012; `setPrimaryEmail`): el titular elige su correo principal; CSRF (global) y sesión antes de leer el cuerpo.
  app.put('/api/account/primary-email', { onRequest }, async (request, reply) => reply.header('cache-control', 'no-store').send(await useCases.setPrimaryEmail.execute(request.userId, jsonBody(request.body))));

  // 023 E2 (D23-23, REQ-AUT23-014; `setBirthDate`): fecha de nacimiento opcional del titular; la respuesta nunca la devuelve (solo `birthDateSet`); sesion y CSRF antes de leer el cuerpo.
  app.put('/api/account/birth-date', { onRequest }, async (request, reply) => reply.header('cache-control', 'no-store').send(await useCases.setBirthDate.execute(request.userId, jsonBody(request.body))));

  // 023 (T3835, REQ-AUT23-015; `requestOwnEmailVerification`, account-email-verification 0.1.0): el titular pide el enlace de verificacion de SU correo local, tambien con la bandera apagada. Sesion (la restringida da 403 ERR-ACC-FORBIDDEN, como todo /account/*)
  // y CSRF antes de leer el cuerpo; 202 vacio identico exista o no el envio. Limitada por IP (10/h) y 60 s por cuenta.
  app.post('/api/account/email/verification', { onRequest }, async (request, reply) => {
    await useCases.requestOwnEmailVerification.execute(request.userId, jsonBody(request.body), request.ip);
    return reply.header('cache-control', 'no-store').status(202).send();
  });

  app.post('/api/account/deletion', { onRequest }, async (request, reply) => {
    await useCases.deleteAccount.execute(request.userId, sessionTokenOf(request), jsonBody(request.body));
    clearSessionCookie(reply, cookieSecure);
    return reply.status(204).send();
  });
}
