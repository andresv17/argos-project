/**
 * Rutas de medios del OpenAPI 3.1.0 (T578; REQ-ARC-001, REQ-ARC-002, REQ-ARC-003, REQ-ALB-001, REQ-GCS-004; D-18 A):
 * - `POST /api/pets/{petId}/media?kind=FILE|PHOTO`: cuerpo crudo (cualquier `Content-Type`, nunca decide el tipo; cero multipart) y nombre original en
 *   `X-Argos-Filename` (`encodeURIComponent`). `bodyLimit = ARGOS_MEDIA_MAX_BYTES + 1`: Fastify corta la lectura al superarlo (más, a lo sumo, un
 *   fragmento) y el caso de uso rechaza el byte sobrante con 413; una corriente truncada nunca llega al manejador (no hay `put`).
 * - como máximo `ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS` subidas simultáneas por instancia desde antes de leer el cuerpo; la siguiente: 429 ERR-RATE-LIMITED.
 *   018 (H-018-B6-03): un cuerpo que deja de enviar bytes durante `bodyIdleMs` se corta (socket destruido) y su cupo se libera al cerrarse la conexión; el tiempo total de recepción lo acota `requestTimeout` (app.ts).
 * - `GET /album/limits` (feature 005, REQ-ALB5-005): `AlbumLimits`.
 * - `GET /media`, `GET /media/{mediaId}/access`, `DELETE /media/{mediaId}` (204 siempre tras el COMMIT).
 * - `Cache-Control: no-store` en `/access` y en todo error de estas rutas (la URL firmada nunca se cachea ni se registra).
 *
 * @implements REQ-ARC-001, REQ-ARC-002, REQ-ARC-003, REQ-ALB-001, REQ-GCS-004, ERR-RATE-LIMITED, INV-ARC-004
 */

