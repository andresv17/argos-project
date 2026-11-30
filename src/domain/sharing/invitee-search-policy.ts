/**
 * Política pura del autocompletado de invitados de co-propiedad (feature 015, Bloque C, `[GH:#88]`, Q15-03 = A, C8 = A): mínimo de 3 caracteres tras recortar, normalización NFC y minúsculas
 * (igual que `normalizeUsername` de 012), solo cuentas `ACTIVE` (ausente = `ACTIVE`), exclusión de usernames dados sin distinguir mayúsculas, prefijo LITERAL (los comodines de `LIKE` no se
 * interpretan), orden alfabético sin distinguir mayúsculas y tope 8. La exclusión no cambia la forma de la respuesta (INV-INV15-001). También fija el día civil de `America/Bogota` de los
 * contadores diarios (`EDGE-015-055`).
 *
 * @implements REQ-INV15-004, INV-INV15-001, EDGE-015-055, SC-015-009
 */

import { addMillis } from '../auth/utc-timestamp.ts';
import { bogotaCivilDate } from '../care/care-time.ts';
import { INVITEE_SEARCH_MAX_RESULTS_PET } from '../platform/feature-015-limits.ts';

export const INVITEE_SEARCH_MIN_CHARS = 3;
/** Un día en milisegundos (America/Bogota es UTC-5 fijo, sin horario de verano). */
const DAY_MS = 86_400_000;
const BOGOTA_OFFSET_MS = 5 * 3_600_000;

/** Prefijo normalizado (recorte, NFC, minúsculas) o `null` si tiene menos de 3 puntos de código: no se consulta. */
export function normalizeInviteeQuery(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.normalize('NFC').trim().toLowerCase();
  return [...normalized].length >= INVITEE_SEARCH_MIN_CHARS ? normalized : null;
}

export interface InviteeCandidate {
  readonly username: string;
  readonly accountStatus?: 'ACTIVE' | 'PENDING' | 'REJECTED';
}

const lower = (value: string): string => value.toLowerCase();

export function selectPetInvitees(candidates: readonly InviteeCandidate[], excludedUsernames: readonly string[], options: { readonly prefix?: string; readonly max?: number } = {}): string[] {
  const excluded = new Set(excludedUsernames.map(lower));
  const prefix = options.prefix === undefined ? undefined : lower(options.prefix);
  return candidates
    .filter((c) => (c.accountStatus ?? 'ACTIVE') === 'ACTIVE')
    .map((c) => c.username)
    .filter((name) => !excluded.has(lower(name)) && (prefix === undefined || lower(name).startsWith(prefix)))
    .sort((a, b) => (lower(a) < lower(b) ? -1 : lower(a) > lower(b) ? 1 : 0))
    .slice(0, options.max ?? INVITEE_SEARCH_MAX_RESULTS_PET);
}

/** Día civil `YYYY-MM-DD` de America/Bogota del instante (04:59:59Z sigue el día anterior; 05:00:00Z abre el siguiente). */
export const inviteeSearchDayKey = (iso: string): string => bogotaCivilDate(iso);

/** Inicio (UTC, ISO) del día civil de Bogotá que contiene `iso`. */
export function inviteeSearchDayStart(iso: string): string {
  return addMillis(`${bogotaCivilDate(iso)}T00:00:00.000Z`, BOGOTA_OFFSET_MS);
}

/** Segundos hasta el inicio del siguiente día civil de Bogotá (`Retry-After` del tope diario; entre 1 y 86400). */
export function secondsUntilNextInviteeSearchDay(iso: string): number {
  const next = Date.parse(inviteeSearchDayStart(iso)) + DAY_MS;
  return Math.max(1, Math.ceil((next - Date.parse(iso)) / 1000));
}
