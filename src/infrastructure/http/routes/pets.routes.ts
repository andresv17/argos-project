/**
 * Rutas `pets` y `records` del OpenAPI. Todas exigen sesión. Un `petId` con formato inválido no existe: el caso de
 * uso responde ERR-PET-NOT-FOUND (404), que es el estado que declara el OpenAPI para estas rutas.
 * `GET /pets?q=` aplica la búsqueda sin mayúsculas ni tildes de REQ-PET-005 (D-03).
 *
 * `PATCH /pets/{petId}` (updatePet) lee `If-Match: "<version>"` (control optimista de la ficha, EDGE-007-009): ausente o con otro formato es ERR-SCHEMA-VALIDATION-FAILED en If-Match;
 * una versión distinta responde 412 ERR-PET-VERSION-CONFLICT (lo decide el caso de uso bajo el candado de mascota).
 *
 * @implements REQ-FAL7-011, EDGE-007-009, ERR-PET-VERSION-CONFLICT, REQ-PET-001, REQ-PET-002, REQ-PET-003, REQ-PET-004, REQ-PET-005, REQ-REC-001, REQ-REC-002, REQ-REC-003, REQ-REC-004, REQ-REC-005, REQ-REC-006
 */

import type { FastifyInstance } from 'fastify';
import { jsonBody, petListQuery } from '../request-input.ts';
import { requireSession } from '../plugins/session-auth.ts';
import { parseIfMatch } from './records-edit.routes.ts';
import type { RouteContext, UseCases } from './use-cases.ts';

type PetParams = { Params: { petId: string } };

/** Ruta de cada módulo de registros y su caso de uso. */
const RECORD_ROUTES = [
  ['weights', 'addWeight'],
  ['measurements', 'addBodyMeasurement'],
  ['vaccinations', 'addVaccination'],
  ['dewormings', 'addDeworming'],
  ['visits', 'addMedicalVisit'],
  ['custom-parameters', 'addCustomParameter'],
] as const satisfies ReadonlyArray<readonly [string, keyof UseCases]>;

/** @implements REQ-PET-001, REQ-PET-003, REQ-PET-004, REQ-PET-005, REQ-REC-001, REQ-REC-002, REQ-REC-003, REQ-REC-004, REQ-REC-005, REQ-REC-006 */
export function registerPetRoutes(app: FastifyInstance, { useCases }: RouteContext): void {
  const onRequest = requireSession(useCases.authenticate);

  // INV-SES15-003, EDGE-015-044: la lista con sesión viva no se reutiliza desde la caché (botón «atrás», proxies).
  app.get('/api/pets', { onRequest }, async (request, reply) => {
    reply.header('cache-control', 'private, no-store');
    return useCases.listMyPets.execute(request.userId, petListQuery(request.query));
  });

  app.post('/api/pets', { onRequest }, async (request, reply) => reply.status(201).send(await useCases.registerPet.execute(request.userId, jsonBody(request.body))));

  app.patch<PetParams>('/api/pets/:petId', { onRequest }, async (request) =>
    useCases.updatePet.execute(request.userId, request.params.petId, jsonBody(request.body), parseIfMatch(request.headers['if-match'])),
  );

  app.delete<PetParams>('/api/pets/:petId', { onRequest }, async (request, reply) => {
    await useCases.deletePet.execute(request.userId, request.params.petId);
    return reply.status(204).send();
  });

  app.get<PetParams>('/api/pets/:petId/dashboard', { onRequest }, async (request) =>
    useCases.petDashboard.execute(request.userId, request.params.petId),
  );

  for (const [path, useCase] of RECORD_ROUTES) {
    app.post<PetParams>(`/api/pets/:petId/records/${path}`, { onRequest }, async (request, reply) => {
      return reply.status(201).send(await useCases[useCase].execute(request.userId, request.params.petId, jsonBody(request.body)));
    });
  }
}
