/**
 * Selector de zona horaria IANA buscable (020, T2794; REQ-LOC20-005, EDGE-020-004): combobox ARIA 1.2 con el foco siempre en el campo, objetivos de 48 px, zonas frecuentes primero y el resto de
 * `Intl.supportedValuesOf('timeZone')`; marca la zona por defecto cuando el navegador no informó una. Sin dependencias.
 *
 * @implements REQ-LOC20-005, EDGE-020-004
 *
 * Copia para /admin (021, ajuste de Neo 2026-12-05; la guarda T1235 prohíbe importar de `web/`): mismo comportamiento; solo añade, opcionales, `invalid` y `describedBy` para enlazar el campo con su ayuda y su error.
 */
import { useId, useMemo, useRef, useState } from 'react';
import { browserTimeZone } from './time-zone.ts';
import { searchTimeZones, timeZoneOptionText, zoneInputText } from './time-zone-search.ts';
import { timeZoneLabel } from './time-zone.ts';

const FIELD = 'min-h-12 w-full rounded-2xl pr-12 border border-slate-400 bg-white px-3 py-2 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const MAX_VISIBLE = 60;

export function TimeZoneSelect({ id, label, value, onChange, invalid = false, describedBy }: {
  readonly id?: string;
  readonly invalid?: boolean;
  readonly describedBy?: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (zone: string) => void;
}): JSX.Element {
  const generated = useId();
  const base = id ?? `tz-${generated}`;
  const listId = `${base}-listbox`;
  const browser = useMemo(() => browserTimeZone(), []);
  const [query, setQuery] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const items = useMemo(() => (open ? searchTimeZones(query ?? '', browser.zone).slice(0, MAX_VISIBLE) : []), [open, query, browser.zone]);
  const pick = (zone: string): void => {
    onChange(zone);
    setQuery(null);
    setOpen(false);
  };
  const fallbackMarked = browser.isFallback;
  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={base} className="text-sm font-medium text-slate-800">
        {label}
      </label>
      <div className="relative">
      <input
        ref={input}
        id={base}
        type="text"
        role="combobox"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={zoneInputText(query, `${timeZoneLabel(value)}${fallbackMarked && value === browser.zone ? ' · zona por defecto' : ''}`)}
        aria-autocomplete="list"
        aria-invalid={invalid ? 'true' : undefined}
        aria-describedby={describedBy}
        aria-expanded={open}
        aria-controls={listId}
        {...(open && items[active] !== undefined ? { 'aria-activedescendant': `${base}-option-${active}` } : {})}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setQuery(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, Math.max(items.length - 1, 0)));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === 'Enter' && open && items[active] !== undefined) {
            e.preventDefault();
            pick(items[active]!.id);
          } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
            setQuery(null);
          }
        }}
        className={FIELD}
      />
      <button
        type="button"
        tabIndex={-1}
        data-tz-chevron
        aria-label={open ? 'Ocultar zonas' : 'Mostrar zonas'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          // El foco del campo ya abre la lista (onFocus); si luego se alternara con el estado previo, el primer clic la cerraría.
          const next = !open;
          input.current?.focus();
          setOpen(next);
        }}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-700"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={open ? 'rotate-180 transition' : 'transition'}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      </div>
      {open ? (
        <ul id={listId} role="listbox" aria-label={label} className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-2xl border border-slate-300 bg-white shadow-lg">
          {items.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-sm text-slate-700">
              No encontramos esa zona. Prueba con la ciudad o el país en inglés (por ejemplo, Mexico City).
            </li>
          ) : (
            items.map((item, index) => (
              <li
                key={item.id}
                id={`${base}-option-${index}`}
                role="option"
                aria-selected={item.id === value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(item.id)}
                className={`flex min-h-12 cursor-pointer items-center break-words border-l-4 px-3 py-2 text-base text-slate-900 ${index === active ? 'border-terracota bg-meadow' : 'border-transparent'}`}
              >
                <span className="flex-1">{timeZoneOptionText(item, fallbackMarked)}</span>
                {item.id === value ? <span aria-hidden="true">✓</span> : null}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
