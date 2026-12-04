/**
 * Busqueda y orden del selector de pais (Feature 017, Bloque F, T2362; REQ-UXC17-002, REQ-UXC17-004): tolerante a tildes (NFD), por nombre, ISO alfa-2 o indicativo. Modulo puro: sin DOM ni red.
 *
 * @implements REQ-UXC17-002, REQ-UXC17-004, EDGE-017-007
 */
import { PHONE_COUNTRY_DATASET } from './phone-countries.ts';

export interface CountryItem {
  readonly id: string;
  readonly name: string;
  readonly dial: string;
}

/** 020 (T2796, REQ-LOC20-003): ya no hay lista de «frecuentes» ni ítem «Otro país»; el catálogo ISO/E.164 completo va alfabético y el país detectado de origen va primero. Solo un valor guardado fuera del catálogo se rotula así. */
const UNKNOWN_COUNTRY_LABEL = 'Otro país';

/** Minusculas, sin tildes, dieresis ni enie, y recortado. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

interface Entry extends CountryItem {
  readonly folded: string;
  readonly dial: string;
  readonly primary: boolean;
}

const collator = new Intl.Collator('es');
const ENTRIES: readonly Entry[] = PHONE_COUNTRY_DATASET.map((r) => ({ id: r.id, name: r.name, dial: r.dial, folded: fold(r.name), primary: r.primary === true }));
const toItem = (e: Entry): CountryItem => ({ id: e.id, name: e.name, dial: e.dial });

/** Coincidencias por relevancia (ISO exacto > nombre por prefijo > prefijo de palabra > contiene; con digitos, indicativo exacto > prefijo); a igualdad, el país detectado, primary y nombre. */
export function searchCountries(query: string, detected: string | null = null): readonly CountryItem[] {
  const q = fold(query);
  if (q === '') return [];
  const digits = /^\+?\d+$/.test(q) ? q.replace(/^\+/, '').replace(/^0+/, '') : null;
  const scored: { entry: Entry; score: number }[] = [];
  for (const entry of ENTRIES) {
    let score = -1;
    if (digits !== null) {
      if (digits === '') continue;
      if (entry.dial === digits) score = 0;
      else if (entry.dial.startsWith(digits)) score = 1;
    } else if (entry.id.toLowerCase() === q) score = 0;
    else if (entry.folded.startsWith(q)) score = 1;
    else if (entry.folded.split(/[\s,()]+/).some((w) => w.startsWith(q))) score = 2;
    else if (entry.folded.includes(q)) score = 3;
    if (score >= 0) scored.push({ entry, score });
  }
  scored.sort((a, b) => a.score - b.score || Number(b.entry.id === detected) - Number(a.entry.id === detected) || Number(b.entry.primary) - Number(a.entry.primary) || collator.compare(a.entry.name, b.entry.name));
  return scored.map((s) => toItem(s.entry));
}

/** Lista plana en el orden de pantalla. Sin consulta: el país detectado primero (si existe en el catálogo) y el resto alfabético, sin repetir. Con consulta: coincidencias por relevancia. */
export function visibleCountries(query: string, detected: string | null = null): readonly CountryItem[] {
  const q = fold(query);
  if (q === '') {
    const first = detected === null ? [] : ENTRIES.filter((e) => e.id === detected).map(toItem);
    const rest = ENTRIES.filter((e) => e.id !== detected).sort((a, b) => collator.compare(a.name, b.name)).map(toItem);
    return [...first, ...rest];
  }
  return searchCountries(query, detected);
}

/** «Nombre (+indicativo)»; un id fuera del catálogo (valor guardado antiguo) se rotula «Otro país». */
export function countrySelectLabel(id: string): string {
  const entry = ENTRIES.find((e) => e.id === id);
  return entry === undefined ? UNKNOWN_COUNTRY_LABEL : `${entry.name} (+${entry.dial})`;
}

/** Alias interno para componentes. */
export const countrySelectLabelOf = countrySelectLabel;
