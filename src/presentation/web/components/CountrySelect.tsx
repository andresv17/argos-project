/**
 * Selector de pais (indicativo) como combobox ARIA 1.2 (Feature 017, Bloque F, T2362; REQ-UXC17-002, REQ-UXC17-004): unico selector de indicativo de la aplicacion (H-17-F1). Foco siempre en el campo,
 * lista alfabetica con el pais detectado de origen primero (020, T2796; sin «Frecuentes» ni «Otro país»), busqueda tolerante a tildes, objetivos de 48 px, sin banderas emoji y sin dependencias nuevas.
 *
 * @implements SC-017-008, REQ-UXC17-002, REQ-UXC17-004, NFR-017-004
 */
import { useEffect, useReducer, useRef } from 'react';
import { countrySelectLabelOf, visibleCountries, type CountryItem } from '../country-search.ts';
import { useDetectedCountry } from '../use-detected-country.ts';
import { countrySelectAnnouncement, countrySelectReducer, initialCountrySelectState, type CountrySelectState } from '../country-select-state.ts';

const FIELD = 'min-h-12 w-full rounded-2xl border border-slate-400 bg-white px-3 py-2 pr-14 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const OPTION = 'flex min-h-12 cursor-pointer items-center break-words px-3 py-2 text-base text-slate-900';

export interface CountrySelectViewProps {
  readonly id: string;
  readonly label: string;
  readonly state: CountrySelectState;
  readonly onType: (value: string) => void;
  /** Devuelve `true` si la tecla se atendio (el campo hace `preventDefault`). */
  readonly onKey: (key: string) => boolean;
  readonly onPick: (id: string) => void;
  readonly onToggle: () => void;
  readonly onBlur?: () => void;
}

export function CountrySelectView({ id, label, state, onType, onKey, onPick, onToggle, onBlur }: CountrySelectViewProps): JSX.Element {
  const listId = `${id}-listbox`;
  const items = state.open ? visibleCountries(state.query, state.detectedId ?? null) : [];
  const grouped = state.query.trim() === '';
  const hasActive = state.open && state.activeIndex >= 0 && state.activeIndex < items.length;
  const selectedLabel = countrySelectLabelOf(state.selectedId);
  const option = (item: CountryItem, index: number): JSX.Element => (
    <li
      key={item.id}
      id={`${id}-option-${index}`}
      role="option"
      aria-selected={item.id === state.selectedId}
      data-active={index === state.activeIndex ? 'true' : undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPick(item.id)}
      className={`${OPTION} ${index === state.activeIndex ? 'border-l-4 border-terracota bg-meadow' : 'border-l-4 border-transparent'}`}
    >
      <span className="flex-1">{`${item.name} (+${item.dial})`}</span>
      {item.id === state.selectedId ? <span aria-hidden="true">✓</span> : null}
    </li>
  );
  // 020 (T2796): con un país detectado y sin consulta, ese país va en su propio grupo antes de «Todos los países».
  const detectedCount = grouped && state.detectedId != null && items[0]?.id === state.detectedId ? 1 : 0;
  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-slate-800">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          value={state.query !== '' ? state.query : selectedLabel}
          aria-autocomplete="list"
          aria-expanded={state.open}
          aria-controls={listId}
          {...(hasActive ? { 'aria-activedescendant': `${id}-option-${state.activeIndex}` } : {})}
          onChange={(e) => onType(e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (onKey(e.altKey && e.key === 'ArrowDown' ? 'ArrowDown' : e.key)) e.preventDefault();
          }}
          {...(onBlur === undefined ? {} : { onBlur })}
          className={FIELD}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Mostrar países"
          aria-expanded={state.open}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggle}
          className="absolute right-0 top-0 inline-flex min-h-12 min-w-12 items-center justify-center rounded-r-2xl text-slate-800"
        >
          <span aria-hidden="true" className={state.open ? 'rotate-180' : undefined}>▾</span>
        </button>
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label="Países"
        hidden={!state.open || items.length === 0}
        className="absolute left-0 top-full z-20 mt-1 max-h-[min(18rem,40svh)] w-full overflow-y-auto rounded-2xl border border-slate-400 bg-white py-1 shadow-lg"
      >
        {grouped ? (
          <>
            {detectedCount === 1 ? (
              <li role="group" aria-labelledby={`${id}-group-detected`}>
                <div id={`${id}-group-detected`} className="px-3 py-1 text-sm font-semibold text-slate-700">
                  Tu país
                </div>
                <ul role="presentation">{items.slice(0, 1).map((item, i) => option(item, i))}</ul>
              </li>
            ) : null}
            <li role="group" aria-labelledby={`${id}-group-all`}>
              <div id={`${id}-group-all`} className="px-3 py-1 text-sm font-semibold text-slate-700">
                Todos los países
              </div>
              <ul role="presentation">{items.slice(detectedCount).map((item, i) => option(item, i + detectedCount))}</ul>
            </li>
          </>
        ) : (
          items.map((item, i) => option(item, i))
        )}
      </ul>
      <div role="status" aria-live="polite" className="sr-only">
        {countrySelectAnnouncement(state)}
      </div>
    </div>
  );
}

/** Version con estado: `value` es el id del pais vigente y `onChange` recibe el id elegido. */
export function CountrySelect({ id, label, value, onChange }: { readonly id: string; readonly label: string; readonly value: string; readonly onChange: (countryId: string) => void }): JSX.Element {
  const detected = useDetectedCountry();
  const [state, dispatch] = useReducer(countrySelectReducer, value, (v: string) => initialCountrySelectState(v, detected));
  useEffect(() => {
    dispatch({ type: 'DETECTED', id: detected });
  }, [detected]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (state.selectedId !== value) onChange(state.selectedId);
    // Solo reacciona a la eleccion interna.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.selectedId]);
  useEffect(() => {
    if (value !== state.selectedId) dispatch({ type: 'PICK', id: value });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  useEffect(() => {
    if (state.open) document.getElementById(`${id}-option-${state.activeIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [id, state.open, state.activeIndex]);
  const onKey = (key: string): boolean => {
    dispatch({ type: 'KEY', key });
    if (key === 'ArrowDown' || key === 'ArrowUp') return true;
    if (key === 'Home' || key === 'End' || key === 'Enter' || key === 'Escape') return state.open;
    return false;
  };
  return (
    <CountrySelectView
      id={id}
      label={label}
      state={state}
      onType={(query) => dispatch({ type: 'TYPE', query })}
      onKey={onKey}
      onPick={(pick) => dispatch({ type: 'PICK', id: pick })}
      onToggle={() => dispatch({ type: state.open ? 'CLOSE' : 'OPEN' })}
      onBlur={() => dispatch({ type: 'CLOSE' })}
    />
  );
}
