/** @implements SC-015-005 */
/**
 * Composición y descomposición del teléfono E.164 de «Mi cuenta» (Feature 015, Bloque B, #97; Q15-02 = A). Módulo puro: sin red, sin reloj ni DOM.
 * Solo normaliza (espacios, guiones, puntos y paréntesis) y compone `+<indicativo><número>`; la validación de negocio sigue siendo del servidor (`ERR-QR12-PHONE-INVALID`).
 *
 * @implements REQ-QR15-002, EDGE-015-005, EDGE-015-006
 */
export interface PhoneCountry {
  readonly id: string;
  readonly label: string;
  /** Indicativo sin `+`; `null` en «Otro país» (la persona escribe el número completo con `+`). */
  readonly dial: string | null;
}

export const OTHER_COUNTRY_ID = 'OTHER';
export const DEFAULT_COUNTRY_ID = 'CO';

export const PHONE_COUNTRIES: readonly PhoneCountry[] = [
  { id: 'CO', label: 'Colombia (+57)', dial: '57' },
  { id: 'MX', label: 'México (+52)', dial: '52' },
  { id: 'US', label: 'Estados Unidos o Canadá (+1)', dial: '1' },
  { id: 'ES', label: 'España (+34)', dial: '34' },
  { id: 'AR', label: 'Argentina (+54)', dial: '54' },
  { id: 'CL', label: 'Chile (+56)', dial: '56' },
  { id: 'PE', label: 'Perú (+51)', dial: '51' },
  { id: 'EC', label: 'Ecuador (+593)', dial: '593' },
  { id: OTHER_COUNTRY_ID, label: 'Otro país', dial: null },
];

export type ComposeFailure = 'repeated-prefix' | 'not-digits' | 'missing-plus';
export type ComposeResult = { readonly ok: true; readonly e164: string | null } | { readonly ok: false; readonly reason: ComposeFailure };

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
    .sort((a, b) => b.dial.length - a.dial.length)[0];
  if (known === undefined) return { countryId: OTHER_COUNTRY_ID, national: e164 };
  return { countryId: known.id, national: e164.slice(known.dial.length + 1) };
}
