/**
 * País detectado de origen para ordenar el selector de indicativo (020, T2796; REQ-LOC20-003, REQ-LOC20-004, EDGE-020-005). Una sola petición por carga de página (promesa en memoria, sin almacenamiento):
 * el país del servidor (`GET /account/country-hint`) y, si no hay, el del navegador (`navigator.languages`). Hasta que llega la respuesta usa el del navegador; sin ninguno, `null` (orden alfabético).
 *
 * @implements REQ-LOC20-003, REQ-LOC20-004, EDGE-020-005
 */
import { useEffect, useState } from 'react';
import { countryFromLanguages, detectedCountry, fetchCountryHint } from './country-hint-api.ts';
import { PHONE_COUNTRY_DATASET } from './phone-countries.ts';

let pending: Promise<string | null> | null = null;

const navigatorLanguages = (): readonly string[] => (typeof navigator === 'undefined' ? [] : navigator.languages?.length > 0 ? navigator.languages : [navigator.language]);
const inCatalog = (id: string | null): string | null => (id !== null && PHONE_COUNTRY_DATASET.some((c) => c.id === id) ? id : null);

export function useDetectedCountry(): string | null {
  const [country, setCountry] = useState<string | null>(() => inCatalog(countryFromLanguages(navigatorLanguages())));
  useEffect(() => {
    let live = true;
    pending ??= fetchCountryHint();
    void pending.then((hint) => {
      if (live) setCountry(inCatalog(detectedCountry(hint, navigatorLanguages())));
    });
    return () => {
      live = false;
    };
  }, []);
  return country;
}
