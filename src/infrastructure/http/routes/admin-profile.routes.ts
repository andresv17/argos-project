/**
 * Rutas del perfil propio del administrador (feature 021, Bloque I-bis, `[GH:#139]`; REQ-ADM21-005..009; esquema `admin-profile`; la parte editable del OpenAPI está pendiente de `/architect`):
 * - `GET`/`PUT /api/admin/profile`: nombre y preferencias; `PUT` exige `If-Match` (428 ausente, 412 obsoleto); sin fila, 200 con valores por defecto (EDGE-021-031); sin `adminId` en ninguna dirección.
 * - `PUT`/`GET`/`DELETE /api/admin/profile/avatar`: foto propia (cuerpo crudo JPEG/PNG/WebP <= 512 KiB cuadrada, 64..1024); `GET` solo de la sesión con `nosniff`, `Vary: Cookie` y `private`; `DELETE`
 *   idempotente. La clave del objeto nunca sale. Las subidas consumen un límite por administrador ANTES de leer el cuerpo.
 * - `POST /api/admin/session/revoke-others`: revoca las demás sesiones del mismo administrador (conserva la actual) y devuelve el conteo.
 * Toda ruta pasa por la puerta única (`admin-gate.ts`): solo `argos_admin_session` (con `argos_session`, el 404 uniforme, EDGE-021-030). El sujeto es SIEMPRE el `adminId` de la sesión (INV-021-012).
 *
 * @implements REQ-ADM21-005, REQ-ADM21-006, REQ-ADM21-007, REQ-ADM21-009, INV-021-012, INV-021-013, EDGE-021-030, EDGE-021-031, EDGE-021-032
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { userAvatarMimeOf } from '../../../domain/images/user-avatar-image.ts';
import { USER_AVATAR_MAX_BYTES } from '../../../domain/media/index.ts';
import { DomainError } from '../../../generated/v37/index.ts';
import { adminSessionOfRequest } from '../admin-session-context.ts';
import { jsonBody, rawBody } from '../request-input.ts';
import type { SceneRateLimiter } from '../scene-rate-limit.ts';
import { ADMIN_API_CONTENT_SECURITY_POLICY, adminSessionTokenOf, hasForeignOrigin, uniformNotFound } from './admin.routes.ts';
import type { RouteContext } from './use-cases.ts';

const noStore = (reply: FastifyReply): FastifyReply => reply.header('cache-control', 'no-store').header('content-security-policy', ADMIN_API_CONTENT_SECURITY_POLICY);
const declaredType = (request: FastifyRequest): string => String(request.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();

/** @implements REQ-ADM21-005, REQ-ADM21-006, REQ-ADM21-007, REQ-ADM21-009 */
export function registerAdminProfileRoutes(app: FastifyInstance, { useCases }: RouteContext, avatarLimiter: SceneRateLimiter): void {
  /** `onRequest` de las escrituras: sesión (la puerta única ya la resolvió) y origen propio, ANTES de leer cualquier cuerpo. */
  const writeGate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    if (adminSessionOfRequest(request) === undefined) return uniformNotFound(reply);
    if (hasForeignOrigin(request)) throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'Origin');
    return undefined;
  };

  app.get('/api/admin/profile', async (request, reply) => {
    const session = adminSessionOfRequest(request);
    if (session === undefined) return uniformNotFound(reply);
    const { profile, etag } = await useCases.adminGetOwnProfile.execute(session);
    return noStore(reply).header('etag', etag).status(200).send(profile);
  });

  app.put<{ Body: unknown }>('/api/admin/profile', { onRequest: writeGate }, async (request, reply) => {
    const session = adminSessionOfRequest(request)!;
    const { profile, etag } = await useCases.adminUpdateOwnProfile.execute({ session, ifMatch: request.headers['if-match'], body: jsonBody(request.body) });
    return noStore(reply).header('etag', etag).status(200).send(profile);
  });

  // Foto propia: el límite por administrador se consume tras autenticar y ANTES de leer el cuerpo; el tipo declarado debe coincidir con la firma (como la foto de cuenta, H-2).
  app.put<{ Body: unknown }>(
    '/api/admin/profile/avatar',
    {
      onRequest: [writeGate, async (request: FastifyRequest) => avatarLimiter.consume('ADMIN_AVATAR', adminSessionOfRequest(request)?.adminId ?? '')],
      bodyLimit: USER_AVATAR_MAX_BYTES + 1,
    },
    async (request, reply) => {
      const session = adminSessionOfRequest(request)!;
      const bytes = rawBody(request.body);
      if (bytes.length <= USER_AVATAR_MAX_BYTES && declaredType(request) !== userAvatarMimeOf(bytes)) throw new DomainError('ERR-MEDIA-TYPE-NOT-ALLOWED');
      const result = await useCases.adminPutOwnAvatar.execute(session.adminId, bytes);
      return noStore(reply).status(200).send(result);
    },
  );

  app.get<{ Querystring: { v?: unknown } }>('/api/admin/profile/avatar', async (request, reply) => {
    const session = adminSessionOfRequest(request);
    if (session === undefined) return uniformNotFound(reply);
    const image = await useCases.adminGetOwnAvatar.execute(session.adminId, request.query.v);
    return reply
      .header('cache-control', image.cacheable ? 'private, max-age=300' : 'private, no-cache')
      .header('vary', 'Cookie')
      .header('x-content-type-options', 'nosniff')
      .type(image.contentType)
      .send(Buffer.from(image.bytes));
  });

  app.delete('/api/admin/profile/avatar', { onRequest: writeGate }, async (request, reply) => {
    await useCases.adminDeleteOwnAvatar.execute(adminSessionOfRequest(request)!.adminId);
    return noStore(reply).status(204).send();
  });

  app.post('/api/admin/session/revoke-others', { onRequest: writeGate }, async (request, reply) => {
    const session = adminSessionOfRequest(request)!;
    const token = adminSessionTokenOf(request);
    if (token === null) return uniformNotFound(reply);
    return noStore(reply).status(200).send(await useCases.adminRevokeOtherSessions.execute({ adminId: session.adminId, sessionToken: token }));
  });
}
