/** @implements REQ-SES15-005 */
/**
 * Acceso a la API HTTP desde la SPA, solo mediante el cliente generado de `contracts/openapi/` (INV-ARCH-004).
 * El cliente añade `X-Argos-Request: 1` a toda petición (INV-AUTH-007). Los errores se exponen como
 * `ProblemDetails` y su texto sale del catálogo de errores.
 *
 * @implements REQ-UI-005, INV-ARCH-004, INV-AUTH-007, ERR-INTERNAL-UNEXPECTED
 */
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE, createApiClient } from '../../generated/api/client.ts';
import type { components } from '../../generated/api/openapi-types.ts';
import { CLIENT_REJECTED_CODE, CLIENT_UNAVAILABLE_CODE, REJECTED_MESSAGE, UNAVAILABLE_MESSAGE, catalogText, isCatalogCode, type ErrorCode } from './error-translator.ts';
import { ERROR_CATALOG } from '../../generated/v42/errors/error-codes.ts';
import { ERROR_CATALOG as ERROR_CATALOG_V45, type ErrorCode as ErrorCodeV45 } from '../../generated/v45/errors/error-codes.ts';
import { createApiClient as createAccountApiClient } from '../../generated/v45/api/client.ts';
import { notifyActivity } from './activity.ts';
import { businessRuleMessage, humanSchemaMessage } from './schema-messages.ts';

export type ProblemDetails = components['schemas']['ProblemDetails'];
export type ApiClient = ReturnType<typeof createApiClient>;

export function createWebApi(baseUrl = '/api'): ApiClient {
  return createApiClient(baseUrl);
}

/** 023 (T3820): cliente tipado de `auth-registration` 0.4.0 (`src/generated/v45`) para `PUT /account/primary-email` y `PUT /account/birth-date`; misma cabecera CSRF. La sesión sigue tipada por `ApiClient` (002). */
export type AccountApi = ReturnType<typeof createAccountApiClient>;

export function createAccountApi(baseUrl = '/api'): AccountApi {
  return createAccountApiClient(baseUrl);
}

/** Transporte HTTP crudo de la SPA: recibe la ruta bajo `baseUrl` y devuelve la `Response` (también en 4xx/5xx; un fallo de red lanza). */
export type RawTransport = (path: string, init: { readonly method: string; readonly headers: Record<string, string>; readonly body?: string }) => Promise<Response>;

/**
 * Transporte por el cliente de `api.ts` para rutas que el OpenAPI 002 no declara (009): no hay otra llamada directa a la red fuera de media/scene/share-api (INV-AUTH2-002).
 * El cuerpo se envía tal cual (ya serializado por quien llama); la actividad la notifica quien lo usa tras una respuesta correcta.
 */
export function createRawTransport(baseUrl = ''): RawTransport {
  return async (path, init) => {
    if (init.method !== 'POST') throw new Error('createRawTransport solo admite POST');
    // El cliente consume el cuerpo de un error para tipar `error`; el middleware conserva una copia intacta de la respuesta para quien llama.
    const client = createWebApi(baseUrl);
    let kept: Response | undefined;
    client.use({
      onResponse({ response }) {
        kept = response.clone();
      },
    });
    await (client as unknown as { POST(path: string, options: object): Promise<unknown> }).POST(path, {
      headers: init.headers,
      parseAs: 'stream',
      ...(init.body === undefined ? {} : { body: init.body, bodySerializer: (body: unknown) => body }),
    });
    return kept!;
  };
}

/** Parámetro de cabecera CSRF que el OpenAPI declara obligatorio en las operaciones mutantes (INV-AUTH-007). */
export const CSRF_PARAMS = { header: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE } } as const;

/** Error de la API con su `ProblemDetails`. */
export class ApiProblem extends Error {
  constructor(public readonly problem: ProblemDetails) {
    super(problem.detail);
    this.name = 'ApiProblem';
  }
}

/** Código del 409 de revisión desactualizada (3.1.0, D-16 A): el catálogo 002 que usa la SPA no lo trae. @implements REQ-BOR-005 */
export const RECORD_CONFLICT_CODE = 'ERR-REC-CONFLICT';
/** Texto de la interfaz para ese 409 (REQ-BOR-005, D-16 A). */
export const RECORD_CONFLICT_MESSAGE = 'El registro cambió; recarga y vuelve a intentarlo.';

/** Código del 409 «microchip registrado por otra cuenta» (012, REQ-CHP12-001): tampoco está en el catálogo 002 de la SPA; abre el diálogo de tres salidas. @implements REQ-CHP12-001 */
/** 023 (T3803, T3818, REQ-AUT23-009): el código viene del catálogo `v45` (tipado con su `ErrorCode`); el texto visible es su `detailTemplate` (catálogo 0.2.1 APPROVED, T3823, con tilde). */
export const EMAIL_IN_USE_CODE: ErrorCodeV45 = 'ERR-AUTH23-EMAIL-IN-USE';
export const EMAIL_IN_USE_MESSAGE: string = ERROR_CATALOG_V45['ERR-AUTH23-EMAIL-IN-USE'].detailTemplate;
export const MICROCHIP_REGISTERED_CODE = 'ERR-CHP12-MICROCHIP-REGISTERED';
export const MICROCHIP_REGISTERED_MESSAGE = 'Ese número de microchip no se puede usar en este registro. Revisa que esté bien escrito o elige una de las opciones.';
export const isMicrochipRegistered = (error: unknown): boolean => error instanceof ApiProblem && error.problem.code === MICROCHIP_REGISTERED_CODE;

