/** @implements SC-015-005 */
/**
 * Composición y descomposición del teléfono E.164 de «Mi cuenta» (Feature 015, Bloque B, #97; Q15-02 = A). Módulo puro: sin red, sin reloj ni DOM.
 * Solo normaliza (espacios, guiones, puntos y paréntesis) y compone `+<indicativo><número>`; la validación de negocio sigue siendo del servidor (`ERR-QR12-PHONE-INVALID`).
 *
 * @implements REQ-QR15-002, EDGE-015-005, EDGE-015-006
 */
import { PHONE_COUNTRY_DATASET } from './phone-countries.ts';

export interface PhoneCountry {
  readonly id: string;
  readonly label: string;
  /** Indicativo sin `+`; `null` en «Otro país» (la persona escribe el número completo con `+`). */
  readonly dial: string | null;
}

export const OTHER_COUNTRY_ID = 'OTHER';
export const DEFAULT_COUNTRY_ID = 'CO';

/** Derivado del dataset estatico (T2362, R-1): todos los paises ISO 3166-1 con indicativo y «Otro país» al final. */
export const PHONE_COUNTRIES: readonly PhoneCountry[] = [
  ...Array.from(PHONE_COUNTRY_DATASET, (c): PhoneCountry => ({ id: c.id, label: `${c.name} (+${c.dial})`, dial: c.dial })),
  { id: OTHER_COUNTRY_ID, label: 'Otro país', dial: null },
];

export type ComposeFailure = 'repeated-prefix' | 'not-digits' | 'missing-plus';
export type ComposeResult = { readonly ok: true; readonly e164: string | null } | { readonly ok: false; readonly reason: ComposeFailure };

const PRIMARY_IDS: ReadonlySet<string> = new Set(PHONE_COUNTRY_DATASET.filter((c) => c.primary === true).map((c) => c.id));
const isPrimary = (id: string): boolean => PRIMARY_IDS.has(id);

const stripSeparators = (input: string): string => input.replace(/[\s\-.()]/g, '');

/** Compone el E.164 desde el país elegido y el texto escrito. Vacío tras normalizar = sin teléfono (`e164: null`). */
export function composeE164(countryId: string, input: string): ComposeResult {
  const text = stripSeparators(input);
  if (text === '') return { ok: true, e164: null };
  if (!/^\+?\d+$/.test(text)) return { ok: false, reason: 'not-digits' };
  const country = PHONE_COUNTRIES.find((c) => c.id === countryId);
  if (country === undefined || country.dial === null) {
    return text.startsWith('+') ? { ok: true, e164: text } : { ok: false, reason: 'missing-plus' };
  }
  if (text.startsWith('+') || text.startsWith(`00${country.dial}`)) return { ok: false, reason: 'repeated-prefix' };
  return { ok: true, e164: `+${country.dial}${text}` };
}

/** Descompone un E.164 guardado por el prefijo más largo conocido; sin coincidencia (o sin valor) cae en «Otro país» / país por defecto. */
export function splitE164(e164: string | null | undefined): { readonly countryId: string; readonly national: string } {
  if (e164 === null || e164 === undefined || e164.trim() === '') return { countryId: DEFAULT_COUNTRY_ID, national: '' };
  const known = PHONE_COUNTRIES.filter((c): c is PhoneCountry & { readonly dial: string } => c.dial !== null)
    .filter((c) => e164.startsWith(`+${c.dial}`))
    .sort((a, b) => b.dial.length - a.dial.length || Number(isPrimary(b.id)) - Number(isPrimary(a.id)))[0];
  if (known === undefined) return { countryId: OTHER_COUNTRY_ID, national: e164 };
  return { countryId: known.id, national: e164.slice(known.dial.length + 1) };
}
