/**
 * Novedades de Tipi (feature 023, Bloque J, T3712; REQ-NOV23-001..005, D23-15, EDGE-023-012): modelo y reglas PURAS sobre `content/novedades.json` (fuente de verdad en Git, sin tabla en BD).
 * Sin DOM, sin red, sin reloj: la fecha es civil (`AAAA-MM-DD`) y se escribe con el mes en letras sin pasar por `Date`.
 * Subruta por version: `1.4.0` se escribe `v1-4-0` (el punto del ultimo segmento hace que el servidor trate la ruta como archivo y responda 404).
 *
 * @implements REQ-NOV23-001, REQ-NOV23-002, REQ-NOV23-003, REQ-NOV23-005, EDGE-023-012
 */

export interface NovedadSection {
  readonly heading: string;
  readonly items: readonly string[];
}
export interface NovedadEntry {
  readonly version: string;
  readonly date: string;
  readonly headline: string;
  readonly summary: string;
  readonly sections: readonly NovedadSection[];
}

/** Tope de versiones que muestra la pagina (decision de Neo: las 10 mas recientes). */
export const NOVEDADES_PAGE_MAX = 10;
/** Titular maximo: el mismo tope de la plantilla de correo `NEWS_PUBLISHED` (`NEWS_HEADLINE_MAX`). */
export const NOVEDADES_HEADLINE_MAX = 120;

const SEMVER = /^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/;
const SLUG = /^v([0-9]+)-([0-9]+)-([0-9]+)$/;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;

export const isSemver = (value: string): boolean => SEMVER.test(value);

/** `1.4.0` -> `v1-4-0`. */
export const versionToSlug = (version: string): string => `v${version.replace(/\./g, '-')}`;

/** `v1-4-0` -> `1.4.0`; `null` si la forma no es valida (nunca lanza). */
export function slugToVersion(slug: string): string | null {
  const match = SLUG.exec(slug);
  if (match === null) return null;
  const version = `${match[1]}.${match[2]}.${match[3]}`;
  return isSemver(version) ? version : null;
}

/** `2026-12-18` -> `18 de diciembre de 2026`; `null` si no es una fecha civil valida. */
export function formatCivilDate(date: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match === null) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${day} de ${MONTHS[month - 1]} de ${match[1]}`;
}

/** Compara dos versiones MAYOR.MENOR.PARCHE (negativo si a < b). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Las versiones que muestra la pagina: las `NOVEDADES_PAGE_MAX` mas recientes (el JSON viene de la mas nueva a la mas antigua). */
export const visibleNovedades = (entries: readonly NovedadEntry[]): readonly NovedadEntry[] => entries.slice(0, NOVEDADES_PAGE_MAX);

/**
 * Indicador de «version nueva» (REQ-NOV23-003): solo si la ultima version supera a la vista en MAYOR o MENOR (un parche no lo enciende).
 * Sin version vista (primera visita) o con un valor que no es una version: sin indicador.
 */
export function hasNewMinorOrMajor(latest: string | null, seen: string | null): boolean {
  if (latest === null || seen === null || !isSemver(latest) || !isSemver(seen)) return false;
  const [lMajor, lMinor] = latest.split('.').map(Number) as [number, number];
  const [sMajor, sMinor] = seen.split('.').map(Number) as [number, number];
  return lMajor > sMajor || (lMajor === sMajor && lMinor > sMinor);
}
