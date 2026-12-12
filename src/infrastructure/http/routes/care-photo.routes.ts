/**
 * Foto opcional del cuidador con cuenta (023, Bloque I, T3694, [GH:#112]; contrato `care-action-photo` 0.1.0 APPROVED; REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-005):
 * `PUT` y `GET /api/care-actions/{actionId}/photo` y `GET /api/pets/{petId}/care-photos`. Toda ruta exige sesion (el CSRF global corre antes). `PUT` recibe el cuerpo binario crudo JPEG/PNG/WebP (el tipo lo decide la firma,
 * NO el `Content-Type`; limite de lectura 2 MiB + 1 para que el caso de uso decida el 413 `ERR-FOT23-TOO-LARGE`). TODA respuesta lleva `Cache-Control: no-store` y `Vary: Cookie`. La cuota diaria, la ventana y el 404 uniforme
 * los resuelve el caso de uso; con la funcionalidad apagada (`deps.carePhotoEnabled`, solo con ARGOS_CARE_PHOTO_ENABLED=false explicito; por defecto esta habilitada) todas responden el 404 uniforme.
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-005, INV-023-006
 */
import type { FastifyInstance } from 'fastify';
import { AVATAR_FULL_MAX_BYTES } from '../../../domain/media/avatar-full-limits.ts';
import { requireSession } from '../plugins/session-auth.ts';
import { rawBody } from '../request-input.ts';
import type { RouteContext } from './use-cases.ts';

/** @implements REQ-FOT23-001, REQ-FOT23-002 */
export function registerCarePhotoRoutes(app: FastifyInstance, { useCases }: RouteContext): void {
  void app.register(async (scope) => {
    scope.addHook('onSend', async (_request, reply, payload) => {
      reply.header('cache-control', 'no-store');
      reply.header('vary', 'Cookie');
      return payload;
    });
    const onRequest = requireSession(useCases.authenticate);

    scope.put<{ Params: { actionId: string } }>('/api/care-actions/:actionId/photo', { onRequest, bodyLimit: AVATAR_FULL_MAX_BYTES + 1 }, async (request) =>
      useCases.attachCareActionPhoto.execute(request.userId, request.params.actionId, rawBody(request.body)),
    );
    scope.get<{ Params: { actionId: string } }>('/api/care-actions/:actionId/photo', { onRequest }, async (request) => useCases.getCareActionPhoto.execute(request.userId, request.params.actionId));
    scope.get<{ Params: { petId: string }; Querystring: { entryIds?: unknown } }>('/api/pets/:petId/care-photos', { onRequest }, async (request) =>
      useCases.listCareActionPhotos.execute(request.userId, request.params.petId, request.query.entryIds),
    );
  });
}
