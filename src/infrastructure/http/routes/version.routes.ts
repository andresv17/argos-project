/** @implements SC-015-046 */
/**
 * `GET /api/version` (feature 015, Bloque G, T2092; REQ-PUB15-001, NFR-015-003): versión SemVer del portal, pública, sin sesión, sin cookie y sin más datos que `{ version }`
 * (contrato `public-metrics.openapi.yaml`, operación `getVersion`). La versión sale de la única fuente (`package.json`, ver `config/app-version.ts`).
 *
 * @implements REQ-PUB15-001, NFR-015-003
 */
import type { FastifyInstance } from 'fastify';
import { appVersion } from '../../config/app-version.ts';

export function registerVersionRoutes(app: FastifyInstance): void {
  app.get('/api/version', async (_request, reply) => reply.status(200).header('cache-control', 'public, max-age=300').send({ version: appVersion() }));
}
