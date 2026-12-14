/**
 * Errores HTTP como RFC 9457 (`application/problem+json`) desde el catálogo.
 * - `DomainError` → su `status` y `toProblemDetails(ruta)`, incluido `finalState` cuando la importación terminó en
 *   `ROLLED_BACK` o `UNKNOWN`.
 * - Errores de Fastify de la petición (cuerpo demasiado grande, URL inválida…) → ERR-SCHEMA-VALIDATION-FAILED (422);
 *   en `POST /api/backup/import` y `/import/preview`, el cuerpo demasiado grande es ERR-BACKUP-PAYLOAD-TOO-LARGE con `finalState`
 *   `ROLLED_BACK`, igual que si lo rechazara STATE-BACKUP-001.
 * - Cualquier otro error → ERR-INTERNAL-UNEXPECTED (500) con el detalle del catálogo: sin mensaje ni traza internos.
 *
 * @implements SC-017-003, ERR-INTERNAL-UNEXPECTED, ERR-BACKUP-PAYLOAD-TOO-LARGE, INV-ARCH-004, ERR-SCENE-NO-PETS, NFR-020-004
 */

import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { DomainError } from '../../../generated/index.ts';
// El catálogo 3.1.0 (feature 004) añade códigos que el 002 no tiene (ERR-REC-CONFLICT): su DomainError es otra clase con el mismo contrato.
import { DomainError as DomainErrorV31 } from '../../../generated/v31/index.ts';
// El catálogo 3.3.0 (feature 005) añade ERR-MEDIA-ALBUM-LIMIT: tercera clase con el mismo contrato.
import { DomainError as DomainErrorV33 } from '../../../generated/v33/index.ts';
// El catálogo 3.4.0 (feature 006) añade los ERR-SCENE-*: cuarta clase con el mismo contrato.
import { DomainError as DomainErrorV34 } from '../../../generated/v34/index.ts';
// El catálogo 3.5.0 (feature 009) añade ERR-ACCOUNT-DELETE-* y ERR-ADMIN-*: quinta clase con el mismo contrato.
import { DomainError as DomainErrorV35 } from '../../../generated/v35/index.ts';
// El catálogo 3.6.0 (feature 010) añade ERR-MEN10-ADULT-DECLARATION-REQUIRED: sexta clase con el mismo contrato.
import { DomainError as DomainErrorV36 } from '../../../generated/v36/index.ts';
// El catálogo 1.1.0 de la feature 011 añade los ERR-ADM11-*: séptima clase con el mismo contrato.
import { DomainError as DomainErrorV37 } from '../../../generated/v37/index.ts';
// El catálogo de la feature 012 (v38) añade los ERR-OWN12-*, ERR-CHP12-*, ERR-CAR12-*, ERR-QR12-* y ERR-VET12-*: octava clase con el mismo contrato.
import { DomainError as DomainErrorV38 } from '../../../generated/v38/index.ts';
// El catálogo de la feature 015 (v39) añade los ERR-ENL15-*, ERR-ADM15-* y demás: novena clase con el mismo contrato.
import { DomainError as DomainErrorV39 } from '../../../generated/v39/index.ts';
// El catálogo de la feature 016 (v40) añade los ERR-NOT16-* y ERR-PRE16-*: décima clase con el mismo contrato.
import { DomainError as DomainErrorV40 } from '../../../generated/v40/index.ts';
// El catálogo de la feature 020 (v42, T2709, AD-20-04) añade ERR-SCENE-NO-PETS: undécima clase con el mismo contrato; es la que lanza `RequestSceneGenerationUseCase` (T2717), porque `scene-use-cases.ts` importa `DomainError` de `generated/v34`, congelado.
import { DomainError as DomainErrorV42 } from '../../../generated/v42/index.ts';
// 022 (T3269): ERR-AI-* del contrato ai-assistant 0.1.0; el catalogo v44 fusiona 004..020 + los ERR-AI-*.
import { DomainError as DomainErrorV44 } from '../../../generated/v44/index.ts';
import { DomainError as DomainErrorV45 } from '../../../generated/v45/index.ts';
import { DomainError as DomainErrorV46 } from '../../../generated/v46/index.ts';
import { DomainError as DomainErrorV47 } from '../../../generated/v47/index.ts';
import { ERROR_CATALOG as ERROR_CATALOG_V40 } from '../../../generated/v40/errors/error-codes.ts';
import { TermsRequiredError } from '../../../domain/auth/terms-acceptance.ts';
import { EmailInUseError } from '../../../domain/auth/email-in-use.ts';
import { AdminProblemError } from '../../../domain/admin/admin-problems.ts';
import { AvatarProblemError } from '../../../domain/media/avatar-problems.ts';
import { MAX_IMPORT_BYTES } from '../../../application/use-cases/backup-use-cases.ts';

/** 429 por causa de la generacion de escenas (017 A2, REQ-BUG17-010): los segundos de espera viajan en `Retry-After`. */
const SCENE_RETRY_AFTER_CODES: ReadonlySet<string> = new Set(['ERR-SCENE-COOLDOWN-ACTIVE', 'ERR-SCENE-FAILED-LIMIT', 'ERR-SCENE-CLOSED-LIMIT', 'ERR-SCENE-ACTOR-LIMIT']);