/** 412 de la ficha desactualizada (007, EDGE-007-009): otra persona la cambió; la interfaz recarga y pide reintentar. @implements REQ-FAL7-003 */
export const isPetVersionConflict = (error: unknown): boolean => error instanceof ApiProblem && error.problem.code === 'ERR-PET-VERSION-CONFLICT';

/** `ProblemDetails` del catálogo para un código, con los campos opcionales que se indiquen. */
export function catalogProblem(code: ErrorCode, field?: string): ProblemDetails {
  const entry = ERROR_CATALOG[code];
  return {
    type: `urn:argos:error:${code}`,
    code,
    title: entry.title,
    status: entry.status,
    detail: entry.detailTemplate,
    invariantRef: entry.invariantRef,
    ...(field === undefined ? {} : { field }),
  };
}

/** `ProblemDetails` de interfaz (NO de catálogo) con su texto propio: red/5xx sin `problem+json` o 4xx sin código del catálogo (AD-17-02). */
function interfaceProblem(code: typeof CLIENT_UNAVAILABLE_CODE | typeof CLIENT_REJECTED_CODE, status: number): ProblemDetails {
  return { type: 'about:blank', code, title: 'Error de interfaz', status, detail: code === CLIENT_UNAVAILABLE_CODE ? UNAVAILABLE_MESSAGE : REJECTED_MESSAGE, invariantRef: 'AD-17-02' };
}

/** Problema de interfaz para un fallo sin respuesta utilizable (red, timeout): no promete «sin cambios parciales». */
export const unavailableProblem = (): ProblemDetails => interfaceProblem(CLIENT_UNAVAILABLE_CODE, 0);

/**
 * Normaliza el cuerpo de error recibido (con el estado HTTP si se conoce): un `ProblemDetails` con código del catálogo vigente se conserva (el texto saldrá del catálogo, nunca de su `detail`);
 * sin código del catálogo, un 4xx lleva el texto propio de rechazo y lo demás (5xx/502 con cuerpo que no es `problem+json`) el de red.
 */
export function toProblem(error: unknown, status?: number): ProblemDetails {
  if (typeof error === 'object' && error !== null && typeof (error as { code?: unknown }).code === 'string') {
    const candidate = error as ProblemDetails;
    if (isCatalogCode(candidate.code)) return candidate;
  }
  return status !== undefined && status >= 400 && status < 500 ? interfaceProblem(CLIENT_REJECTED_CODE, status) : interfaceProblem(CLIENT_UNAVAILABLE_CODE, status ?? 0);
}

/** Texto para el usuario: el `detailTemplate` del catálogo para el código recibido; el de esquema formal se redacta en llano (T293). */
export function problemMessage(problem: ProblemDetails): string {
  if (problem.code === RECORD_CONFLICT_CODE) return RECORD_CONFLICT_MESSAGE;
  if (problem.code === MICROCHIP_REGISTERED_CODE) return MICROCHIP_REGISTERED_MESSAGE;
  if (problem.code === EMAIL_IN_USE_CODE) return EMAIL_IN_USE_MESSAGE;
  if (problem.code === CLIENT_UNAVAILABLE_CODE) return UNAVAILABLE_MESSAGE;
  if (problem.code === CLIENT_REJECTED_CODE) return REJECTED_MESSAGE;
  // El detalle de una regla de negocio (p. ej. fecha posterior al fallecimiento) se conserva; el error técnico crudo de esquema cae en el texto llano por campo.
  if (problem.code === 'ERR-SCHEMA-VALIDATION-FAILED') return businessRuleMessage(problem.detail) ?? humanSchemaMessage(typeof problem.field === 'string' ? problem.field : undefined);
  // El texto sale siempre del catálogo vigente (traductor único), nunca de `problem.detail` del servidor (H-17-09); un código desconocido usa el texto propio de interfaz.
  return isCatalogCode(problem.code) ? catalogText(problem.code) : UNAVAILABLE_MESSAGE;
}

interface FetchResult<T> {
  readonly data?: T;
  readonly error?: unknown;
  readonly response: Response;
}

/** Devuelve `data` o lanza `ApiProblem`. Un fallo de red se convierte en un problema de interfaz (`CLIENT-UNAVAILABLE`), no en el genérico del catálogo. */
export async function unwrap<T>(request: Promise<FetchResult<T>>): Promise<T> {
  let result: FetchResult<T>;
  try {
    result = await request;
  } catch {
    // Fallo de red: la acción pudo haberse aplicado; texto propio de interfaz, no el genérico que promete «sin cambios parciales».
    throw new ApiProblem(unavailableProblem());
  }
  if (result.error !== undefined || !result.response.ok) throw new ApiProblem(toProblem(result.error, result.response.status));
  notifyActivity();
  return result.data as T;
}

/** Nombre del archivo de `Content-Disposition` (exportación de respaldo). */
export function attachmentFileName(header: string | null, fallback = 'tipi-backup.json'): string {
  const match = header === null ? null : /filename="([^"]+)"/.exec(header);
  return match?.[1] ?? fallback;
}
