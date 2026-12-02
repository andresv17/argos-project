/**
 * Estáticos de dist/ con @fastify/static y fallback SPA a index.html (solo GET/HEAD fuera de /api/* y /assets/*).
 * Dotfiles (segmentos con punto inicial, también /.well-known/*) dan 404 sin contenido ni SPA; sin listado de directorios; rutas con traversal codificado, barras dobles o invertidas y byte
 * nulo dan 404 sin contenido. El fallback no se aplica a rutas con extensión en el último segmento (parecen archivos:
 * el cliente o el analizador de URL pueden haber normalizado un traversal a /secret.txt, que no debe devolver index.html).
 * 009 (REQ-ADM9-001, T1235): `GET /admin` sirve `admin.html` (entrada y bundle propios del portal: pantalla de acceso; sin `admin.html` en `root` falla cerrado: 404 uniforme, nunca el index.html de usuarios, INV-ADM9-002); toda subruta `/admin/…` responde el 404 uniforme (la cookie de administración `Path=/api/admin` nunca viaja a ellas).
 * @implements REQ-CLD-001, REQ-CLD-009, SC-CLD-022, REQ-ADM9-001, EDGE-009-008
 */

import { existsSync } from 'node:fs';
import { join, sep } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

export interface StaticAssetsOptions {
  readonly root: string;
}

const IMMUTABLE = 'public, max-age=31536000, immutable';
const NO_CACHE = 'no-cache';
// Incluye cualquier segmento que empiece por punto (dotfiles): 404 uniforme; @fastify/static con dotfiles:'deny' lanzaría un 403 sin código FST_* que acabaría en 500.
const SUSPICIOUS = /%2e|%2f|%5c|%00|\\|\/\/|\.\.|\/\./i;
const ENCODED_TRAVERSAL = /%2e|%2f|%5c|%00/i;

export async function registerStaticAssets(app: FastifyInstance, { root }: StaticAssetsOptions): Promise<void> {
  const hasAdminEntry = existsSync(join(root, 'admin.html'));
  const assetsDir = `${root}${sep}assets${sep}`;
  // Traversal codificado, barras dobles/invertidas y byte nulo: 404 uniforme antes de tocar el sistema de archivos.
  app.addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    const lower = path.toLowerCase();
    // SEN-T1238-01: la API de administración no admite rutas no canónicas (porcentaje, punto y coma, barras dobles, puntos): 404 uniforme, nunca la respuesta de la ruta canónica.
    if ((lower === '/api/admin' || lower.startsWith('/api/admin/')) && (/[%;]/.test(path) || SUSPICIOUS.test(path))) return reply.status(404).type('text/plain; charset=utf-8').send('Not Found');
    if (!lower.startsWith('/api/') && SUSPICIOUS.test(path)) return reply.status(404).type('text/plain; charset=utf-8').send('Not Found');
    return undefined;
  });

  await app.register(fastifyStatic, {
    root,
    dotfiles: 'deny',
    index: ['index.html'],
    list: false,
    cacheControl: false,
    // 018 (B9, H-018-B3-01): un traversal con codificación porcentual bajo /api/ (`..%2f`, `%2e%2e`, `%5c`, `%00`) que no coincide con ninguna ruta llegaba al comodín de @fastify/static y acababa en 500;
    // aquí se niega y responde el 404 del manejador de no encontrados. No afecta a las rutas con su propio 404 uniforme (`/api/shared`, `/api/emergency`…), que se resuelven antes.
    allowedPath: (pathName) => !(pathName.toLowerCase().startsWith('/api/') && ENCODED_TRAVERSAL.test(pathName)),
    wildcard: true,
    setHeaders: (res, filePath) => {
      res.header('Cache-Control', filePath.startsWith(assetsDir) ? IMMUTABLE : NO_CACHE);
    },
  });

  app.setNotFoundHandler(async (request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    // 009 (REQ-ADM9-001, EDGE-009-008): del portal solo se sirve `GET /admin` (la pantalla de acceso); cualquier subruta (`/admin/…`) es el mismo 404 que una ruta inexistente de /api/.
    if (path.startsWith('/admin/')) return reply.status(404).type('text/plain; charset=utf-8').send('Not Found');
    if (path === '/admin') {
      if (!isRead || !hasAdminEntry) return reply.status(404).type('text/plain; charset=utf-8').send('Not Found');
      return reply.header('Cache-Control', NO_CACHE).sendFile('admin.html');
    }
    // SEN-T1238-01: los prefijos reservados se comparan sin distinguir mayúsculas (`/API/…`, `/ASSETS/…` dan el 404 uniforme, nunca el index.html).
    const lower = path.toLowerCase();
    // 018 (B9, H-018-B5-ZAP-01): `/api` a secas también es API (404 text/plain), no el HTML del SPA.
    const spa = isRead && lower !== '/api' && !lower.startsWith('/api/') && !lower.startsWith('/assets/') && !SUSPICIOUS.test(path) && !/\.[^/]*$/.test(path);
    if (!spa) return reply.status(404).type('text/plain; charset=utf-8').send('Not Found');
    return reply.header('Cache-Control', NO_CACHE).sendFile('index.html');
  });
}
