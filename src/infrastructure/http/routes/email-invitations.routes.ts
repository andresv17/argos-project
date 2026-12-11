/**
 * Rutas de invitaciones por correo (feature 023, Bloque F, T3627/T3628; `contracts/openapi/email-invitations-0.1.0.openapi.yaml` APPROVED):
 * POST/GET /invitations/email, POST /invitations/email/{id}/resend, DELETE /invitations/email/{id} (204) (la validación pública está en `email-invitations-public.routes.ts`).
 * El correo y el token viajan solo en el cuerpo (nunca en la ruta ni en la consulta) y esta capa no los registra.
 *
 * @implements REQ-INV23-002, REQ-INV23-005, REQ-INV23-006, REQ-INV23-010, INV-023-004
 */
import type { FastifyInstance } from 'fastify';
import { jsonBody } from '../request-input.ts';
import { requireSession } from '../plugins/session-auth.ts';
import type { RouteContext } from './use-cases.ts';

type IdParams = { Params: { id: string } };

export function registerEmailInvitationRoutes(app: FastifyInstance, { useCases }: RouteContext): void {
  const onRequest = requireSession(useCases.authenticate);

  app.post('/api/invitations/email', { onRequest }, async (request, reply) => reply.status(202).send(await useCases.sendEmailInvitation.execute(request.userId, jsonBody(request.body), request.ip)));

  app.get('/api/invitations/email', { onRequest }, async (request) => useCases.listEmailInvitations.execute(request.userId));

  app.post<IdParams>('/api/invitations/email/:id/resend', { onRequest }, async (request, reply) =>
    reply.status(202).send(await useCases.resendEmailInvitation.execute(request.userId, request.params.id, jsonBody(request.body), request.ip)),
  );

  app.delete<IdParams>('/api/invitations/email/:id', { onRequest }, async (request, reply) => {
    await useCases.revokeEmailInvitation.execute(request.userId, request.params.id);
    return reply.status(204).send();
  });
}
