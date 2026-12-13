/**
 * Combobox accesible para invitar por `username` (feature 008, `[GH:#24]`, T1191): rol `combobox` con lista `listbox`, teclado (flechas, Enter elige, Escape cierra),
 * anuncio de resultados en una región `status`, espera de 300 ms sin teclear y descarte de respuestas obsoletas (EDGE-008-047). Solo sugiere: se puede escribir un
 * `username` completo sin elegir (la invitación sigue siendo uniforme, REQ-HOUSE2-001). Objetivos de 44 px. Sin coincidencias muestra el mensaje neutro de D8-11.
 *
 * Feature 015 (T2035, ADR-015-04): un solo combobox para co-propiedad y Tipi; cada alcance aporta su función de búsqueda (`search`, memoizada por quien lo usa) y una consulta nueva cancela la anterior.
 *
 * @implements REQ-INV8-001, REQ-INV8-005, NFR-008-002, EDGE-008-047, REQ-INV15-003, REQ-INV15-005
 */
import { useEffect, useMemo, useReducer, useRef } from 'react';
import { ApiProblem } from '../api.ts';
import {
  INITIAL_INVITEE_STATE,
  canSearchInvitees,
  createInviteeSearchRunner,
  inviteeAnnouncement,
  inviteeOptionId,
  inviteeReducer,
  INVITEE_EMPTY_MESSAGE,
  type InviteeSearchFn,
  type InviteeState,
} from '../invitee-search.ts';
import { useDebouncedValue } from '../use-debounced-value.ts';
import type { FieldErrors } from '../validation.ts';

