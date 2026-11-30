/**
 * Rutas del TITULAR del enlace temporal de cuidador (Feature 015, Bloque E, GH #90; T2056; `contracts/openapi/care-links.openapi.yaml` 0.4.0): crear, listar, revocar y opt-in por rutina de medicación.
 * Exigen sesión (el guarda CSRF global responde 403 antes). Orden: 403 CSRF → 401 → 404 → 403 → 422 → 409 → 429 (el gancho `beforeWrite` del caso de uso consume el cupo, tras superar potestad y esquema).
 * TODA respuesta es `no-store` y `Vary: Cookie`; el token solo viaja en el `201` de crear (INV-ENL15-010), nunca en la lista. Auditoría `CREATED`/`REVOKED` por el caso de uso (REQ-ENL15-008).
 *
 * @implements REQ-ENL15-001, REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-007, REQ-ENL15-008, INV-ENL15-003, INV-ENL15-010, MAG-E-01, ERR-RATE-LIMITED
 */
import type { FastifyInstance } from 'fastify';
import {
  CreateCareLinkUseCase,
  ListCareLinkRoutineOptInsUseCase,
  ListCareLinksUseCase,
  RevokeCareLinkUseCase,
  SetCareLinkRoutineOptInUseCase,
} from '../../../application/use-cases/care-link-use-cases.ts';
import type { ApplicationDeps } from '../../../application/use-cases/use-case-support.ts';
import type { CareLinkRateLimiter } from '../care-link-rate-limit.ts';
import { requireSession } from '../plugins/session-auth.ts';
import { jsonBody } from '../request-input.ts';
import type { RouteContext } from './use-cases.ts';

type PetParams = { Params: { petId: string } };
type LinkParams = { Params: { petId: string; linkId: string } };
type RoutineParams = { Params: { petId: string; routineId: string } };

/** @implements REQ-ENL15-001, REQ-ENL15-005, REQ-ENL15-008, MAG-E-01 */
export function registerCareLinkAdminRoutes(app: FastifyInstance, { useCases }: RouteContext, deps: ApplicationDeps, limiter: CareLinkRateLimiter): void {
  const create = new CreateCareLinkUseCase(deps);
  const list = new ListCareLinksUseCase(deps);
  const revoke = new RevokeCareLinkUseCase(deps);
  const listOptIns = new ListCareLinkRoutineOptInsUseCase(deps);
  const setOptIn = new SetCareLinkRoutineOptInUseCase(deps);
  void app.register(async (scope) => {
    scope.addHook('onSend', async (_request, reply, payload) => {
      reply.header('cache-control', 'no-store');
      reply.header('vary', 'Cookie');
      return payload;
    });
    const read = { onRequest: requireSession(useCases.authenticate) };

    scope.get<PetParams>('/api/pets/:petId/care-links', read, async (request) => list.execute(request.userId, request.params.petId));

    scope.post<PetParams>('/api/pets/:petId/care-links', read, async (request, reply) => {
      const result = await create.execute(request.userId, request.params.petId, jsonBody(request.body), () => limiter.consume('CREATE', request.userId));
      return reply.status(201).send(result);
    });

    scope.get<PetParams>('/api/pets/:petId/care-links/routine-optins', read, async (request) => listOptIns.execute(request.userId, request.params.petId));

    scope.put<RoutineParams>('/api/pets/:petId/care-links/routine-optins/:routineId', read, async (request) =>
      setOptIn.execute(request.userId, request.params.petId, request.params.routineId, jsonBody(request.body), () => limiter.consume('OWNER', request.userId)),
    );

    scope.delete<LinkParams>('/api/pets/:petId/care-links/:linkId', read, async (request, reply) => {
      await revoke.execute(request.userId, request.params.petId, request.params.linkId, () => limiter.consume('OWNER', request.userId));
      return reply.status(204).send();
    });
  });
}
