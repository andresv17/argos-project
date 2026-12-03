/**
 * Botón «Compartir» del hero, aún sin acción, con tooltip «Próximamente» (020, F4/F7): se abre al pasar el ratón (solo `pointerType === 'mouse'`), por clic o toque y con el foco por teclado;
 * `Esc` y el clic fuera lo cierran. Reutiliza la lógica pura de `info-tip.ts`.
 */
import { useEffect, useRef, useState } from 'react';
import { infoTipHoverOpens, infoTipKeyCloses, infoTipOutsideCloses } from '../info-tip.ts';
import { Icon } from './icons.tsx';

export function ShareSoonTip(): JSX.Element {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (infoTipKeyCloses(event.key, open)) setOpen(false);
    };
    const onPointer = (event: Event): void => {
      const target = event.target as Node | null;
      if (infoTipOutsideCloses({ open, insideButton: target !== null && wrap.current?.contains(target) === true, insidePanel: false })) setOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open]);
  return (
    <span ref={wrap} className="relative inline-flex">
      <button
        type="button"
        aria-disabled="true"
        aria-label="Compartir"
        aria-expanded={open}
        {...(open ? { 'aria-describedby': 'pet-hero-share-tip' } : {})}
        data-testid="pet-hero-share"
        onPointerEnter={(event) => {
          if (infoTipHoverOpens(event.pointerType)) setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (infoTipHoverOpens(event.pointerType)) setOpen(false);
        }}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white opacity-80 backdrop-blur-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime md:h-9 md:w-9"
      >
        <Icon name="share" className="h-5 w-5" />
      </button>
      {open ? (
        <span id="pet-hero-share-tip" role="tooltip" className="pointer-events-none absolute right-0 top-full z-40 mt-2 whitespace-nowrap rounded-lg bg-midnight px-2 py-1 text-xs font-medium text-white shadow-lg">
          Próximamente
        </span>
      ) : null}
    </span>
  );
}
