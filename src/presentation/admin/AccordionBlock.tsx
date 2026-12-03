/**
 * Bloque de acordeón compartido de /admin (Feature 017, Bloque J1, T2466; `AD-17-43`). Patrón WAI-ARIA de botón de encabezado (acta `/sati` T2440 §1.2 y Bloque J §2.2): el botón nombra el bloque,
 * el resumen (y «Cambios sin guardar») van por `aria-describedby`. El panel se monta siempre y se oculta con `hidden` para conservar borradores, vista previa y foco lógico al plegar.
 * Con `locked` (una confirmación en línea abierta dentro del bloque) el botón queda `aria-disabled` y no pliega, para no esconder una acción destructiva a medias.
 *
 * @implements REQ-ADM17-008, REQ-ADM17-009, REQ-ADM17-010, REQ-ADM17-011, EDGE-017-032; SC-017-028
 */
import type { ReactNode } from 'react';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export interface AccordionBlockProps {
  /** Prefijo de los ids (`{idBase}-btn`, `-title`, `-summary`, `-unsaved`, `-panel`). */
  readonly idBase: string;
  readonly title: string;
  readonly summary: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  /** Descripción corta al inicio del panel (opcional). */
  readonly description?: string | undefined;
  readonly unsaved?: boolean | undefined;
  readonly unsavedText?: string | undefined;
  /** Una confirmación en línea está abierta dentro: el botón no pliega. */
  readonly locked?: boolean | undefined;
  readonly children?: ReactNode;
}

export function AccordionBlock({ idBase, title, summary, open, onToggle, description, unsaved = false, unsavedText = '', locked = false, children }: AccordionBlockProps): JSX.Element {
  const described = unsaved ? `${idBase}-summary ${idBase}-unsaved` : `${idBase}-summary`;
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white [overflow-wrap:anywhere]">
      <h4 className="m-0">
        <button
          type="button"
          id={`${idBase}-btn`}
          aria-expanded={open ? 'true' : 'false'}
          aria-controls={`${idBase}-panel`}
          aria-describedby={described}
          aria-disabled={locked ? 'true' : undefined}
          onClick={locked ? undefined : onToggle}
          className={`flex min-h-14 w-full items-start justify-between gap-3 rounded-2xl p-5 text-left hover:bg-slate-50 ${FOCUS_RING}`}
        >
          <span className="grid min-w-0 gap-1">
            <span id={`${idBase}-title`} className="break-words text-base font-semibold text-text-primary">{title}</span>
            <span id={`${idBase}-summary`} className="break-words text-sm font-normal text-text-primary">{summary}</span>
            {unsaved ? <span id={`${idBase}-unsaved`} className="break-words text-sm font-medium text-text-primary">{unsavedText}</span> : null}
          </span>
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`mt-1 h-5 w-5 shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`}>
              <path d="m6 9 6 6 6-6" />
            </svg>
        </button>
      </h4>
      <div id={`${idBase}-panel`} role="region" aria-labelledby={`${idBase}-title`} hidden={!open} className={`${open ? 'grid' : 'hidden'} min-w-0 gap-3 px-5 pb-5`}>
        {description !== undefined ? <p className="text-sm text-text-muted">{description}</p> : null}
        {children}
      </div>
    </section>
  );
}
