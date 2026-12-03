/**
 * Bloque-tarjeta del Modo cuidador (Feature 017, Bloque J5, T2470; REQ-CUI17-006, REQ-CUI17-007; acta `/sati` Bloque J §6.1): la misma tarjeta en Tipis y en la ficha de la mascota. `section` con `h3` de
 * 18 px, línea de propósito opcional y contenido. El hueco entre bloques es `CARE_BLOCKS_GAP` (16 px; 24 px desde 1024 px). `compact` conserva el espaciado interno de 8 px que ya tenían los bloques de filtro
 * e historial de Tipis (sin cambio visual en Tipis). Con `headingRef` el `h3` recibe el foco programático (patrón de la ficha al cerrar un formulario).
 *
 * @implements REQ-CUI17-006, REQ-CUI17-007
 */
import type { ReactNode, Ref } from 'react';

/** Separación entre los bloques de un panel de cuidado. */
export const CARE_BLOCKS_GAP = 'gap-4 lg:gap-6';

export interface CareBlockProps {
  readonly titleId: string;
  readonly title: string;
  /** Línea de propósito bajo el título. */
  readonly line?: string | undefined;
  readonly compact?: boolean | undefined;
  readonly busy?: boolean | undefined;
  readonly headingRef?: Ref<HTMLHeadingElement> | undefined;
  readonly children?: ReactNode;
}

export function CareBlock({ titleId, title, line, compact = false, busy, headingRef, children }: CareBlockProps): JSX.Element {
  const focusable = headingRef !== undefined;
  return (
    <section aria-labelledby={titleId} {...(busy === undefined ? {} : { 'aria-busy': busy })} className={`grid min-w-0 ${compact ? 'gap-2' : 'gap-3'} rounded-block border border-white bg-white p-5 shadow-glass md:p-6`}>
      <h3 id={titleId} {...(focusable ? { ref: headingRef, tabIndex: -1 } : {})} className={`text-lg font-semibold text-slate-900${focusable ? ' focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota' : ''}`}>
        {title}
      </h3>
      {line === undefined ? null : <p className="text-sm text-slate-800">{line}</p>}
      {children}
    </section>
  );
}
