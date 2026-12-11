/** @implements SC-015-022, SC-015-027, SC-015-028, SC-015-029, EDGE-015-024 */
/**
 * Superficie PÚBLICA del enlace temporal de cuidador (Feature 015, Bloque E, GH #90; T2056; `contracts/openapi/care-links.openapi.yaml` 0.4.0): `POST /api/care-links/open`, `/log` y `/log/revert`.
 * Capacidad por token en el CUERPO JSON (D5; nunca en ruta ni consulta), sin sesión, sin CORS y con `credentials: omit` en la SPA: una cookie `argos_session` no cambia nada (INV-ENL15-002, INV-ENL15-008).
 *
 * - TODA respuesta del espacio `/api/care-links/**` y del shell `/c/*` (200, 201, 204, 400, 403, 404, 413, 415, 429 y 5xx; `HEAD`, `OPTIONS`, rutas desconocidas y URL mal codificada incluidas) lleva
 *   `Cache-Control: no-store`, `X-Robots-Tag: noindex` y `Referrer-Policy: no-referrer` (INV-ENL15-005, B-1, B-2): se fijan en `onRequest` y se reafirman en `onSend` (también sobre los estáticos).
 * - Orden: `X-Argos-Request` (403, guarda global) → límite por IP (429; TODA petición del espacio, antes de leer el cuerpo ni consultar nada) → cuerpo (415/400/413, `bodyLimit` bajo) →
 *   token (404 uniforme: ausente, mal formado, de cualquier largo, inexistente, vencido o revocado; mismo trabajo de consulta) → límite por token (429, solo en escrituras) → esquema (422) → dominio (409/422).
 * - `instance` de `application/problem+json` es una constante del espacio (INV-ENL15-006): no contiene el token ni la ruta. Un único mecanismo (`setNotFoundHandler`, `setErrorHandler` y `frameworkErrors`)
 *   responde el MISMO 404 a cualquier ruta o método no definido del prefijo.
 *
 * @implements REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-007, INV-ENL15-001, INV-ENL15-002, INV-ENL15-005, INV-ENL15-006, INV-ENL15-008, EDGE-015-018, EDGE-015-026, EDGE-015-047
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { LogViaCareLinkUseCase, OpenCareLinkUseCase, RevertViaCareLinkUseCase } from '../../../application/use-cases/care-link-use-cases.ts';
import type { ApplicationDeps } from '../../../application/use-cases/use-case-support.ts';
import { CARE_LINK_PUBLIC_BODY_LIMIT_BYTES, CARE_LINK_PUBLIC_PROBLEM_INSTANCE, CARE_LINK_READS_PER_IP_PER_MINUTE } from '../../../domain/platform/feature-015-limits.ts';
import { DomainError } from '../../../generated/v39/index.ts';
import { DomainError as DomainErrorV46 } from '../../../generated/v46/index.ts';
import { AttachCareActionPhotoByLinkUseCase } from '../../../application/use-cases/care-action-photo-use-cases.ts';
import { AVATAR_FULL_MAX_BYTES } from '../../../domain/media/avatar-full-limits.ts';
import { CARE_PHOTO_MULTIPART_ENVELOPE_BYTES } from '../../../domain/platform/feature-023-limits.ts';
import { MultipartFormError, multipartBoundary, parseCarePhotoLinkForm } from '../care-photo-multipart.ts';
import { CareLinkRateLimiter } from '../care-link-rate-limit.ts';
import { EmergencyScanLimiter } from '../emergency-scan-limiter.ts';
import { PROBLEM_CONTENT_TYPE } from '../plugins/problem-details.ts';
import { CONTENT_SECURITY_POLICY } from '../plugins/security-headers.ts';

export const CARE_LINK_API_PREFIX = '/api/care-links';
export const CARE_LINK_PAGE_PREFIX = '/c';

/** La ruta pertenece al espacio público del enlace (`/api/care-links…` o el shell `/c…`). */
export const isCareLinkPublicPath = (url: string): boolean => {
  const path = url.split(/[?#]/, 1)[0] ?? '';
  return path === CARE_LINK_API_PREFIX || path.startsWith(`${CARE_LINK_API_PREFIX}/`) || path === CARE_LINK_PAGE_PREFIX || path.startsWith(`${CARE_LINK_PAGE_PREFIX}/`);
};

/** Las tres cabeceras de INV-ENL15-005 (más `nosniff`). */
function applyPublicHeaders(reply: { header(name: string, value: string): unknown }): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('X-Robots-Tag', 'noindex');
  reply.header('Referrer-Policy', 'no-referrer');
  reply.header('X-Content-Type-Options', 'nosniff');
}

/**
 * Cabeceras de todo el espacio, incluso las respuestas que se generan ANTES de llegar al plugin (403 CSRF global, 404 de los estáticos del shell): `onRequest` las fija y `onSend` las reafirma.
 * Debe registrarse antes del guarda CSRF.
 */
export function registerCareLinkPublicHeaders(app: FastifyInstance): void {
  app.addHook('onRequest', async (request, reply) => {
    if (isCareLinkPublicPath(request.url)) applyPublicHeaders(reply);
  });
  app.addHook('onSend', async (request, reply, payload) => {
    if (isCareLinkPublicPath(request.url)) applyPublicHeaders(reply);
    return payload;
  });
}

/** Error propio del espacio público con estado fijo (400, 413, 415): cuerpo del catálogo, sin eco de nada de la petición. */
class PublicHttpError extends Error {
  constructor(readonly statusCode: 400 | 413 | 415) {
    super('Petición no válida.');
  }
}

interface DomainErrorLike {
  readonly code: string;
  readonly status: number;
  readonly retryAfterSeconds?: unknown;
  readonly existing?: unknown;
  toProblemDetails(instance: string | null): Record<string, unknown>;
}

const isDomainError = (error: unknown): error is DomainErrorLike =>
  typeof error === 'object' && error !== null && typeof (error as DomainErrorLike).code === 'string' && typeof (error as DomainErrorLike).status === 'number' && typeof (error as DomainErrorLike).toProblemDetails === 'function';

const INSTANCE = CARE_LINK_PUBLIC_PROBLEM_INSTANCE;
/** Unica ruta del espacio con multipart y mayor limite (023, Bloque I, B3): `POST /api/care-links/photo`. */
const PHOTO_PATH = '/api/care-links/photo';
const PHOTO_BODY_LIMIT_BYTES = AVATAR_FULL_MAX_BYTES + CARE_PHOTO_MULTIPART_ENVELOPE_BYTES;

function sendProblem(reply: FastifyReply, status: number, problem: Record<string, unknown>, retryAfterSeconds?: number): FastifyReply {
  applyPublicHeaders(reply);
  if (retryAfterSeconds !== undefined) reply.header('Retry-After', String(retryAfterSeconds));
  return reply.status(status).type(PROBLEM_CONTENT_TYPE).send(problem);
}

const sendDomain = (reply: FastifyReply, error: DomainErrorLike): FastifyReply => {
  const problem = { ...error.toProblemDetails(INSTANCE) };
  // 409 de doble registro: solo la autoría genérica, la hora y el estado (INV-ENL15-009).
  if (error.code === 'ERR-CAR12-ALREADY-LOGGED' && typeof error.existing === 'object' && error.existing !== null) problem['existing'] = error.existing;
  return sendProblem(reply, error.status, problem, typeof error.retryAfterSeconds === 'number' ? error.retryAfterSeconds : undefined);
};

const notFound = (reply: FastifyReply): FastifyReply => sendDomain(reply, new DomainError('ERR-ENL15-LINK-NOT-FOUND') as unknown as DomainErrorLike);

/** Contador del espacio por instancia de Fastify: el `frameworkErrors` de `app.ts` se construye antes de registrar las rutas y lo busca aquí. */
const failures = new WeakMap<object, (request: FastifyRequest, reply: FastifyReply) => FastifyReply>();

/**
 * `frameworkErrors` de la instancia: una URL mal codificada bajo el espacio público responde el 404 uniforme (y cuenta para la IP); fuera de él se delega en `next`.
 * @implements INV-ENL15-005, INV-ENL15-006
 */
export function careLinkFrameworkErrors(next: (error: Error, request: FastifyRequest, reply: FastifyReply) => void): (error: Error, request: FastifyRequest, reply: FastifyReply) => void {
  return (error, request, reply) => {
    const failure = failures.get(request.server);
    if (failure !== undefined && isCareLinkPublicPath(request.raw.url ?? '')) {
      failure(request, reply);
      return;
    }
    next(error, request, reply);
  };
}

/** Cuerpo JSON de objeto: tipo distinto de JSON, 415; JSON ilegible, 400; ausente o de otra forma, `{}` (el token ausente es el 404 uniforme). */
function readBody(request: FastifyRequest): Record<string, unknown> {
  const type = request.headers['content-type'];
  const bytes = request.body instanceof Uint8Array ? request.body : null;
  const hasBody = bytes !== null && bytes.byteLength > 0;
  if (type !== undefined ? !/^application\/json\s*(?:;|$)/i.test(type) : hasBody) throw new PublicHttpError(415);
  if (!hasBody) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new PublicHttpError(400);
  }
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
}

