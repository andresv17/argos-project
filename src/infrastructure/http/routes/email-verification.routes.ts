/**
 * Rutas públicas de la verificación de correo por enlace (feature 023, Bloque F, T3810; contrato `auth-registration` 0.4.0: `verifyEmail`, `resendEmailVerification`). Sin sesión: el token (o las credenciales) viajan solo en el
 * cuerpo. `verify` responde 200 vacío con `Cache-Control: no-store` o el 404 uniforme de la API; `resend` responde 202 vacío idéntico en todos los casos (sin enumeración). Ambas limitadas por IP.
 *
 * @implements REQ-AUT23-010, EDGE-023-021, INV-023-004
 */
import type { FastifyInstance } from 'fastify';
import { jsonBody } from '../request-input.ts';
import type { RouteContext } from './use-cases.ts';

export function registerEmailVerificationRoutes(app: FastifyInstance, { useCases }: RouteContext): void {
  app.post('/api/auth/email/verify', async (request, reply) => {
    const verified = await useCases.verifyEmail.execute(jsonBody(request.body), request.ip);
    if (!verified) return reply.callNotFound();
    return reply.header('cache-control', 'no-store').status(200).send();
  });

  app.post('/api/auth/email/verification/resend', async (request, reply) => {
    await useCases.resendEmailVerification.execute(jsonBody(request.body), request.ip);
    return reply.header('cache-control', 'no-store').status(202).send();
  });
}
