/**
 * Contacto del lector del QR (Feature 023, Bloque G, T3653, [GH:#141]; `emergency-finder-contact` 0.1.1; D23-14): constantes de dominio y saneo estricto del cuerpo.
 * El saneo RECHAZA (422, sin reflejar valores) en vez de reescribir: HTML, enlaces activos, caracteres de control/bidi/invisibles y textos sin un carácter visible. La nota admite saltos de línea; nombre y medio no.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-003, REQ-QRC23-004, EDGE-023-009
 */
import { DomainError } from '../../generated/v38/index.ts';
import { addMillis } from '../auth/utc-timestamp.ts';
import { isRejectedChar } from './text-policy.ts';

/** D23-14: envíos ACEPTADOS por IP y token en la ventana (constante de dominio; no entra a `/admin`). */
export const QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR = 3;
/** 023 (T3656, `emergency-finder-contact` 0.2.0): tope de contactos ACEPTADOS por mascota y dia natural. Reutiliza ERR-RATE-LIMITED (429 uniforme); borrar o leer NO devuelve cupo. */
export const QR_CONTACT_MAX_PER_PET_PER_DAY = 10;
/** Huso de la plataforma para el dia natural del tope (sin horario de verano). */
const PLATFORM_UTC_OFFSET_MS = -5 * 3_600_000;
const DAY_MS_DOMAIN = 86_400_000;

/** Dia natural `YYYY-MM-DD` (America/Bogota) del instante ISO. */
export function platformDayOf(isoTimestamp: string): string {
  return addMillis(isoTimestamp, PLATFORM_UTC_OFFSET_MS).slice(0, 10);
}

/** Segundos hasta las 00:00 (America/Bogota) del dia natural siguiente (minimo 1). */
export function secondsUntilPlatformMidnight(isoTimestamp: string): number {
  const local = Date.parse(isoTimestamp) + PLATFORM_UTC_OFFSET_MS;
  const nextMidnightLocal = (Math.floor(local / DAY_MS_DOMAIN) + 1) * DAY_MS_DOMAIN;
  return Math.max(1, Math.ceil((nextMidnightLocal - local) / 1000));
}

/** Ventana del limitador por IP y token. */
export const QR_CONTACT_WINDOW_MS = 3_600_000;
/** D23-14 / REQ-QRC23-004: retención de los datos del lector. */
export const QR_CONTACT_RETENTION_DAYS = 45;
/** La clave del limitador solo hace falta mientras la ventana (1 h) esté viva: el barrido la anula pasadas 2 h. */
export const QR_CONTACT_LIMIT_KEY_RETENTION_HOURS = 2;
/** Clave fija cuando la IP no se resuelve: falla cerrada para este POST (todos los anónimos sin IP comparten el cupo del token). */
export const QR_CONTACT_UNKNOWN_IP = 'unknown';
/** Tope del cuerpo del POST (413 si lo supera): 440 puntos de código con escapes `\uXXXX` de pares sustitutos caben holgados. */
export const QR_CONTACT_BODY_LIMIT_BYTES = 8192;

export const FINDER_CONTACT_LIMITS = {
  displayName: { min: 1, max: 60 },
  contact: { min: 3, max: 80 },
  note: { min: 0, max: 300 },
} as const;

export interface FinderContactInput {
  readonly displayName: string;
  readonly contact: string;
  /** `null` si no llegó o quedó vacía tras recortar. */
  readonly note: string | null;
}

const ALLOWED_KEYS: ReadonlySet<string> = new Set(['displayName', 'contact', 'note']);
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;
const MARK_RUN = /\p{M}{4,}/u;
/** HTML y enlaces activos: `<`/`>` (también anchos completos y de sustitución) y los esquemas o prefijos que un navegador convertiría en enlace. */
const MARKUP = /[<>＜＞﹤﹥]/u;
const LINKS = /(?:[a-z][a-z0-9+.-]{1,15}:\/\/|\bwww\s*\.|\b(?:javascript|data|vbscript|mailto|tel|sms|file):|&#|&lt|&gt)/iu;

const invalid = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'El contacto no cumple el esquema.', field);

/** Texto de una línea (nombre, medio) o multilínea (nota: `\n` permitido). Devuelve el valor recortado en NFC o lanza 422 sin eco. */
function cleanText(raw: unknown, field: keyof typeof FINDER_CONTACT_LIMITS, multiline: boolean): string {
  if (typeof raw !== 'string') throw invalid(field);
  const normalized = raw.normalize('NFC').replace(/\r\n?/gu, '\n').trim();
  const points = [...normalized];
  const { min, max } = FINDER_CONTACT_LIMITS[field];
  if (points.length < min || points.length > max) throw invalid(field);
  if (points.length === 0) return normalized;
  if (points.some((char) => (multiline && char === '\n' ? false : isRejectedChar(char)))) throw invalid(field);
  if (MARK_RUN.test(normalized.normalize('NFD')) || !VISIBLE.test(normalized)) throw invalid(field);
  if (MARKUP.test(normalized) || LINKS.test(normalized.normalize('NFKC'))) throw invalid(field);
  return normalized;
}

/**
 * Valida y sanea el cuerpo: objeto con solo `displayName`, `contact` y `note` (esquema cerrado). Lanza `ERR-SCHEMA-VALIDATION-FAILED` (422) con el NOMBRE del campo, nunca su valor.
 * @implements REQ-QRC23-001, REQ-QRC23-003, EDGE-023-009
 */
export function sanitizeFinderContact(body: unknown): FinderContactInput {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw invalid('body');
  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) if (!ALLOWED_KEYS.has(key)) throw invalid('body');
  const displayName = cleanText(record['displayName'], 'displayName', false);
  const contact = cleanText(record['contact'], 'contact', false);
  const note = record['note'] === undefined || record['note'] === null ? null : cleanText(record['note'], 'note', true);
  return { displayName, contact, note: note === null || note === '' ? null : note };
}