import { Transform, pipeline, type Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { DomainError as DomainErrorV31 } from '../../../generated/v31/index.ts';
import { AVATAR_FULL_MAX_BYTES, AvatarProblemError, parseAvatarFocusBody, parseAvatarFocusQuery } from '../../../domain/media/index.ts';
import type { MediaServices } from '../../../application/use-cases/use-case-support.ts';
import { MEDIA_UPLOAD_BODY_IDLE_MS } from '../../config/app-config.ts';
import { jsonBodyOrUndefined, rawBody } from '../request-input.ts';
import { requireSession, requireSessionPassiveRenewal } from '../plugins/session-auth.ts';
import type { RouteContext } from './use-cases.ts';

type PetParams = { Params: { petId: string } };
type MediaParams = { Params: { petId: string; mediaId: string } };

const FILENAME_HEADER = 'x-argos-filename';
const FILENAME_MAX_ENCODED = 1000;
/** `/api/pets/<id>/media…` y `/api/pets/<id>/avatar…`: las respuestas de error nunca se cachean. */
export const MEDIA_PATH = /^\/api\/pets\/[^/?]+\/(?:media|avatar|album\/limits)(?:[/?]|$)/;

/** Nombre original decodificado; ausente es null (el caso de uso lo reemplaza por `archivo.<ext>`); una codificación inválida es 422. */
export function decodeFilename(header: string | string[] | undefined): string | null {
  if (header === undefined) return null;
  const fail = () => new DomainErrorV31('ERR-SCHEMA-VALIDATION-FAILED', 'X-Argos-Filename debe estar codificado con encodeURIComponent (hasta 1000 caracteres).', 'X-Argos-Filename');
  if (typeof header !== 'string' || header.length > FILENAME_MAX_ENCODED) throw fail();
  try {
    return decodeURIComponent(header);
  } catch {
    throw fail();
  }
}

/**
 * Contador de subidas en vuelo de la instancia (global); se libera cuando la respuesta termina o la conexión se cierra. 018 (H-018-B6-03): el cuerpo pasa por un `Transform` con temporizador de
 * inactividad; si no llega ningún byte durante `bodyIdleMs` el socket se destruye (se cierra la conexión y, con ella, se libera el cupo), de modo que cuerpos detenidos no agotan el cupo.
 */
function uploadLimiter(max: number, bodyIdleMs: number) {
  let inFlight = 0;
  return async (request: FastifyRequest, reply: FastifyReply, payload: unknown): Promise<unknown> => {
    if (inFlight >= max) {
      // Rechazada sin leer el cuerpo: se cierra la conexión para no dejar un socket con cuerpo pendiente (un cuerpo detenido rechazado no debe seguir abierto).
      reply.header('connection', 'close');
      throw new DomainErrorV31('ERR-RATE-LIMITED');
    }
    inFlight += 1;
    let released = false;
    const guarded = new Transform({
      transform(chunk, _encoding, callback) {
        idle.refresh();
        callback(null, chunk);
      },
    });
    const idle = setTimeout(() => request.raw.socket.destroy(), bodyIdleMs);
    reply.raw.once('close', () => {
      clearTimeout(idle);
      guarded.destroy();
      if (!released) {
        released = true;
        inFlight -= 1;
      }
    });
    guarded.once('end', () => clearTimeout(idle));
    pipeline(payload as Readable, guarded, () => undefined);
    return guarded;
  };
}

/** @implements REQ-ARC-001, REQ-ARC-003, REQ-ALB-001, REQ-GCS-004 */
export function registerMediaRoutes(app: FastifyInstance, { useCases }: RouteContext, media: MediaServices, bodyIdleMs: number = MEDIA_UPLOAD_BODY_IDLE_MS): void {
  const onRequest = requireSession(useCases.authenticate);

  app.addHook('onSend', async (request, reply, payload) => {
    const path = request.url.split('?')[0] ?? request.url;
    if (MEDIA_PATH.test(path) && (reply.statusCode >= 400 || path.endsWith('/access') || path.endsWith('/album/limits'))) reply.header('cache-control', 'no-store');
    return payload;
  });

  // Un solo contador por instancia para las subidas de archivos y de avatar.
  const limiter = uploadLimiter(media.limits.maxConcurrentUploads, bodyIdleMs);

  app.post<PetParams & { Querystring: { kind?: unknown } }>(
    '/api/pets/:petId/media',
    { onRequest, bodyLimit: media.limits.maxBytes + 1, preParsing: limiter },
    async (request, reply) => {
      const item = await useCases.uploadMedia.execute(request.userId, request.params.petId, {
        kind: request.query.kind,
        filename: decodeFilename(request.headers[FILENAME_HEADER]),
        bytes: rawBody(request.body),
      });
      return reply.status(201).send(item);
    },
  );

  app.get<PetParams & { Querystring: { kind?: unknown; page?: unknown } }>('/api/pets/:petId/media', { onRequest }, async (request) =>
    useCases.listMedia.execute(request.userId, request.params.petId, { kind: request.query.kind, page: request.query.page }),
  );

  // Límite del álbum (REQ-ALB5-005): `{photoCount, maxPhotosPerPet}` para «N de M fotos»; el 409 no lleva la cifra (ProblemDetails es cerrado).
  app.get<PetParams>('/api/pets/:petId/album/limits', { onRequest }, async (request) => useCases.albumLimits.execute(request.userId, request.params.petId));

  app.get<MediaParams>('/api/pets/:petId/media/:mediaId/access', { onRequest: requireSessionPassiveRenewal(useCases.authenticate) }, async (request) =>
    useCases.mediaAccess.execute(request.userId, request.params.petId, request.params.mediaId),
  );

  app.delete<MediaParams>('/api/pets/:petId/media/:mediaId', { onRequest }, async (request, reply) => {
    await useCases.deleteMedia.execute(request.userId, request.params.petId, request.params.mediaId);
    return reply.status(204).send();
  });

  // Avatar (REQ-AVA-001, 021 Bloque N): cuerpo crudo JPEG/PNG/WebP de la imagen COMPLETA, hasta 2 MiB; el tipo lo decide la firma, no el Content-Type.
  // `?focusX=&focusY=` opcional (ambos o ninguno): se valida ANTES de leer el cuerpo (422 `ERR-PRF21-AVATAR-FOCUS-INVALID`, REQ-PRF21-007, EDGE-021-022).
  const focusGuard = async (request: FastifyRequest<{ Querystring: { focusX?: unknown; focusY?: unknown } }>): Promise<void> => {
    if (!parseAvatarFocusQuery(request.query.focusX, request.query.focusY).ok) throw new AvatarProblemError('ERR-PRF21-AVATAR-FOCUS-INVALID');
  };
  app.put<PetParams & { Querystring: { focusX?: unknown; focusY?: unknown } }>(
    '/api/pets/:petId/avatar',
    { onRequest: [onRequest, focusGuard], bodyLimit: AVATAR_FULL_MAX_BYTES + 1, preParsing: limiter },
    async (request) => {
      const parsed = parseAvatarFocusQuery(request.query.focusX, request.query.focusY);
      return useCases.putAvatar.execute(request.userId, request.params.petId, rawBody(request.body), parsed.ok ? parsed.focus : null);
    },
  );

  // Reencuadre sin volver a subir (REQ-PRF21-007): no cambia `avatarVersion`, objeto ni cola. Cuerpo JSON `{x, y}` enteros 0..100.
  app.patch<PetParams & { Body: unknown }>('/api/pets/:petId/avatar/focus', { onRequest }, async (request, reply) => {
    const focus = parseAvatarFocusBody(jsonBodyOrUndefined(request.body));
    if (focus === null) throw new AvatarProblemError('ERR-PRF21-AVATAR-FOCUS-INVALID');
    reply.header('cache-control', 'no-store');
    return useCases.patchAvatarFocus.execute(request.userId, request.params.petId, focus);
  });

  app.get<PetParams & { Querystring: { v?: unknown } }>('/api/pets/:petId/avatar', { onRequest }, async (request, reply) => {
    const image = await useCases.getAvatar.execute(request.userId, request.params.petId, request.query.v);
    // `v` igual a la versión actual: inmutable (la URL cambia con cada versión); en otro caso el navegador revalida (REQ-AVA-001, RR-04).
    return reply
      .header('cache-control', image.immutable ? 'private, max-age=31536000, immutable' : 'no-cache')
      .header('vary', 'Cookie')
      .type(image.contentType)
      .send(Buffer.from(image.bytes));
  });

  app.delete<PetParams>('/api/pets/:petId/avatar', { onRequest }, async (request, reply) => {
    await useCases.deleteAvatar.execute(request.userId, request.params.petId);
    return reply.status(204).send();
  });
}