/** Marcado del combobox para un estado dado (presentacional: lo ejercen las pruebas con `renderToStaticMarkup`). */
export function InviteeComboboxView({ id, label, name, errors, state, onType, onKey, onPick, onBlur, describedBy: extraDescribedBy, required = true }: {
  readonly id: string;
  readonly label: string;
  readonly name: string;
  readonly errors: FieldErrors;
  readonly state: InviteeState;
  readonly onType: (value: string) => void;
  readonly onKey: (key: string) => boolean;
  readonly onPick: (index: number) => void;
  readonly onBlur?: () => void;
  /** Identificadores adicionales de ayuda asociados al campo (p. ej. el texto de plazas de co-propiedad). */
  readonly describedBy?: string;
  readonly required?: boolean;
}): JSX.Element {
  const error = errors[name];
  const listId = `${id}-listbox`;
  const statusId = `${id}-status`;
  const errorId = `${id}-error`;
  const showList = state.open && state.status === 'ready' && state.items.length > 0;
  const showEmpty = state.open && state.status === 'ready' && state.items.length === 0;
  const describedBy = [statusId, extraDescribedBy ?? null, error === undefined ? null : errorId].filter((v) => v !== null).join(' ');
  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-slate-800">
        {label}
        {required ? <span aria-hidden="true" className="text-danger"> *</span> : null}
      </label>
      <input
        id={id}
        name={name}
        type="text"
        role="combobox"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required={required}
        value={state.query}
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-describedby={describedBy}
        {...(showList && state.activeIndex >= 0 ? { 'aria-activedescendant': inviteeOptionId(id, state.activeIndex) } : {})}
        aria-invalid={error === undefined ? undefined : true}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={(e) => {
          if (onKey(e.key)) e.preventDefault();
        }}
        {...(onBlur === undefined ? {} : { onBlur })}
        className="min-h-12 w-full rounded-xl border border-border-strong bg-white px-3 py-3 text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Usuarios disponibles"
        hidden={!showList}
        className="absolute left-0 top-full z-10 mt-1 w-full min-w-48 rounded-xl border border-border-strong bg-white p-1 shadow-md"
      >
        {showList
          ? state.items.map((username, index) => (
              <li
                key={username}
                id={inviteeOptionId(id, index)}
                role="option"
                aria-selected={index === state.activeIndex}
                onMouseDown={(e) => {
                  e.preventDefault(); // evita que el campo pierda el foco antes del clic
                  onPick(index);
                }}
                className={`flex min-h-12 cursor-pointer items-center rounded-lg px-3 text-text-primary ${index === state.activeIndex ? 'bg-meadow font-semibold' : ''}`}
              >
                {username}
              </li>
            ))
          : null}
      </ul>
      {showEmpty ? <p className="text-sm text-text-muted">{INVITEE_EMPTY_MESSAGE}</p> : null}
      <p id={statusId} role="status" aria-live="polite" className="sr-only">
        {inviteeAnnouncement(state)}
      </p>
      {state.open && (state.status === 'rate-limited' || state.status === 'failed') ? <p className="text-sm text-red-800">{inviteeAnnouncement(state)}</p> : null}
      {error === undefined ? null : (
        <p id={errorId} className="text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

/** Combobox conectado: consulta con la búsqueda de su alcance el prefijo ya esperado 300 ms y cancela la petición previa. */
export function InviteeCombobox({ id, search, label, name, value, onChange, errors, describedBy }: {
  readonly id: string;
  /** Búsqueda del alcance (co-propiedad o Tipi); debe venir memoizada (`useMemo`) para no relanzar la consulta en cada render. */
  readonly search: InviteeSearchFn;
  readonly label: string;
  readonly name: string;
  readonly value: string;
  readonly onChange: (name: string, value: string) => void;
  readonly errors: FieldErrors;
  readonly describedBy?: string;
}): JSX.Element {
  const [state, dispatch] = useReducer(inviteeReducer, { ...INITIAL_INVITEE_STATE, query: value });
  const debounced = useDebouncedValue(state.query);
  const chosen = useRef<string | null>(null); // la sugerencia elegida no vuelve a lanzar una búsqueda
  const runner = useMemo(() => createInviteeSearchRunner(search), [search]);

  // Al desmontar o cambiar de alcance se aborta la petición en vuelo.
  useEffect(() => () => runner.cancel(), [runner]);

  // El formulario manda cuando se reinicia (tras invitar): se sincroniza el campo sin lanzar una búsqueda.
  useEffect(() => {
    if (value !== state.query) dispatch({ type: 'TYPE', query: value });
  }, [value]);

  useEffect(() => {
    if (!canSearchInvitees(debounced)) {
      runner.cancel();
      return;
    }
    if (debounced !== state.query || debounced === chosen.current) return;
    const requestId = state.latest;
    dispatch({ type: 'REQUEST', requestId });
    runner
      .run(debounced.trim())
      .then((items) => {
        if (items !== null) dispatch({ type: 'RESULTS', requestId, items });
      })
      .catch((failure: unknown) => dispatch({ type: 'FAILED', requestId, rateLimited: failure instanceof ApiProblem && failure.problem.code === 'ERR-RATE-LIMITED' }));
  }, [debounced]);

  const pick = (index: number): void => {
    const username = state.items[index];
    if (username === undefined) return;
    chosen.current = username;
    onChange(name, username);
    dispatch({ type: 'PICK' });
  };

  return (
    <InviteeComboboxView
      id={id}
      label={label}
      name={name}
      errors={errors}
      state={state}
      {...(describedBy === undefined ? {} : { describedBy })}
      onType={(next) => {
        chosen.current = null;
        onChange(name, next);
        dispatch({ type: 'TYPE', query: next });
      }}
      onKey={(key) => {
        if (key === 'Enter' && state.open && state.activeIndex >= 0) {
          const username = state.items[state.activeIndex]!;
          chosen.current = username;
          onChange(name, username);
          dispatch({ type: 'PICK' });
          return true; // Enter elige la sugerencia en lugar de enviar el formulario
        }
        if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Escape') {
          dispatch({ type: 'KEY', key });
          return key !== 'Escape' || state.open;
        }
        return false;
      }}
      onPick={pick}
      onBlur={() => dispatch({ type: 'CLOSE' })}
    />
  );
}
