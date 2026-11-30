/**
 * Rutas de invitaciones enviadas y autocompletado de co-propiedad (Feature 015, Bloque C, T2034, GH #88; `contracts/openapi/invitations.openapi.yaml` 0.3.0):
 * GET /pets/{petId}/co-owner-invitees?q=, GET /pets/{petId}/co-owner-invitations/sent, DELETE /pets/{petId}/co-owner-invitations/sent/{invitationId} (204) y GET /households/{householdId}/invitations/sent.
 * Orden de comprobaciones: 403 CSRF (plugin `csrf-guard`, antes de la sesión) → 401 (`requireSession`) → 404 (potestad, dentro del caso de uso) → 429 → 422; no existe 403 por potestad (C2) y un id ajeno
 * (otra mascota u otro hogar) responde el 404 uniforme (IDOR, INV-INV15-002). Toda respuesta lleva `Cache-Control: private, no-store` (INV-SES15-003), también el 204 y los errores 4xx de estas rutas.
 * El prefijo `q` no se registra: el registro de producción reduce la petición a la ruta con plantilla (C5, exclusión de Cloud Logging aplicada en `eb918e3`) y esta capa no lo escribe en ningún log.
 *
 * @implements REQ-INV15-001, REQ-INV15-002, REQ-INV15-004, INV-INV15-002, INV-SES15-003, EDGE-015-055
 */

import type { FastifyInstance } from 'fastify';
import { requireSession } from '../plugins/session-auth.ts';
import type { RouteContext } from './use-cases.ts';

type PetParams = { Params: { petId: string } };
type SentParams = { Params: { petId: string; invitationId: string } };
type HouseholdParams = { Params: { householdId: string } };

const NO_STORE = 'private, no-store';
/** Rutas de esta feature a las que el gancho `onSend` añade `Cache-Control: private, no-store` (también en 204 y en 4xx; INV-SES15-003). */
const SENT_ROUTE = /^\/api\/(?:pets\/[^/]+\/co-owner-invit(?:ees|ations\/sent)|households\/[^/]+\/invitations\/sent)(?:[/?]|$)/;

/** @implements REQ-INV15-001, REQ-INV15-002, REQ-INV15-004, INV-INV15-002, INV-SES15-003, EDGE-015-055 */
export function registerInvitationsSentRoutes(app: FastifyInstance, { useCases }: RouteContext): void {
  const onRequest = requireSession(useCases.authenticate);

  app.addHook('onSend', async (request, reply, payload) => {
    if (SENT_ROUTE.test(request.url)) reply.header('cache-control', NO_STORE);
    return payload;
  });

  app.get<PetParams & { Querystring: { q?: unknown } }>('/api/pets/:petId/co-owner-invitees', { onRequest }, async (request) =>
    useCases.searchPetCoOwnerInvitees.execute(request.userId, request.params.petId, request.query.q, request.ip),
  );

  app.get<PetParams>('/api/pets/:petId/co-owner-invitations/sent', { onRequest }, async (request) => useCases.listSentCoOwnerInvitations.execute(request.userId, request.params.petId));

  app.delete<SentParams>('/api/pets/:petId/co-owner-invitations/sent/:invitationId', { onRequest }, async (request, reply) => {
    await useCases.cancelSentCoOwnerInvitation.execute(request.userId, request.params.petId, request.params.invitationId);
    return reply.status(204).send();
  });

  app.get<HouseholdParams>('/api/households/:householdId/invitations/sent', { onRequest }, async (request) => useCases.listSentHouseholdInvitations.execute(request.userId, request.params.householdId));
}
