/** @implements SC-015-052, EDGE-015-038 */
/**
 * Rutas de las métricas públicas y las visitas por fuente (Feature 015, Bloque G, GH #111, T2094; `contracts/openapi/public-metrics.openapi.yaml` 0.2.2).
 * - Públicas, sin sesión y sin cookie: `GET /api/public/stats` (agregados ya filtrados, `Cache-Control: public, max-age=300`, sin `Set-Cookie` ni `Vary: Cookie`) y `POST /api/public/visits`
 *   (cuerpo cerrado `{ src }`; `204` idéntico para una fuente válida o inválida; limitador HMAC efímero de 600 POST por IP y día con `429` + `Retry-After`; el guarda CSRF global responde 403 antes). Nada de la IP,
 *   el agente, el `Referer` ni el `src` crudo se escribe en registros ni respuestas (INV-PUB15-001).
 * - `/admin` (lectura para SUPER_ADMIN, OPERATOR y SUPPORT; la puerta única `admin-gate.ts` ya resolvió sesión y rol): `GET /api/admin/promo/visits` y `POST /api/admin/promo/qr` (no escribe estado); `no-store`.
 *
 * @implements REQ-PUB15-002, REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001, INV-PUB15-002, ERR-RATE-LIMITED
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { PublicMetricsUseCases } from '../../../application/use-cases/public-metrics-use-cases.ts';
import { DomainError } from '../../../generated/index.ts';
import { adminSessionOfRequest } from '../admin-session-context.ts';
import type { PromoVisitRateLimiter } from '../promo-visit-rate-limit.ts';
import { jsonBody } from '../request-input.ts';
import { ADMIN_API_CONTENT_SECURITY_POLICY, hasForeignOrigin, uniformNotFound } from './admin.routes.ts';
import type { RouteContext } from './use-cases.ts';

const PUBLIC_STATS_CACHE_CONTROL = 'public, max-age=300';

/** @implements REQ-PUB15-002, REQ-PUB15-003, INV-PUB15-001, INV-PUB15-002 */
export function registerPublicMetricsRoutes(app: FastifyInstance, useCases: PublicMetricsUseCases, limiter: PromoVisitRateLimiter): void {
  app.get('/api/public/stats', async (_request, reply) => reply.status(200).header('cache-control', PUBLIC_STATS_CACHE_CONTROL).send(await useCases.getPublicStats.execute()));

  app.post<{ Body: unknown }>('/api/public/visits', async (request, reply) => {
    const verdict = limiter.hit(request.ip);
    if (verdict.limited) throw Object.assign(new DomainError('ERR-RATE-LIMITED'), { retryAfterSeconds: verdict.retryAfterSeconds });
    await useCases.recordPromoVisit.execute(jsonBody(request.body));
    return reply.status(204).header('cache-control', 'no-store').send();
  });
}

/** @implements REQ-PUB15-004 */
export function registerAdminPromoRoutes(app: FastifyInstance, { publicBaseUrl }: RouteContext, useCases: PublicMetricsUseCases): void {
  const noStore = (reply: FastifyReply): FastifyReply => reply.header('cache-control', 'no-store').header('content-security-policy', ADMIN_API_CONTENT_SECURITY_POLICY);
  const gate = (write: boolean) => async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    if (adminSessionOfRequest(request) === undefined) return uniformNotFound(reply);
    if (write && hasForeignOrigin(request)) throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'Origin');
    return undefined;
  };

  app.get('/api/admin/promo/visits', { onRequest: gate(false) }, async (request, reply) => noStore(reply).status(200).send(await useCases.getAdminVisitsBySource.execute(request.query)));

  app.post<{ Body: unknown }>('/api/admin/promo/qr', { onRequest: gate(true) }, async (request, reply) => noStore(reply).status(200).send(await useCases.createAdminPromoQr.execute(jsonBody(request.body), publicBaseUrl)));
}
