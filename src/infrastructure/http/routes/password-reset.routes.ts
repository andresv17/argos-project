/**
 * Rutas publicas del restablecimiento de contrasena por correo (feature 023, Bloque F, R1, T3738/T3739; contrato `auth-password-reset` 0.1.0). Sin sesion: el correo y el token viajan solo en el cuerpo.
 * `request` responde SIEMPRE 202 vacio (`Cache-Control: no-store`); `confirm` responde 204 vacio o el 404 uniforme `ERR-AUTH23-RESET-TOKEN-INVALID`. Ambas limitadas por IP (429 con `Retry-After`).
 *
 * @implements REQ-INV23-012, REQ-INV23-013, INV-023-012, INV-023-013
 */
import type { FastifyInstance } from 'fastify';
import { jsonBody } from '../request-input.ts';
import type { RouteContext } from './use-cases.ts';

export function registerPasswordResetRoutes(app: FastifyInstance, { useCases }: RouteContext): void {
  app.post('/api/auth/password-reset/request', async (request, reply) => {
    await useCases.requestPasswordReset.execute(jsonBody(request.body), request.ip);
    return reply.header('cache-control', 'no-store').status(202).send();
  });

  app.post('/api/auth/password-reset/confirm', async (request, reply) => {
    await useCases.confirmPasswordReset.execute(jsonBody(request.body), request.ip);
    return reply.header('cache-control', 'no-store').status(204).send();
  });
}
