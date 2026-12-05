/**
 * `InfoTip` (020, T2791; REQ-LOC20-001, AD-20-12): icono de ayuda accesible y reutilizable. Un botón con `aria-expanded` y `aria-describedby` abre, por clic, toque o teclado, un panel `role="note"`
 * con la explicación; `Esc` y el clic fuera lo cierran y el panel queda siempre dentro del viewport (también a 320 px). Sin dependencias, sin temporizadores y sin escuchar `focus`/`visibilitychange`.
 *
 * @implements REQ-LOC20-001
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { infoTipHoverOpens, infoTipIds, infoTipKeyCloses, infoTipOutsideCloses, nextInfoTipState, placeInfoTip, type InfoTipEvent, type InfoTipPlacement, type InfoTipState } from '../info-tip.ts';

export function InfoTip({ id, label, children }: { readonly id: string; readonly label: string; readonly children: ReactNode }): JSX.Element {
  const ids = infoTipIds(id);
  const [tip, setTip] = useState<InfoTipState>({ open: false, pinned: false });
  const open = tip.open;
  const send = (event: InfoTipEvent): void => setTip((current) => nextInfoTipState(current, event));
  const [placement, setPlacement] = useState<InfoTipPlacement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || button.current === null || panel.current === null) return;
    setPlacement(placeInfoTip(button.current.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, panel.current.offsetHeight));
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (!infoTipKeyCloses(event.key, open)) return;
      event.stopPropagation();
      send('escape');
      button.current?.focus();
    };
    const onPointer = (event: Event): void => {
      const target = event.target as Node | null;
      if (infoTipOutsideCloses({ open, insideButton: target !== null && button.current?.contains(target) === true, insidePanel: target !== null && panel.current?.contains(target) === true })) send('outside');
    };
    const close = (): void => send('outside');
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <span className="inline-flex shrink-0">
      <button
        ref={button}
        id={ids.button}
        type="button"
        aria-label={`Ayuda: ${label}`}
        aria-expanded={open}
        {...(open ? { 'aria-describedby': ids.panel } : {})}
        onPointerEnter={(event) => {
          if (infoTipHoverOpens(event.pointerType)) send('enter');
        }}
        onPointerLeave={(event) => {
          if (infoTipHoverOpens(event.pointerType)) send('leave');
        }}
        onFocus={() => send('focus-in')}
        onBlur={() => send('focus-out')}
        onClick={() => {
          setPlacement(null);
          send('click');
        }}
        className="inline-flex h-11 w-11 -m-2.5 items-center justify-center rounded-full text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5" />
          <path d="M12 8h.01" />
        </svg>
      </button>
      {open ? (
        <div
          ref={panel}
          id={ids.panel}
          role="note"
          style={{ position: 'fixed', left: placement?.left ?? 16, top: placement?.top ?? 0, width: placement?.width ?? 288, visibility: placement === null ? 'hidden' : 'visible' }}
          className="z-50 rounded-2xl border border-slate-300 bg-white p-3 text-sm font-normal text-slate-900 shadow-lg [overflow-wrap:anywhere]"
        >
          {children}
        </div>
      ) : null}
    </span>
  );
}
