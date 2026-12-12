/** @implements REQ-IAC18-004, SC-018-003, REQ-SEC18-005, SC-015-026, NFR-015-005 */
/**
 * Registro JSON para Cloud Logging (REQ-CLD-008, H-RAMA-003): `severity` y `message` en lugar de `level` y `msg`,
 * sin `pid` ni `hostname`, con la hora en ISO 8601. Los serializadores reducen la petición a método y ruta con plantilla
 * y el error a SQLSTATE y nombre de restricción; el texto de cualquier registro pasa por `redactSecrets` para que
 * `DATABASE_URL` (URL, usuario, contraseña y host) no salga nunca.
 *
 * El registro de petición de Cloud Run (`run.googleapis.com/requests`: IP, URL, user-agent) lo escribe la plataforma
 * fuera del control de la app; la app no lo duplica ni pretende suprimirlo.
 *
 * @implements REQ-CLD-008, SC-CLD-004, INV-AUTH-003, INV-AUD-001, REQ-ESC6-038, REQ-QR12-008, SC-012-086, INV-ENL15-006
 */

import type { FastifyError } from 'fastify';
import { SystemClockAdapter } from '../adapters/system-clock.adapter.ts';

const defaultClock = new SystemClockAdapter();

export type CloudSeverity = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';

const SEVERITIES: Readonly<Record<string, CloudSeverity>> = {
  trace: 'DEBUG',
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
};

/** Severidad de Cloud Logging para un nivel de pino. */
export const severityOf = (label: string): CloudSeverity => SEVERITIES[label] ?? 'INFO';

