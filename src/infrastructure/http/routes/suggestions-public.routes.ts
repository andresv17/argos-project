/**
 * Zona publica de Sugerencias (022, T3312; contrato `suggestions` 0.1.0): `GET /api/suggestions/roadmap`, «En esto estamos trabajando». ANONIMA por diseno (sin sesion ni cookie ni `X-Argos-Request`);
 * solo titulo publico curado y categoria (INV-022-003). Funcion apagada = 404 uniforme (text/plain `Not Found`). `Cache-Control: no-store`.
 *
 * @implements REQ-SUG22-007, REQ-SUG22-010, INV-022-003
 */
import type { FastifyInstance } from 'fastify';
import { SuggestionsDisabledError } from '../../../application/use-cases/suggestions-use-cases.ts';
import type { RouteContext } from './use-cases.ts';

export function registerSuggestionsPublicRoutes(app: FastifyInstance, { useCases }: Pick<RouteContext, 'useCases'>): void {
  app.get('/api/suggestions/roadmap', async (_request, reply) => {
    try {
      const roadmap = await useCases.getSuggestionsRoadmap.execute();
      return reply.header('cache-control', 'no-store').header('x-content-type-options', 'nosniff').status(200).send(roadmap);
    } catch (error) {
      if (error instanceof SuggestionsDisabledError) return reply.status(404).type('text/plain; charset=utf-8').send('Not Found');
      throw error;
    }
  });
}
