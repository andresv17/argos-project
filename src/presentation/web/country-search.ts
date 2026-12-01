/**
 * Busqueda y orden del selector de pais (Feature 017, Bloque F, T2362; REQ-UXC17-002, REQ-UXC17-004): tolerante a tildes (NFD), por nombre, ISO alfa-2 o indicativo. Modulo puro: sin DOM ni red.
 *
 * @implements REQ-UXC17-002, REQ-UXC17-004, EDGE-017-007
 */
import { PHONE_COUNTRY_DATASET } from './phone-countries.ts';
import { OTHER_COUNTRY_ID } from './phone-e164.ts';

export interface CountryItem {
  readonly id: string;
  readonly name: string;
  /** `null` solo en «Otro país». */
  readonly dial: string | null;
}

/** Los 8 frecuentes, en orden; Colombia primero. */
export const FREQUENT_COUNTRY_IDS: readonly string[] = ['CO', 'MX', 'US', 'ES', 'AR', 'CL', 'PE', 'EC'];
export const OTHER_COUNTRY_ITEM: CountryItem = { id: OTHER_COUNTRY_ID, name: 'Otro país', dial: null };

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
const frequentRank = (id: string): number => {
  const i = FREQUENT_COUNTRY_IDS.indexOf(id);
  return i === -1 ? FREQUENT_COUNTRY_IDS.length : i;
};
const toItem = (e: Entry): CountryItem => ({ id: e.id, name: e.name, dial: e.dial });

/** Coincidencias por relevancia (ISO exacto > nombre por prefijo > prefijo de palabra > contiene; con digitos, indicativo exacto > prefijo); a igualdad, primary, frecuentes y nombre. */
export function searchCountries(query: string): readonly CountryItem[] {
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
  scored.sort((a, b) => a.score - b.score || Number(b.entry.primary) - Number(a.entry.primary) || frequentRank(a.entry.id) - frequentRank(b.entry.id) || collator.compare(a.entry.name, b.entry.name));
  return scored.map((s) => toItem(s.entry));
}

const otherMatches = (q: string): boolean => fold(OTHER_COUNTRY_ITEM.name).split(/\s+/).some((w) => w.startsWith(q));

/** Lista plana en el orden de pantalla. Sin consulta: 8 frecuentes, resto alfabetico sin repetir y «Otro país» al final. Con consulta: coincidencias (y «Otro país» si coincide). */
export function visibleCountries(query: string): readonly CountryItem[] {
  const q = fold(query);
  if (q === '') {
    const frequent = FREQUENT_COUNTRY_IDS.flatMap((id) => ENTRIES.filter((e) => e.id === id).map(toItem));
    const rest = ENTRIES.filter((e) => !FREQUENT_COUNTRY_IDS.includes(e.id)).sort((a, b) => collator.compare(a.name, b.name)).map(toItem);
    return [...frequent, ...rest, OTHER_COUNTRY_ITEM];
  }
  const found = searchCountries(query);
  return otherMatches(q) ? [...found, OTHER_COUNTRY_ITEM] : found;
}

/** «Nombre (+indicativo)»; «Otro país» sin indicativo. */
export function countrySelectLabel(id: string): string {
  const entry = ENTRIES.find((e) => e.id === id);
  return entry === undefined ? OTHER_COUNTRY_ITEM.name : `${entry.name} (+${entry.dial})`;
}

/** Alias interno para componentes. */
export const countrySelectLabelOf = countrySelectLabel;
