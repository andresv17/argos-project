/**
 * Calendario propio de `DateField` (Feature 017, Bloque J2, `[GH:#126]`, AD-17-44; acta /sati Bloque J §3.3): diálogo modal en un portal a `document.body` (hoja inferior bajo 640 px, tarjeta
 * centrada de 23,5 rem desde 640 px) con la grilla `role="grid"` del patrón APG «Date Picker Dialog», semana desde el lunes, selectores de Mes y Año, «Elegir hoy» y «Cerrar», foco atrapado y el resto
 * de la página inerte mientras está abierto. Reemplaza al `<input type="date">` nativo, cuyo popup no tenía API de cierre (H-17-D2). Elegir un día NO cierra aquí: avisa con `onPick` y quien lo monta
 * (`DateField`) cierra y devuelve el foco en la misma ejecución. La lógica de fechas y de teclado es pura (`date-calendar.ts`).
 * Celdas de día: 44×48 px a 320 px y 48×48 desde 360 px (D-J1, aceptada por Neo); botones y selects de 48 px.
 *
 * @implements REQ-PAR17-006, REQ-PAR17-007, EDGE-017-027, EDGE-017-028, EDGE-017-029, SC-017-029
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { browserRenewal } from '../browser-scheduler.ts';
import {
  clampIso,
  dayLabel,
  initialFocusIso,
  isDayDisabled,
  keyAction,
  MONTH_NAMES,
  monthGrid,
  monthLabel,
  parseCivil,
  shiftDay,
  shiftMonth,
  shiftYear,
  todayBogota,
  WEEKDAY_ABBR,
  WEEKDAY_NAMES,
  yearOptions,
} from '../date-calendar.ts';

export interface CalendarPanelProps {
  /** Etiqueta del campo: titula el diálogo («Elegir fecha: {label}»). */
  readonly label: string;
  /** ISO `YYYY-MM-DD` o cualquier otro texto (vacío o inválido abre en hoy). */
  readonly value: string;
  /** Fecha de hoy en Bogotá (la inyecta `CalendarDialog`; así el panel es determinista). */
  readonly todayIso: string;
  readonly min?: string;
  readonly max?: string;
  readonly onPick: (iso: string) => void;
  readonly onClose: () => void;
}

const NAV_BUTTON = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-text-primary hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent';
const SELECT = 'min-h-12 min-w-0 flex-1 rounded-lg border border-border-strong bg-white px-2 text-base text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const FOOTER_BUTTON = 'min-h-12 min-w-12 rounded-lg px-4 text-base font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400';
const DAY_BUTTON = 'h-12 w-11 min-[360px]:w-12 rounded-lg text-base tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400';

