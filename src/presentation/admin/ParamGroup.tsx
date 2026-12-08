/**
 * Bloque plegable de una tarjeta de parámetros de /admin (orden de Neo #27/#34): mismo `AccordionBlock` que usa «Generación de escenas», plegado por defecto (igual que «Generación de escenas»).
 * El panel permanece montado (los borradores sobreviven al plegar).
 */
import { useState, type ReactNode } from 'react';
import { AccordionBlock } from './AccordionBlock.tsx';

export function ParamGroup({ idBase, title, summary, defaultOpen = false, children }: { readonly idBase: string; readonly defaultOpen?: boolean; readonly title: string; readonly summary: string; readonly children?: ReactNode }): JSX.Element {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <AccordionBlock idBase={idBase} title={title} summary={summary} open={open} onToggle={() => setOpen((v) => !v)}>
      {children}
    </AccordionBlock>
  );
}
