/**
 * `GET /api/account/country-hint` (020, T2795; contrato `country-hint.openapi.yaml` 0.1.0; REQ-LOC20-003, REQ-LOC20-004, INV-020-004, EDGE-020-005, NFR-020-003). Exige sesión y `X-Argos-Request`; responde
 * `{ country }` con el código ISO de la cabecera `CF-IPCountry` o `null`, con `Cache-Control: no-store`. La aplicación no lee ni registra la IP (el log de la plataforma queda fuera de su control) ni escribe el
 * país en logs, auditoría o base de datos. La cabecera solo es de confianza donde `X-Origin-Verify` es obligatorio (production/staging); en desarrollo solo ordena un selector. Limitador propio por usuario.
 *
 * @implements REQ-LOC20-004, INV-020-004, EDGE-020-005, NFR-020-003
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { DomainError } from '../../../generated/index.ts';
import { COUNTRY_HEADER, parseCountryHint } from '../country-hint.ts';
import { CSRF_HEADER } from '../plugins/csrf-guard.ts';
import { requireSession } from '../plugins/session-auth.ts';
import type { SceneRateLimiter } from '../scene-rate-limit.ts';
import type { RouteContext } from './use-cases.ts';

export function registerCountryHintRoutes(app: FastifyInstance, { useCases }: RouteContext, limiter: SceneRateLimiter): void {
  // El guardián CSRF global solo protege verbos mutantes; este GET lo exige por contrato (mismo error), antes de la sesión.
  const csrf = async (request: FastifyRequest): Promise<void> => {
    if (request.headers[CSRF_HEADER] !== '1') throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'X-Argos-Request');
  };
  const limited = async (request: FastifyRequest): Promise<void> => limiter.consume('COUNTRY_HINT', request.userId);
  app.get('/api/account/country-hint', { onRequest: [csrf, requireSession(useCases.authenticate), limited] }, async (request, reply) =>
    reply.status(200).header('cache-control', 'no-store').send({ country: parseCountryHint(request.headers[COUNTRY_HEADER]) }),
  );
}