/** `useLayoutEffect` en el navegador (el foco debe moverse en el mismo commit que el desmontaje) y `useEffect` sin DOM (marcado estático de las pruebas, sin la advertencia de SSR). */
export const useIsomorphicLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Contenido del calendario sin portal ni efectos de página (se prueba por marcado). El estado es un único día con foco: el mes visible es el suyo. */
export function CalendarPanel({ label, value, todayIso, min, max, onPick, onClose }: CalendarPanelProps): JSX.Element {
  const uid = useId();
  const titleId = `${uid}-title`;
  const helpId = `${uid}-help`;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pendingFocus = useRef(true);
  const [focusIso, setFocusIso] = useState(() => initialFocusIso(value, todayIso, min, max));
  const selectedIso = parseCivil(value) === null ? null : value;
  const view = parseCivil(focusIso)!;
  const todayParts = parseCivil(todayIso);
  const years = yearOptions(view.year, todayParts?.year ?? view.year, min, max);
  const firstOfMonth = `${String(view.year).padStart(4, '0')}-${pad2(view.month)}-01`;
  const lastOfPrevious = shiftDay(firstOfMonth, -1);
  const firstOfNext = shiftMonth(firstOfMonth, 1);

  /** Llevar el foco al día `focusIso` tras montar y tras cada movimiento de teclado (no tras cambiar el mes con los botones, que conservan el foco). */
  useIsomorphicLayoutEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    rootRef.current?.querySelector<HTMLElement>(`[data-iso="${focusIso}"]`)?.focus();
  }, [focusIso]);

  const goTo = (iso: string, moveFocus: boolean): void => {
    pendingFocus.current = moveFocus;
    setFocusIso(clampIso(iso, min, max));
  };

  const handleGridKey = (event: KeyboardEvent<HTMLTableElement>): void => {
    const action = keyAction(event.key, event.shiftKey, focusIso, min, max);
    if (action.type === 'move') {
      event.preventDefault();
      goTo(action.iso, true);
    } else if (action.type === 'select') {
      event.preventDefault();
      onPick(focusIso);
    }
  };

  /** Escape cierra sin cambiar el valor y no se propaga (ni a otros diálogos ni al Escape global del panel); Tab y Mayús+Tab recorren los controles en círculo (foco atrapado). */
  const handleRootKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const nodes = Array.from(rootRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), select, [tabindex="0"]') ?? []).filter((node) => node.tabIndex >= 0);
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (first === undefined || last === undefined) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !nodes.includes(active as HTMLElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !nodes.includes(active as HTMLElement))) {
      event.preventDefault();
      first.focus();
    }
  };

  /** `preventDefault` en mousedown: sin él, la acción por defecto del clic mueve el foco a `body` DESPUÉS de que el cierre devolvió el foco al botón. */
  const handleBackdrop = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onMouseDown={handleBackdrop}>
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[100dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-1 shadow-xl sm:w-[23.5rem] sm:max-w-full sm:rounded-2xl sm:p-3"
        onKeyDown={handleRootKey}
      >
        <h2 id={titleId} className="px-2 pb-2 pt-2 text-base font-semibold text-text-primary">
          {`Elegir fecha: ${label}`}
        </h2>
        <div className="flex items-center gap-1 pb-2">
          <button type="button" aria-label="Mes anterior" disabled={min !== undefined && min !== '' && lastOfPrevious < min} onClick={() => goTo(shiftMonth(focusIso, -1), false)} className={NAV_BUTTON}>
            <span aria-hidden="true">‹</span>
          </button>
          <select aria-label="Mes" value={view.month} onChange={(event) => goTo(shiftMonth(focusIso, Number(event.target.value) - view.month), false)} className={SELECT}>
            {MONTH_NAMES.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
          <select aria-label="Año" value={view.year} onChange={(event) => goTo(shiftYear(focusIso, Number(event.target.value) - view.year), false)} className={`${SELECT} max-w-[6rem]`}>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
          <button type="button" aria-label="Mes siguiente" disabled={max !== undefined && max !== '' && firstOfNext > max} onClick={() => goTo(shiftMonth(focusIso, 1), false)} className={NAV_BUTTON}>
            <span aria-hidden="true">›</span>
          </button>
        </div>
        <p aria-live="polite" className="sr-only">
          {monthLabel(view.year, view.month)}
        </p>
        <table role="grid" aria-labelledby={titleId} aria-describedby={helpId} className="w-full border-collapse" onKeyDown={handleGridKey}>
          <thead>
            <tr>
              {WEEKDAY_ABBR.map((abbr, index) => (
                <th key={abbr} scope="col" abbr={WEEKDAY_NAMES[index]} className="h-8 p-0 text-center text-sm font-medium text-slate-700">
                  {abbr}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthGrid(view.year, view.month).map((row) => (
              <tr key={row.find((cell) => cell !== null) ?? 'vacia'}>
                {row.map((iso, column) =>
                  iso === null ? (
                    <td key={`vacia-${column}`} aria-hidden="true" className="p-0" />
                  ) : (
                    <td key={iso} role="gridcell" aria-selected={iso === selectedIso} {...(iso === todayIso ? { 'aria-current': 'date' as const } : {})} className="p-0 text-center">
                      <button
                        type="button"
                        data-iso={iso}
                        tabIndex={iso === focusIso ? 0 : -1}
                        aria-label={dayLabel(iso)}
                        disabled={isDayDisabled(iso, min, max)}
                        onClick={() => onPick(iso)}
                        className={`${DAY_BUTTON} ${iso === selectedIso ? 'bg-primary font-bold text-cream' : 'text-text-primary hover:bg-slate-100'} ${iso === todayIso ? 'ring-2 ring-primary ring-offset-1' : ''}`}
                      >
                        {parseCivil(iso)!.day}
                      </button>
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <p id={helpId} className="sr-only">
          Usa las flechas para moverte por los días, Re Pág y Av Pág para cambiar de mes, Entrar para elegir y Escape para cerrar.
        </p>
        <div className="flex items-center justify-between gap-2 px-1 pb-1 pt-2">
          <button type="button" data-today-button="" disabled={isDayDisabled(todayIso, min, max)} onClick={() => onPick(todayIso)} className={`${FOOTER_BUTTON} text-primary underline`}>
            Elegir hoy
          </button>
          <button type="button" onClick={onClose} className={`${FOOTER_BUTTON} border border-border-strong text-text-primary`}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

/** Cierre del calendario abierto: solo uno a la vez (EDGE-017-029). */
let activeCalendarClose: (() => void) | null = null;

export interface CalendarDialogProps {
  readonly label: string;
  readonly value: string;
  readonly min?: string;
  readonly max?: string;
  readonly onPick: (iso: string) => void;
  readonly onClose: () => void;
}

/** `CalendarPanel` en un portal a `document.body`: fondo sin scroll, resto de la página inerte y un único calendario abierto. Al desmontarse (cierre) restablece todo antes de que `DateField` devuelva el foco. */
export function CalendarDialog({ label, value, min, max, onPick, onClose }: CalendarDialogProps): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const todayIso = useRef(todayBogota(browserRenewal.now())).current;

  useIsomorphicLayoutEffect(() => {
    const host = hostRef.current;
    const inerted = Array.from(document.body.children).filter((node): node is HTMLElement => node instanceof HTMLElement && host !== null && !node.contains(host) && !node.hasAttribute('inert'));
    for (const node of inerted) node.setAttribute('inert', '');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      for (const node of inerted) node.removeAttribute('inert');
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (activeCalendarClose !== null && activeCalendarClose !== onClose) activeCalendarClose();
    activeCalendarClose = onClose;
    return () => {
      if (activeCalendarClose === onClose) activeCalendarClose = null;
    };
  }, [onClose]);

  return createPortal(
    <div ref={hostRef}>
      <CalendarPanel label={label} value={value} todayIso={todayIso} {...(min === undefined ? {} : { min })} {...(max === undefined ? {} : { max })} onPick={onPick} onClose={onClose} />
    </div>,
    document.body,
  );
}
