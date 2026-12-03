/**
 * Cliente del país detectado para ordenar el selector de indicativo (020, T2795; REQ-LOC20-003, REQ-LOC20-004, INV-020-004, EDGE-020-005). `GET /api/account/country-hint` con `X-Argos-Request`, sin IP ni
 * almacenamiento: el resultado vive solo en memoria de la página. Cualquier fallo (red, 401, 429, forma inesperada) devuelve `null` y el selector usa `navigator.language` (sin texto de error visible).
 *
 * @implements REQ-LOC20-003, REQ-LOC20-004, INV-020-004, EDGE-020-005
 */
import { notifyActivity } from './activity.ts';

const COUNTRY_CODE = /^[A-Z]{2}$/;

/** País del `GET /account/country-hint`; `null` ante cualquier fallo o respuesta fuera de forma. */
export async function fetchCountryHint(fetchImpl: typeof fetch = (...args) => fetch(...args), baseUrl = '/api'): Promise<string | null> {
  try {
    const response = await fetchImpl(`${baseUrl}/account/country-hint`, { method: 'GET', headers: { Accept: 'application/json', 'X-Argos-Request': '1' }, credentials: 'same-origin' });
    if (response.status !== 200) return null;
    notifyActivity();
    const body = (await response.json()) as { readonly country?: unknown } | null;
    return typeof body?.country === 'string' && COUNTRY_CODE.test(body.country) ? body.country : null;
  } catch {
    return null;
  }
}

/** País de una etiqueta de idioma del navegador: «es-CO» -> CO, «pt-BR» -> BR; «es» o formas raras -> `null`. */
export function countryFromLanguage(language: string | undefined): string | null {
  if (language === undefined || !/^[A-Za-z]{2,3}[-_][A-Za-z]{2}(?:[-_]|$)/.test(language)) return null;
  try {
    // `Intl.Locale` entrega la región canónica en mayúsculas («pt-br» -> BR) sin convertir texto por código.
    const region = new Intl.Locale(language.replace('_', '-')).region;
    return region !== undefined && COUNTRY_CODE.test(region) ? region : null;
  } catch {
    return null;
  }
}

/** Respaldo por el locale (EDGE-020-005): la primera región que aparezca en `navigator.languages`/`navigator.language`. */
export function countryFromLanguages(languages: readonly string[]): string | null {
  for (const language of languages) {
    const country = countryFromLanguage(language);
    if (country !== null) return country;
  }
  return null;
}

/** País detectado: el del servidor si lo hay y, si no, el del navegador. */
export const detectedCountry = (serverHint: string | null, languages: readonly string[]): string | null => serverHint ?? countryFromLanguages(languages);
