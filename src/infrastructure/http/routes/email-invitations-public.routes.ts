/**
 * Validación pública del token de invitación por correo (feature 023, Bloque F, T3628; contrato `email-invitations` 0.1.0): POST /invitations/email/validate, sin sesión, token solo en el cuerpo y
 * respuesta `Cache-Control: no-store`. 404 uniforme para token inválido, vencido, usado o revocado (EDGE-023-002). Limitada por IP.
 *
 * @implements REQ-INV23-006, REQ-INV23-010, EDGE-023-002
 */
import type { FastifyInstance } from 'fastify';
import { jsonBody } from '../request-input.ts';
import type { RouteContext } from './use-cases.ts';

export function registerEmailInvitationPublicRoutes(app: FastifyInstance, { useCases }: RouteContext): void {
  // Público: sin sesión; el token solo en el cuerpo; respuesta no almacenable.
  app.post('/api/invitations/email/validate', async (request, reply) => {
    const result = await useCases.validateInvitationToken.execute(jsonBody(request.body), request.ip);
    return reply.header('cache-control', 'no-store').status(200).send(result);
  });
}
