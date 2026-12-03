/**
 * Estado y teclado del combobox de pais (Feature 017, Bloque F, T2362; ARIA 1.2, REQ-UXC17-004). Reductor puro: sin ciclo en los extremos; Escape y Tab cierran sin cambiar el pais vigente.
 *
 * @implements REQ-UXC17-004
 */
import { visibleCountries } from './country-search.ts';

export interface CountrySelectState {
  readonly open: boolean;
  readonly query: string;
  readonly activeIndex: number;
  readonly selectedId: string;
  /** 020 (T2796): país detectado de origen, que la lista coloca primero; `null` sin detección. */
  readonly detectedId?: string | null;
}
export type CountrySelectAction = { type: 'DETECTED'; id: string | null } | { type: 'OPEN' } | { type: 'CLOSE' } | { type: 'TYPE'; query: string } | { type: 'PICK'; id: string } | { type: 'KEY'; key: string };

export const COUNTRY_SELECT_EMPTY = 'Sin coincidencias. Prueba con otro nombre o el código, por ejemplo 57.';

export function initialCountrySelectState(selectedId: string, detectedId: string | null = null): CountrySelectState {
  return { open: false, query: '', activeIndex: 0, selectedId, detectedId };
}

const opened = (state: CountrySelectState): CountrySelectState => {
  if (state.open) return state;
  const index = visibleCountries(state.query, state.detectedId ?? null).findIndex((c) => c.id === state.selectedId);
  return { ...state, open: true, activeIndex: Math.max(0, index) };
};
const closed = (state: CountrySelectState): CountrySelectState => (state.open || state.query !== '' ? { ...state, open: false, query: '' } : state);

export function countrySelectReducer(state: CountrySelectState, action: CountrySelectAction): CountrySelectState {
  switch (action.type) {
    case 'DETECTED':
      return { ...state, detectedId: action.id };
    case 'OPEN':
      return opened(state);
    case 'CLOSE':
      return closed(state);
    case 'TYPE':
      return { ...state, open: true, query: action.query, activeIndex: 0 };
    case 'PICK':
      return { ...state, open: false, query: '', activeIndex: 0, selectedId: action.id };
    case 'KEY': {
      const last = visibleCountries(state.query, state.detectedId ?? null).length - 1;
      switch (action.key) {
        case 'ArrowDown':
          return state.open ? { ...state, activeIndex: Math.min(last, state.activeIndex + 1) } : opened(state);
        case 'ArrowUp':
          return state.open ? { ...state, activeIndex: Math.max(0, state.activeIndex - 1) } : opened(state);
        case 'Home':
          return state.open ? { ...state, activeIndex: 0 } : state;
        case 'End':
          return state.open ? { ...state, activeIndex: Math.max(0, last) } : state;
        case 'Enter': {
          const item = state.open ? visibleCountries(state.query, state.detectedId ?? null)[state.activeIndex] : undefined;
          return item === undefined ? state : { ...state, open: false, query: '', activeIndex: 0, selectedId: item.id };
        }
        case 'Escape':
        case 'Tab':
          return closed(state);
        default:
          return state;
      }
    }
  }
}

/** Texto para la region `status` (4.1.3): vacio con la lista cerrada. */
export function countrySelectAnnouncement(state: CountrySelectState): string {
  if (!state.open) return '';
  const n = visibleCountries(state.query, state.detectedId ?? null).length;
  return n === 0 ? COUNTRY_SELECT_EMPTY : `${n} países disponibles`;
}