export interface CareLinkPublicRoutesOptions {
  /** Clave HMAC (≥ 32 caracteres) que reduce la IP efectiva a la clave opaca del contador. */
  readonly ipSecret: string;
  readonly clock: { now(): Date };
  /** Contador por IP inyectable (pruebas); ausente = uno nuevo con `CARE_LINK_READS_PER_IP_PER_MINUTE`. */
  readonly ipLimiter?: EmergencyScanLimiter;
  /** Límite por hash de token (escrituras); ausente = uno nuevo. */
  readonly tokenLimiter?: CareLinkRateLimiter;
}

/** @implements REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-007, INV-ENL15-001, INV-ENL15-005, INV-ENL15-006 */
export async function registerCareLinkPublicRoutes(app: FastifyInstance, deps: ApplicationDeps, options: CareLinkPublicRoutesOptions): Promise<void> {
  const nowMs = (): number => options.clock.now().getTime();
  const ipLimiter = options.ipLimiter ?? new EmergencyScanLimiter({ secret: options.ipSecret, nowMs, maxPerMinute: CARE_LINK_READS_PER_IP_PER_MINUTE });
  const tokenLimiter = options.tokenLimiter ?? new CareLinkRateLimiter(nowMs);
  const open = new OpenCareLinkUseCase(deps);
  const log = new LogViaCareLinkUseCase(deps);
  const revert = new RevertViaCareLinkUseCase(deps);
  const attachPhoto = new AttachCareActionPhotoByLinkUseCase(deps);
  /** Cuenta la petición del espacio por IP y, si superó el tope, responde el 429 uniforme. */
  const count = (request: FastifyRequest, reply: FastifyReply): boolean => {
    const verdict = ipLimiter.hit(request.ip);
    if (!verdict.limited) return false;
    sendDomain(reply, Object.assign(new DomainError('ERR-RATE-LIMITED'), { retryAfterSeconds: verdict.retryAfterSeconds }) as unknown as DomainErrorLike);
    return true;
  };
  // `frameworkErrors` corre antes de los hooks `onRequest`: la CSP global no se ha puesto aún.
  failures.set(app, (request, reply) => {
    reply.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    return count(request, reply) ? reply : notFound(reply);
  });
  const afterToken = (tokenHash: string): void => tokenLimiter.consume('TOKEN', tokenHash);
  const routeOptions = { bodyLimit: CARE_LINK_PUBLIC_BODY_LIMIT_BYTES };

  await app.register(
    async (plugin) => {
      plugin.addHook('onRequest', async (request, reply) => {
        applyPublicHeaders(reply);
        if (count(request, reply)) return reply;
        return undefined;
      });
      plugin.setNotFoundHandler((_request, reply) => notFound(reply));
      plugin.setErrorHandler((error, request, reply) => {
        if (isDomainError(error)) return sendDomain(reply, error);
        const code = (error as { code?: unknown }).code;
        if (error instanceof PublicHttpError) return sendProblem(reply, error.statusCode, { ...new DomainError('ERR-SCHEMA-VALIDATION-FAILED').toProblemDetails(INSTANCE) });
        if (error instanceof MultipartFormError) return sendProblem(reply, 400, { ...new DomainError('ERR-SCHEMA-VALIDATION-FAILED').toProblemDetails(INSTANCE) });
        if (code === 'FST_ERR_CTP_BODY_TOO_LARGE' && request.url.split('?', 1)[0] === PHOTO_PATH) return sendDomain(reply, new DomainErrorV46('ERR-FOT23-TOO-LARGE') as unknown as DomainErrorLike);
        if (code === 'FST_ERR_CTP_BODY_TOO_LARGE') return sendProblem(reply, 413, { ...new DomainError('ERR-SCHEMA-VALIDATION-FAILED').toProblemDetails(INSTANCE) });
        if (typeof code === 'string' && code.startsWith('FST_')) return sendProblem(reply, 400, { ...new DomainError('ERR-SCHEMA-VALIDATION-FAILED').toProblemDetails(INSTANCE) });
        request.log.error({ err: error }, 'error no previsto en la superficie pública del enlace temporal');
        return sendDomain(reply, new DomainError('ERR-INTERNAL-UNEXPECTED') as unknown as DomainErrorLike);
      });

      plugin.post('/open', routeOptions, async (request, reply) => reply.status(200).send(await open.execute(readBody(request)['token'])));
      plugin.post('/log', routeOptions, async (request, reply) => {
        const body = readBody(request);
        const { entry, created } = await log.execute(body['token'], body, afterToken);
        return reply.status(created ? 201 : 200).send(entry);
      });
      // 023 Bloque I (B3, REQ-FOT23-004): unica ruta con multipart y mayor limite. Orden: X-Argos-Request (global) -> limite por IP (hook del espacio) -> disponibilidad (404 uniforme) -> tipo multipart (415, ANTES de leer)
      // -> lectura acotada (413 por Content-Length/limite) -> multipart estricto (400) -> token (404 uniforme) -> limite por token -> cuota diaria -> accion propia y ventana -> validacion y saneo de la imagen.
      plugin.post(
        '/photo',
        {
          bodyLimit: PHOTO_BODY_LIMIT_BYTES,
          onRequest: async (request) => {
            if (deps.carePhotoEnabled !== true) throw new DomainError('ERR-ENL15-LINK-NOT-FOUND');
            if (multipartBoundary(request.headers['content-type']) === null) throw new PublicHttpError(415);
          },
        },
        async (request, reply) => {
          const boundary = multipartBoundary(request.headers['content-type'])!;
          const body = request.body instanceof Uint8Array ? request.body : new Uint8Array();
          const form = parseCarePhotoLinkForm(body, boundary);
          const stored = await attachPhoto.execute(form.token, form.actionId, form.photo, afterToken);
          return reply.status(200).send({ actionId: stored.actionId, purgeAfter: stored.purgeAfter });
        },
      );
      plugin.post('/log/revert', routeOptions, async (request, reply) => {
        const body = readBody(request);
        await revert.execute(body['token'], body, afterToken);
        return reply.status(204).send();
      });
    },
    { prefix: CARE_LINK_API_PREFIX },
  );
}