export const PROBLEM_CONTENT_TYPE = 'application/problem+json; charset=utf-8';
export const BACKUP_IMPORT_PATH = '/api/backup/import';
/** `POST /api/pets/<id>/media`, `PUT /api/pets/<id>/avatar` y `PUT /api/households/<id>/photo` (006) `PUT /api/admin/about/photo` (010) y `PUT /api/account/avatar` (011, #78, Trinity H-1): rutas de cuerpo crudo de medios. */
const MEDIA_UPLOAD_PATH = /^\/api\/(?:pets\/[^/]+\/(?:media|avatar)|households\/[^/]+\/photo|admin\/about\/photo|account\/avatar|chip-disputes)$/;
/** `PUT /api/care-actions/<id>/photo` (023, Bloque I, T3693): foto opcional del cuidador con cuenta. */
const CARE_PHOTO_UPLOAD_PATH = /^\/api\/care-actions\/[^/]+\/photo$/;
/** `PUT /api/admin/about` (010, H-ARCH-ACE-413): el JSON de texto que supera el límite de lectura es `ERR-ACE10-BODY-TOO-LARGE` (413), solo en esta ruta. */
const ABOUT_TEXT_PATH = '/api/admin/about';

/** Ruta de la petición sin la cadena de consulta (campo `instance`). */
export const requestPath = (request: FastifyRequest) => request.url.split('?')[0] ?? request.url;

function isFastifyRequestError(error: unknown): error is FastifyError {
  const e = error as Partial<FastifyError> | null;
  return typeof e?.code === 'string' && e.code.startsWith('FST_') && typeof e.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 500;
}

/**
 * Traduce cualquier error a un DomainError del catálogo.
 * @implements ERR-INTERNAL-UNEXPECTED, ERR-BACKUP-PAYLOAD-TOO-LARGE
 */
export function toDomainError(error: unknown, request: FastifyRequest): DomainError | DomainErrorV31 | DomainErrorV33 | DomainErrorV34 | DomainErrorV35 | DomainErrorV36 | DomainErrorV37 | DomainErrorV38 | DomainErrorV39 | DomainErrorV40 | DomainErrorV42 | DomainErrorV44 | DomainErrorV45 | DomainErrorV46 | DomainErrorV47 | TermsRequiredError | EmailInUseError | AvatarProblemError | AdminProblemError {
  if (error instanceof DomainError || error instanceof DomainErrorV31 || error instanceof DomainErrorV33 || error instanceof DomainErrorV34 || error instanceof DomainErrorV35 || error instanceof DomainErrorV36 || error instanceof DomainErrorV37 || error instanceof DomainErrorV38 || error instanceof DomainErrorV39 || error instanceof DomainErrorV40 || error instanceof DomainErrorV42 || error instanceof DomainErrorV44 || error instanceof DomainErrorV45 || error instanceof DomainErrorV46 || error instanceof DomainErrorV47 || error instanceof TermsRequiredError || error instanceof EmailInUseError || error instanceof AvatarProblemError || error instanceof AdminProblemError) return error;
  if (isFastifyRequestError(error)) {
    // Medios y avatar (REQ-ARC-001, REQ-AVA-001): el cuerpo que supera el tope de lectura es ERR-MEDIA-TOO-LARGE (413), no un fallo de esquema.
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE' && MEDIA_UPLOAD_PATH.test(requestPath(request))) return new DomainErrorV31('ERR-MEDIA-TOO-LARGE');
    // 023 Bloque I (T3693): la foto del cuidador con cuenta (`PUT /api/care-actions/<id>/photo`) que supera el tope de lectura es ERR-FOT23-TOO-LARGE (413).
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE' && CARE_PHOTO_UPLOAD_PATH.test(requestPath(request))) return new DomainErrorV46('ERR-FOT23-TOO-LARGE');
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE' && requestPath(request) === ABOUT_TEXT_PATH && request.method === 'PUT') return new DomainErrorV36('ERR-ACE10-BODY-TOO-LARGE');
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE' && (requestPath(request) === BACKUP_IMPORT_PATH || requestPath(request) === `${BACKUP_IMPORT_PATH}/preview`)) {
      return new DomainError('ERR-BACKUP-PAYLOAD-TOO-LARGE', `El archivo supera el máximo de ${MAX_IMPORT_BYTES} bytes (10 MB).`, null, 'ROLLED_BACK');
    }
    return new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La petición no cumple el formato esperado.');
  }
  return new DomainError('ERR-INTERNAL-UNEXPECTED');
}

/**
 * Cuerpo `problem+json` de un error: en todo `5xx` el `detail` es el texto del catálogo vigente, nunca un texto propio del lanzador (AD-17-07 (4), NFR-017-002: un fallo interno no refleja datos en la respuesta).
 * @implements NFR-017-002
 */
