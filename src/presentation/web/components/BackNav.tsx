/**
 * «Volver» con posición y forma únicas (Feature 019, REQ-VIS19-005, AD-19-07; ui_blueprint v3.0 V8): píldora con flecha a la izquierda, siempre como PRIMER elemento del contenido
 * (arriba a la izquierda, bajo la barra). «Fijo» significa posición constante, no `position: fixed`. El texto y el destino los pone quien lo usa (textos reales: «Volver», «Volver a Tipi»…);
 * la flecha es decorativa (`aria-hidden`), así que el nombre accesible no cambia.
 *
 * @implements REQ-VIS19-005, EDGE-019-004
 */
import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router-dom';

export const BACK_NAV_CLASS =
  'print-hide inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-hairline bg-white/70 px-4 text-sm font-semibold text-primary shadow-sm hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

function BackArrow(): JSX.Element {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

/** «Volver» que navega a una ruta (mismo destino que tenía el enlace). */
export function BackLink({ to, children }: { readonly to: string; readonly children: ReactNode }): JSX.Element {
  return (
    <Link to={to} className={BACK_NAV_CLASS}>
      <BackArrow />
      {children}
    </Link>
  );
}

/** «Volver» que ejecuta una acción (historial, paso anterior de un flujo). */
export function BackButton({ onClick, children, id, buttonRef }: { readonly onClick: () => void; readonly children: ReactNode; readonly id?: string; readonly buttonRef?: Ref<HTMLButtonElement> }): JSX.Element {
  return (
    <button type="button" onClick={onClick} {...(id === undefined ? {} : { id })} {...(buttonRef === undefined ? {} : { ref: buttonRef })} className={BACK_NAV_CLASS}>
      <BackArrow />
      {children}
    </button>
  );
}