const REDACTED = '[REDACTED]';
const DATABASE_URL_PATTERN = /postgres(?:ql)?:\/\/[^\s"'<>]+/gi;
const MIN_FRAGMENT_LENGTH = 3;

/** Fragmentos sensibles de una `DATABASE_URL`: la URL completa, el usuario, la contraseña y el host. */
function sensitiveFragments(databaseUrl: string | undefined): string[] {
  if (databaseUrl === undefined || databaseUrl === '') return [];
  const fragments = [databaseUrl];
  try {
    const url = new URL(databaseUrl);
    fragments.push(url.hostname, decodeURIComponent(url.username), decodeURIComponent(url.password), url.password);
  } catch {
    // URL ilegible: queda la redacción por patrón y por valor completo.
  }
  return [...new Set(fragments)].filter((fragment) => fragment.length >= MIN_FRAGMENT_LENGTH).sort((a, b) => b.length - a.length);
}

/**
 * Formas sensibles de los medios (T582, NFR-ALM-002, SC-ALM-024): la URL firmada y sus parámetros `X-Goog-*`, la clave de objeto `pets/<uuid>/…`, el detalle
 * `Key (…)=(…)` de una violación de unicidad (lleva el microchip) y cualquier número de 15 dígitos (microchip). Se aplican a todo texto del registro,
 * vengan en un mensaje, un campo anidado o un error del SDK.
 */
const SIGNED_URL_PATTERN = /https?:\/\/[^\s"'<>]*X-Goog-[^\s"'<>]*/gi;
const GOOG_PARAMETER_PATTERN = /X-Goog-[A-Za-z0-9-]*\s*[=:]\s*[^\s&"'<>]+/gi;
const OBJECT_KEY_PATTERN = /pets\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/(?:files|photos|avatar)(?:\/[0-9a-f-]{36})?)?\/?/gi;
/** Ruta pública del enlace veterinario con el token (`/shared/<43 base64url>`, `/api/shared/…`): el token jamás sale en un registro (INV-005-009, REQ-VET-008). */
const SHARED_PATH_PATTERN = /\/shared\/[A-Za-z0-9_%.~-]{8,}/g;
/** Clave de la Gemini Developer API (`AIza` + 35 caracteres) y su cabecera `x-goog-api-key`, vengan donde vengan (REQ-ESC6-038, SC-ESC6-100). */
const GEMINI_API_KEY_PATTERN = /AIza[0-9A-Za-z_-]{35}/g;
const GEMINI_API_KEY_HEADER_PATTERN = /x-goog-api-key["']?\s*[=:]\s*["']?[^\s&"'<>,;}]+/gi;
/** Token de acceso OAuth2 de Google (`ya29.` + cuerpo) y credenciales de cabecera `Bearer <valor>` (H-F14-T3; token del metadata server de Vertex), vengan donde vengan. */
const GOOGLE_ACCESS_TOKEN_PATTERN = /ya29\.[0-9A-Za-z_.~+/=-]+/g;
const BEARER_PATTERN = /\bBearer\s+[^\s"'<>,;}]+/gi;
/**
 * Ficha QR de emergencia (012, Bloque D, T1680, `LOG_REDACTION`, REQ-QR12-008, SC-012-086; trinity N-01): el token viaja en la URL de `/e/<token>` y de `/api/emergency/<token>`. Patrón por FORMA y SIN ANCLAR:
 * se oculta TODO el segmento que sigue al prefijo hasta `/`, `?`, `#`, espacio, comilla o fin de cadena, de CUALQUIER longitud (un token truncado, con sufijo, con barra final o con un typo es lo que más se registra
 * en los 404). Prefijo en cualquier posición, sin distinguir mayúsculas y también con separador codificado (`%2f`); alcanza `req.url` y `Route GET:/… not found`. Se conserva el prefijo para el diagnóstico.
 */
const EMERGENCY_PATH_PATTERN = /((?:\/|%2f)(?:api(?:\/|%2f)emergency|e)(?:\/|%2f))[^/?#\s"'<>]*/gi;
/**
 * Enlace temporal de cuidador (015, Bloque E, M-1 de `/trinity`, INV-ENL15-006): el token vive en el cuerpo y en el fragmento, pero se redacta POR FORMA lo que pudiera llegar en la ruta: `/c/<seg>` y
 * `/api/care-links/<seg>` (cualquier longitud, sin anclar, sin distinguir mayúsculas, con `%2f`), y el valor de 43 caracteres tras la clave `token` (`token=…`, `token: …`, `"token":"…"`).
 */
const CARE_LINK_PATH_PATTERN = /((?:\/|%2f)(?:api(?:\/|%2f)care-links|c)(?:\/|%2f))[^/?#\s"'<>]*/gi;
const CARE_LINK_TOKEN_VALUE_PATTERN = /(token["']?\s*[:=]\s*["']?)[A-Za-z0-9_-]{43,}/gi;
/**
 * Gobernanza de `/admin` (015, Bloque F, T2075, TRI-F-26, INV-ADM15-006, RD-06): el valor de `person_id`/`personId`, del grant de step-up (`stepUpGrantId`, `grantId`) y del motivo libre (`reason`, `motivo`) se
 * redacta POR FORMA (JSON, `clave=valor` o `clave: valor`, a cualquier profundidad, sin distinguir mayúsculas); `personIdMasked` no coincide (la máscara no es el valor). Y la cookie de sesión de admin
 * `argos_admin_session=<valor>`, en `cookie` o `set-cookie`.
 */
const GOVERNANCE_VALUE_PATTERN = /((?:person_?id|step_?up_?grant_?id|grant_?id|reason|motivo)["']?\s*[:=]\s*)("(?:[^"\\]|\\.)*"|'[^']*'|[^\s,;}&"']+)/gi;
const ADMIN_SESSION_COOKIE_PATTERN = /(argos_admin_session\s*=\s*)[^;\s"',]+/gi;
const UNIQUE_DETAIL_PATTERN = /Key \([^)]*\)=\([^)]*\)(?: already exists\.?)?/g;
const MICROCHIP_PATTERN = /(?<![0-9])[0-9]{15}(?![0-9])/g;
/** Correo electrónico (017, H-17-05, NFR-017-002): cualquier dirección en un texto del registro se oculta, venga en un mensaje, un campo anidado o un error. */
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/** Campos que nunca se registran, con cualquier mayúscula y a cualquier profundidad (T582). */
const SENSITIVE_FIELDS: ReadonlySet<string> = new Set(['original_name', 'originalname', 'x-argos-filename', 'objectkey', 'object_key', 'microchipid', 'microchip_id', 'signedurl', 'signed_url', 'x-goog-api-key', 'token',
  // 018 (B9, H-08/H-09 de /rama): identidad, credenciales, red, búsqueda/paginación y datos clínicos; la clave se compara en minúsculas.
  'email', 'password', 'passwordhash', 'authorization', 'cookie', 'ip', 'remoteaddress', 'phone', 'petids', 'cursor', 'q', 'accesstoken', 'refreshtoken', 'recoverytoken', 'medicationname', 'dosetext',
  // 021 (Bloque O, H-RAMA-021O-01): credenciales de administrador con contrasena.
  'temporarypassword', 'currentpassword', 'newpassword', 'sessiontoken',
  // 023 (Bloque A, INV-023-001, INV-023-004): la fecha de nacimiento y el identificador de inicio de sesion (usuario o correo) nunca se registran.
  'birthdate', 'birth_date', 'identifier',
  // 023 (Bloque G, T3653, REQ-QRC23-004): datos de un TERCERO (el lector del QR): medio de contacto, nombre o apodo y nota nunca se registran.
  'contact', 'displayname', 'note',
  // 023 (Bloque F, email-invitations 0.2.0, D23-27): el correo cifrado de una invitacion y su blob nunca se registran (el correo en claro ya cae por `email` y por forma).
  'emailciphertext', 'email_ciphertext', 'ciphertext',
]);

/** Elimina de `text` toda URL `postgres(ql)://` y, si se conoce, la `DATABASE_URL` configurada y sus partes, más las formas sensibles de los medios. */
export function redactSecrets(text: string, databaseUrl: string | undefined): string {
  let clean = text
    .replace(GEMINI_API_KEY_HEADER_PATTERN, REDACTED)
    .replace(GEMINI_API_KEY_PATTERN, REDACTED)
    .replace(BEARER_PATTERN, REDACTED)
    .replace(GOOGLE_ACCESS_TOKEN_PATTERN, REDACTED)
    .replace(SIGNED_URL_PATTERN, REDACTED)
    .replace(GOOG_PARAMETER_PATTERN, REDACTED)
    .replace(OBJECT_KEY_PATTERN, REDACTED)
    .replace(SHARED_PATH_PATTERN, '/shared/[REDACTED]')
    .replace(EMERGENCY_PATH_PATTERN, `$1${REDACTED}`)
    .replace(CARE_LINK_PATH_PATTERN, `$1${REDACTED}`)
    .replace(CARE_LINK_TOKEN_VALUE_PATTERN, `$1${REDACTED}`)
    .replace(GOVERNANCE_VALUE_PATTERN, `$1"${REDACTED}"`)
    .replace(ADMIN_SESSION_COOKIE_PATTERN, `$1${REDACTED}`)
    .replace(UNIQUE_DETAIL_PATTERN, REDACTED)
    .replace(MICROCHIP_PATTERN, REDACTED)
    .replace(EMAIL_PATTERN, REDACTED)
    .replace(DATABASE_URL_PATTERN, REDACTED);
  for (const fragment of sensitiveFragments(databaseUrl)) clean = clean.split(fragment).join(REDACTED);
  return clean;
}

/** Mensaje de Fastify para una ruta inexistente: `Route GET:/x/<uuid> not found` lleva la URL real. */
const ROUTE_NOT_FOUND_PATTERN = /^Route [A-Z]+:.* not found$/s;

const MAX_DEPTH = 6;
/** Claves con serializador de pino (`req`, `err`): su objeto con clase llega intacto al serializador. */
const SERIALIZED_KEYS: ReadonlySet<string> = new Set(['req', 'err', 'res']);

function isPlain(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Copia con todo texto redactado; deja intactos Error y objetos con clase (los tratan los serializadores). */
function scrubValue(value: unknown, databaseUrl: string | undefined, depth: number): unknown {
  if (typeof value === 'string') return ROUTE_NOT_FOUND_PATTERN.test(value) ? 'Route not found' : redactSecrets(value, databaseUrl);
  if (typeof value !== 'object' || value === null || depth >= MAX_DEPTH) return value;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, databaseUrl, depth + 1));
  if (!isPlain(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (SENSITIVE_FIELDS.has(key.toLowerCase())) return [key, REDACTED];
      // Un Error de clase (p. ej. DomainError) bajo una clave sin serializador propio se serializaría con TODOS sus campos (`detail` puede llevar un correo): se copian redactados (017, H-17-05).
      if (item instanceof Error && !SERIALIZED_KEYS.has(key)) return [key, scrubValue({ ...item }, databaseUrl, depth + 1)];
      return [key, scrubValue(item, databaseUrl, depth + 1)];
    }),
  );
}

interface RequestLike {
  readonly method: string;
  readonly routeOptions?: { readonly url?: string | undefined } | undefined;
}

/** Marcador de la petición sin ruta registrada (404): nunca se copia la URL real. */
export const UNROUTED_URL = '(sin-ruta)';

/**
 * Solo método y ruta con plantilla (`/api/pets/:petId`): sin IP, puerto, hostname, query, Authorization ni Cookie.
 * @implements REQ-CLD-008
 */
export function serializeRequest(request: RequestLike): { method: string; url: string } {
  return { method: request.method, url: request.routeOptions?.url ?? UNROUTED_URL };
}

const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;
const CONSTRAINT_PATTERN = /^[A-Za-z_][A-Za-z0-9_$.]{0,62}$/;

/**
 * Solo SQLSTATE y nombre de restricción; nunca `message`, `stack`, `detail`, `where`, `parameters` ni `hint`.
 * @implements REQ-CLD-008
 */
export function serializeError(error: unknown): { sqlstate?: string; constraint?: string } {
  if (typeof error !== 'object' || error === null) return {};
  const { code, constraint } = error as { code?: unknown; constraint?: unknown };
  return {
    ...(typeof code === 'string' && SQLSTATE_PATTERN.test(code) ? { sqlstate: code } : {}),
    ...(typeof constraint === 'string' && CONSTRAINT_PATTERN.test(constraint) ? { constraint } : {}),
  };
}

export interface CloudLoggerSettings {
  /** Valor de `DATABASE_URL` si se conoce, para redactar también su host, usuario y contraseña. */
  readonly databaseUrl?: string | undefined;
}

/** Firma que exigen los tipos de Fastify para `err`; `serializeError` devuelve a propósito un subconjunto sin `message` ni `stack`. */
const errSerializer = serializeError as unknown as (error: FastifyError) => { [key: string]: unknown; type: string; message: string; stack: string };

type LogMethod = (this: unknown, ...args: unknown[]) => void;

/**
 * Opciones de logger de Fastify/pino para Cloud Run. `cookie` y `set-cookie` siguen ocultos (INV-AUTH-003).
 * @implements REQ-CLD-008, INV-AUTH-003
 */
export function cloudLoggerOptions({ databaseUrl }: CloudLoggerSettings = {}) {
  return {
    level: 'info',
    messageKey: 'message',
    base: null,
    timestamp: () => `,"time":"${defaultClock.nowIsoTimestamp()}"`,
    formatters: { level: (label: string) => ({ severity: severityOf(label) }) },
    redact: ['req.headers.cookie', 'res.headers["set-cookie"]'],
    serializers: { req: serializeRequest, err: errSerializer },
    hooks: {
      logMethod(this: unknown, args: unknown[], method: LogMethod) {
        method.apply(this, args.map((arg) => scrubValue(arg, databaseUrl, 0)));
      },
    },
  };
}
