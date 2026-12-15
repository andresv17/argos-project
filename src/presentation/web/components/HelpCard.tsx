/**
 * Componente único de ayuda (024, Bloque G, T4035; REQ-UXC24-005; prototipo T4034 aprobado por Neo, decisiones a..n): tarjeta fija arriba de cada sección, siempre visible (sin tooltip ni `<details>`),
 * fondo #F1F6F2, borde izquierdo de 6 px en Bosque, icono «?» decorativo, título `h3`, texto a 14 px (text-sm) a todo el ancho de la tarjeta. Propietarios usa viñetas; el QR, una lista numerada `<ol>` 1..3.
 *
 * @implements REQ-UXC24-005
 */
import type { ReactNode } from 'react';
import type { HelpCopy } from '../help-copy.ts';

export interface HelpCardProps extends HelpCopy {
  readonly idPrefix: string;
  /** Avisos operativos que la pantalla añade tras el texto de ayuda. */
  readonly children?: ReactNode;
}

/** HUM 024: sin tope de 65ch; el texto usa todo el ancho de la tarjeta (con el tope las líneas se partían antes de tiempo y el texto parecía cortado). */
const MEASURE = 'w-full max-w-none';

export function HelpCard({ idPrefix, title, paragraphs, listIntro, bullets, steps, children }: HelpCardProps): JSX.Element {
  const titleId = `${idPrefix}-help-title`;
  return (
    <aside
      aria-labelledby={titleId}
      data-testid={`${idPrefix}-help`}
      data-help-card=""
      className="grid min-w-0 grid-cols-[auto_1fr] gap-x-4 gap-y-3 rounded-2xl border border-l-[6px] border-[#B9CDBF] border-l-forest bg-[#F1F6F2] p-4 text-slate-900 md:p-5"
    >
      <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-forest text-lg font-extrabold leading-none text-white">?</span>
      <div className="grid min-w-0 gap-2.5">
        <h3 id={titleId} className="text-lg font-semibold leading-tight text-forest">{title}</h3>
        {paragraphs.map((text) => <p key={text} className={`${MEASURE} text-sm leading-relaxed`}>{text}</p>)}
        {listIntro === undefined ? null : <p className={`${MEASURE} text-sm font-semibold leading-relaxed`}>{listIntro}</p>}
        {bullets === undefined ? null : (
          <ul className={`${MEASURE} grid list-disc gap-1.5 pl-5 text-sm leading-relaxed`}>
            {bullets.map((text) => <li key={text}>{text}</li>)}
          </ul>
        )}
        {steps === undefined ? null : (
          <ol role="list" className={`${MEASURE} grid list-none gap-2 p-0`}>
            {steps.map((text, index) => (
              <li key={text} className="grid grid-cols-[2.25rem_1fr] items-start gap-3 text-sm leading-relaxed">
                <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full border-2 border-forest bg-white font-semibold text-forest">{index + 1}</span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        )}
        {children === undefined || children === null ? null : <div className="grid min-w-0 gap-1 text-sm">{children}</div>}
      </div>
    </aside>
  );
}
