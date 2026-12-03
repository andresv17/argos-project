/**
 * Selector de zona horaria IANA buscable (020, T2794; REQ-LOC20-005, EDGE-020-004): combobox ARIA 1.2 con el foco siempre en el campo, objetivos de 48 px, zonas frecuentes primero y el resto de
 * `Intl.supportedValuesOf('timeZone')`; marca la zona por defecto cuando el navegador no informó una. Sin dependencias.
 *
 * @implements REQ-LOC20-005, EDGE-020-004
 */
import { useId, useMemo, useState } from 'react';
import { browserTimeZone } from '../time-zone.ts';
import { searchTimeZones, timeZoneOptionText } from '../time-zone-search.ts';
import { timeZoneLabel } from '../time-zone.ts';

const FIELD = 'min-h-12 w-full rounded-2xl border border-slate-400 bg-white px-3 py-2 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const MAX_VISIBLE = 60;

export function TimeZoneSelect({ id, label, value, onChange }: {
  readonly id?: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (zone: string) => void;
}): JSX.Element {
  const generated = useId();
  const base = id ?? `tz-${generated}`;
  const listId = `${base}-listbox`;
  const browser = useMemo(() => browserTimeZone(), []);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const items = useMemo(() => (open ? searchTimeZones(query, browser.zone).slice(0, MAX_VISIBLE) : []), [open, query, browser.zone]);
  const pick = (zone: string): void => {
    onChange(zone);
    setQuery('');
    setOpen(false);
  };
  const fallbackMarked = browser.isFallback;
  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={base} className="text-sm font-medium text-slate-800">
        {label}
      </label>
      <input
        id={base}
        type="text"
        role="combobox"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={query !== '' ? query : `${timeZoneLabel(value)}${fallbackMarked && value === browser.zone ? ' · zona por defecto' : ''}`}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        {...(open && items[active] !== undefined ? { 'aria-activedescendant': `${base}-option-${active}` } : {})}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={(e) => e.target.select()}
        onBlur={() => {
          setOpen(false);
          setQuery('');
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
            setQuery('');
          }
        }}
        className={FIELD}
      />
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