export function problemBodyOf(error: DomainError | DomainErrorV31 | DomainErrorV33 | DomainErrorV34 | DomainErrorV35 | DomainErrorV36 | DomainErrorV37 | DomainErrorV38 | DomainErrorV39 | DomainErrorV40 | DomainErrorV42 | DomainErrorV44 | DomainErrorV45 | DomainErrorV46 | DomainErrorV47 | TermsRequiredError | EmailInUseError | AvatarProblemError | AdminProblemError, instance: string | null): Record<string, unknown> {
  const body: Record<string, unknown> = { ...error.toProblemDetails(instance) };
  const entry = (ERROR_CATALOG_V40 as Readonly<Record<string, { readonly detailTemplate: string } | undefined>>)[error.code];
  if (error.status >= 500 && entry !== undefined) body['detail'] = entry.detailTemplate;
  return body;
}

export function sendProblem(reply: FastifyReply, request: FastifyRequest, error: DomainError | DomainErrorV31 | DomainErrorV33 | DomainErrorV34 | DomainErrorV35 | DomainErrorV36 | DomainErrorV37 | DomainErrorV38 | DomainErrorV39 | DomainErrorV40 | DomainErrorV42 | DomainErrorV44 | DomainErrorV45 | DomainErrorV46 | DomainErrorV47 | TermsRequiredError | EmailInUseError | AvatarProblemError | AdminProblemError): FastifyReply {
  const problem = problemBodyOf(error, requestPath(request));
  // 012, REQ-CAR12-009 (`CareLogConflict`): el 409 de doble registro lleva autor visible, hora y estado de la ocurrencia en conflicto (lo fija el caso de uso).
  const existing = (error as { existing?: unknown }).existing;
  if (error.code === 'ERR-CAR12-ALREADY-LOGGED' && typeof existing === 'object' && existing !== null) problem['existing'] = existing;
  // 022 (T3269): QuotaProblem del contrato ai-assistant: `scope` y `resetsAt`, sin consumo exacto de terceros.
  if (error.code === 'ERR-AI-QUOTA-EXCEEDED') {
    const quota = error as { scope?: unknown; resetsAt?: unknown };
    if (typeof quota.scope === 'string' && typeof quota.resetsAt === 'string') Object.assign(problem, { scope: quota.scope, resetsAt: quota.resetsAt });
  }
  // 022 (T3312): los 429 de sugerencias llevan `limit` y, el diario, `resetsAt` (ProblemDetails del contrato `suggestions`); nunca el consumo de terceros.
  if (error.code === 'ERR-SUG-DAILY-LIMIT' || error.code === 'ERR-SUG-PENDING-CAP') {
    const quota = error as { limit?: unknown; resetsAt?: unknown };
    if (typeof quota.limit === 'number') Object.assign(problem, { limit: quota.limit });
    if (typeof quota.resetsAt === 'string') Object.assign(problem, { resetsAt: quota.resetsAt });
  }
  return reply.status(error.status).type(PROBLEM_CONTENT_TYPE).send(problem);
}

/**
 * Registro de todo `5xx` (AD-17-03, NFR-017-002): UNA línea estructurada con `code`, ruta con plantilla (serializador `req`) y `requestId` (el `reqId` de Fastify; solo en log, no va al cuerpo
 * `problem+json`). Nunca el `message` ni el `detail`; de una excepción cruda solo se serializa el `err` reducido (SQLSTATE y restricción).
 * @implements ERR-INTERNAL-UNEXPECTED, NFR-017-002
 */
export function logServerProblem(request: FastifyRequest, problem: { readonly code: string; readonly status: number }, rawError?: unknown): void {
  if (problem.status < 500) return;
  request.log.error({ req: request, requestId: request.id, code: problem.code, status: problem.status, ...(rawError === undefined ? {} : { err: rawError }) }, 'error 5xx');
}

/** @implements ERR-INTERNAL-UNEXPECTED */
export function registerProblemDetails(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    const problem = toDomainError(error, request);
    // Todo 5xx deja una línea (también el DomainError lanzado a propósito); la excepción cruda aporta solo su `err` reducido.
    logServerProblem(request, problem, problem === (error as unknown) ? undefined : error);
    // 429 de la escena (REQ-ESC6-034), de administración y del registro (009): los segundos de espera viajan en `Retry-After`.
    const retryAfter = (error as { retryAfterSeconds?: unknown }).retryAfterSeconds;
    if ((problem.code === 'ERR-RATE-LIMITED' || problem.code === 'ERR-ADMIN-RATE-LIMITED' || problem.code === 'ERR-ACCOUNT-REGISTRATION-RATE-LIMITED' || SCENE_RETRY_AFTER_CODES.has(problem.code)) && typeof retryAfter === 'number') reply.header('retry-after', String(retryAfter));
    // 503 reintentable de la 012: `Retry-After` CONSTANTE, idéntico para cualquier chip (REQ-OWN12-011, trinity H-A1).
    if (problem.code === 'ERR-OWN12-RETRYABLE') reply.header('retry-after', '2');
    // 429 de administración (009, EDGE-009-035): sin caché y sin revelar nada más que el código del catálogo.
    if (problem.code === 'ERR-ADMIN-RATE-LIMITED') reply.header('cache-control', 'no-store');
    return sendProblem(reply, request, problem);
  });
}
