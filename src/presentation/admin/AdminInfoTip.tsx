/**
 * `AdminInfoTip` (021, T3039; REQ-ADM21-001): ayuda accesible propia del portal admin (no importa de `web/`, guarda T1235). Un botón de 44 px abre un panel `role="tooltip"` por
 * hover, foco, clic o teclado; `Esc` y la salida del foco o del puntero lo cierran. Sin temporizadores ni dependencias; el panel va anclado bajo el botón y no desborda a 320 px.
 *
 * @implements REQ-ADM21-001
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function AdminInfoTip({ id, label, initialOpen = false, children }: { readonly id: string; readonly label: string; readonly initialOpen?: boolean; readonly children: ReactNode }): JSX.Element {
  const [open, setOpen] = useState(initialOpen);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = `${id}-tip`;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open]);

  return (
    <span className="relative inline-flex shrink-0" onPointerLeave={() => setOpen(false)}>
      <button
        ref={button}
        type="button"
        aria-label={`Ayuda: ${label}`}
        aria-expanded={open}
        {...(open ? { 'aria-describedby': panelId } : {})}
        onPointerEnter={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-11 w-11 -m-2.5 items-center justify-center rounded-full text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5" />
          <path d="M12 8h.01" />
        </svg>
      </button>
      {open ? (
        <div id={panelId} role="tooltip" className="absolute left-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-3rem)] rounded-2xl border border-slate-300 bg-white p-3 text-sm font-normal text-slate-900 shadow-lg [overflow-wrap:anywhere]">
          {children}
        </div>
      ) : null}
    </span>
  );
}
