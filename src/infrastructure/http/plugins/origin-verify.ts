/**
 * Verificación de origen Cloudflare (`X-Origin-Verify`): con `ARGOS_ORIGIN_VERIFY_SECRET` (obligatorio en production/staging; el guard lanza con secreto vacío, fail-closed),
 * rechaza con 403 toda petición que llegue directo a `*.run.app` sin pasar por Cloudflare (mitiga H-01 a costo $0).
 * Excluye las sondas de Cloud Run (`/healthz`, `/readyz`) y las rutas internas autenticadas por OIDC de Google
 * (`/internal/maintenance`, `/internal/scene-worker`).
 *
 * @implements EDGE-018-004, EDGE-018-007, EDGE-018-008, EDGE-018-012, EDGE-018-015, REQ-IAC18-007
 */

import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { AppConfigError } from '../../config/app-config.ts';

export const ORIGIN_VERIFY_HEADER = 'x-origin-verify';

const ORIGIN_VERIFY_EXEMPT_PATHS: ReadonlySet<string> = new Set([
  '/healthz',
  '/readyz',
  '/internal/maintenance',
  '/internal/scene-worker',
]);

function constantTimeEquals(received: string, expected: Buffer): boolean {
  const receivedBuf = Buffer.from(received, 'utf8');
  if (receivedBuf.length !== expected.length) return false;
  return timingSafeEqual(receivedBuf, expected);
}

export function registerOriginVerifyGuard(app: FastifyInstance, secret: string): void {
  if (secret === '') throw new AppConfigError(['ARGOS_ORIGIN_VERIFY_SECRET']);
  const expected = Buffer.from(secret, 'utf8');
  app.addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    if (ORIGIN_VERIFY_EXEMPT_PATHS.has(path)) return;
    const header = request.headers[ORIGIN_VERIFY_HEADER];
    if (typeof header !== 'string' || !constantTimeEquals(header, expected)) {
      return reply.code(403).header('Cache-Control', 'no-store').type('text/plain; charset=utf-8').send('Forbidden');
    }
  });
}
