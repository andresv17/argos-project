/**
 * Rutas del acceso de administrador con usuario y contraseña (feature 021, Bloque O, `[GH:#139]`; anexo `admin-credentials-annex.md` §4; contrato `admin-credentials` pendiente de T3111).
 * - `POST /api/admin/auth/password/login` (ruta previa a la sesión): usuario + contraseña; mismo límite por IP (`LoginIpRateLimiter`, `LOGIN_IP_LIMIT`; el 429 no escribe nada), mismo bloqueo por usuario y mismo
 *   error genérico que el portal de usuarios; cookie `argos_admin_session` (la misma de Google) y `Cache-Control: no-store`.
 * - `POST /api/admin/session/password`: cambio obligatorio y voluntario (la puerta única deja pasar solo esta ruta y el cierre de sesión con la temporal vigente, INV-021-011); solo sesiones por
 *   contraseña (con una de Google, el 404 uniforme).
 * - `POST /api/admin/me/credential`: solo el administrador RAÍZ con sesión de Google (DD-21-22); la temporal sale una vez, `no-store`.
 * Orden: `X-Argos-Request` (403, hook global) -> sesión (404) y cambio obligatorio (403) -> rol (403) -> origen propio (403) -> cuerpo y esquema (422) -> efecto.
 *
 * @implements REQ-ADM21-011, REQ-ADM21-012, REQ-ADM21-013, INV-021-009, INV-021-010, INV-021-011, EDGE-021-025, EDGE-021-026, EDGE-021-028
 */

import type { FastifyInstance, FastifyReply } from 'fastify';
import { invalidCredentialsError } from '../../../domain/auth/auth-policies.ts';
import { DomainError } from '../../../generated/v37/index.ts';
import { adminSessionOfRequest } from '../admin-session-context.ts';
import type { LoginIpRateLimiter } from '../login-rate-limit.ts';
import { jsonBody } from '../request-input.ts';
import { ADMIN_API_CONTENT_SECURITY_POLICY, adminSessionTokenOf, hasForeignOrigin, setAdminSessionCookie, uniformNotFound } from './admin.routes.ts';
import type { RouteContext } from './use-cases.ts';

const noStore = (reply: FastifyReply): FastifyReply => reply.header('cache-control', 'no-store').header('content-security-policy', ADMIN_API_CONTENT_SECURITY_POLICY);

/** @implements REQ-ADM21-011, REQ-ADM21-012, REQ-ADM21-013 */
export function registerAdminCredentialRoutes(app: FastifyInstance, { useCases, cookieSecure }: RouteContext, loginLimiter: LoginIpRateLimiter): void {
  app.post<{ Body: unknown }>('/api/admin/auth/password/login', async (request, reply) => {
    // El 429 por IP solo CONSULTA: no escribe nada (EDGE-021-026). Antes de leer el cuerpo y de verificar scrypt.
    loginLimiter.assertAllowed(request.ip);
    if (hasForeignOrigin(request)) throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'Origin');
    const result = await useCases.adminPasswordLogin.execute(jsonBody(request.body), adminSessionTokenOf(request));
    if (result === null) {
      loginLimiter.recordFailure(request.ip);
      throw invalidCredentialsError();
    }
    setAdminSessionCookie(reply, result.sessionToken, cookieSecure);
    return noStore(reply).status(200).send({ authenticated: true, mustChangePassword: result.mustChangePassword });
  });

  app.post<{ Body: unknown }>('/api/admin/session/password', async (request, reply) => {
    const session = adminSessionOfRequest(request);
    if (session === undefined) return uniformNotFound(reply);
    if (hasForeignOrigin(request)) throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'Origin');
    // Una sesión de Google no tiene contraseña que cambiar: el 404 uniforme.
    if (session.origin !== 'PASSWORD') return uniformNotFound(reply);
    const token = adminSessionTokenOf(request);
    if (token === null) return uniformNotFound(reply);
    const rotated = await useCases.adminChangePassword.execute({ adminId: session.adminId, sessionToken: token, body: jsonBody(request.body) });
    setAdminSessionCookie(reply, rotated.sessionToken, cookieSecure);
    return noStore(reply).status(204).send();
  });

  app.post<{ Body: unknown }>('/api/admin/me/credential', async (request, reply) => {
    const session = adminSessionOfRequest(request);
    if (session === undefined) return uniformNotFound(reply);
    // Solo el raíz con sesión de Google (DD-21-22): se decide ANTES de leer el cuerpo.
    if (!session.isRoot || session.origin !== 'GOOGLE') throw new DomainError('ERR-ADM11-ROLE-NOT-AUTHORIZED');
    if (hasForeignOrigin(request)) throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'Origin');
    const created = await useCases.adminCreateRootCredential.execute({ adminId: session.adminId, origin: session.origin, body: jsonBody(request.body) });
    return noStore(reply).status(201).send(created);
  });
}
