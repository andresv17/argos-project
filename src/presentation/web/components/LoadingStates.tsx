/**
 * Estados de carga (021, T3030; GH:#138; REQ-PER21-004, REQ-PER21-005): `ListSkeleton` (esqueleto de la primera carga, con pulso solo si la persona no pidió menos movimiento),
 * `WaitNotice` (la variante Guía del catálogo con el texto aprobado, `role="status"`) y `SlowLoadNotice` (lo muestra solo si la carga sigue pendiente a los 4 s). Toda animación lleva
 * el prefijo `motion-safe:` (se apaga con `prefers-reduced-motion`). Con datos ya en memoria (SWR) no se usa el esqueleto.
 *
 * @implements REQ-PER21-004, REQ-PER21-005
 */
import { useEffect, useState } from 'react';
import { browserScheduler } from '../browser-scheduler.ts';
import { WAIT_NOTICE_TEXT, scheduleWaitNotice } from '../slow-notice.ts';
import { StatusBubble } from './StatusBubble.tsx';

const BLOCK = 'rounded-block bg-slate-300/70 motion-safe:animate-pulse';

export function ListSkeleton(): JSX.Element {
  return (
    <div aria-busy="true" className="grid gap-4 motion-safe:animate-fade-in">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden="true" className="flex gap-3">
        <div className={`${BLOCK} h-12 w-12 !rounded-full`} />
        <div className={`${BLOCK} h-12 w-12 !rounded-full`} />
        <div className={`${BLOCK} h-12 w-12 !rounded-full`} />
      </div>
      <div aria-hidden="true" className="grid gap-3">
        <div className={`${BLOCK} h-4 w-3/5`} />
        <div className={`${BLOCK} h-4 w-11/12`} />
        <div className={`${BLOCK} h-24 w-full`} />
        <div className={`${BLOCK} h-24 w-full`} />
      </div>
    </div>
  );
}

export function WaitNotice(): JSX.Element {
  return <StatusBubble variant="guide">{WAIT_NOTICE_TEXT}</StatusBubble>;
}

export function SlowLoadNotice({ pending }: { readonly pending: boolean }): JSX.Element | null {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) {
      setSlow(false);
      return undefined;
    }
    return scheduleWaitNotice(browserScheduler.after, () => setSlow(true));
  }, [pending]);
  return pending && slow ? <WaitNotice /> : null;
}
