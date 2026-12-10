/**
 * Tarjeta de /admin → Parámetros (Feature 017, Bloque J1, T2466; `AD-17-43`): `section` con `h3` propio y contenedor propio. Las tres tarjetas de la pantalla son hermanas (ninguna ancestro de otra) y no hay
 * un contenedor blanco común: el borde de cada una y el hueco entre ellas (`ADMIN_CARDS_GRID`) rompen el panel continuo.
 *
 * @implements REQ-ADM17-008, REQ-ADM17-010; SC-017-028
 */
import { createContext, useContext, type KeyboardEventHandler, type ReactNode } from 'react';
import { AdminIcon, type AdminIconName } from './admin-icons.tsx';

/** Hueco entre tarjetas: 16 px y 24 px desde 1024 px. */
export const ADMIN_CARDS_GRID = 'grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6';

/**
 * Estado de las tarjetas CONTRAÍBLES de `/admin → Parámetros` (023, T3618, REQ-ADM23-009): quien lo provee (ParametersPanel) decide si cada tarjeta esta abierta; sin proveedor la tarjeta no se contrae (como antes).
 * `embedded` pinta la tarjeta como bloque dentro de otra (la tarjeta «Escena» reune los limites y el texto base sin tarjetas anidadas).
 */
export interface CardLayout {
  readonly isOpen: (id: string) => boolean;
  readonly toggle: (id: string) => void;
}
export const CardLayoutContext = createContext<CardLayout | null>(null);
export const CardEmbeddedContext = createContext<boolean>(false);

export interface AdminCardProps {
  /** Id del `h3` (la sección se nombra por él). */
  readonly titleId: string;
  readonly title: string;
  readonly testId?: string | undefined;
  readonly purpose?: string | undefined;
  /** Icono decorativo en caja terracota suave (draft 13). */
  readonly icon?: AdminIconName | undefined;
  readonly onKeyDown?: KeyboardEventHandler<HTMLElement> | undefined;
  /** `dark`: tarjeta midnight con texto claro (bloque «Texto base», draft 13). */
  readonly tone?: 'dark' | undefined;
  readonly children?: ReactNode;
}

const CHEVRON = (open: boolean): JSX.Element => (
  <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`h-5 w-5 shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export function AdminCard({ titleId, title, testId, purpose, icon, onKeyDown, tone, children }: AdminCardProps): JSX.Element {
  const layout = useContext(CardLayoutContext);
  const embedded = useContext(CardEmbeddedContext);
  if (embedded) {
    return (
      <div data-testid={testId} onKeyDown={onKeyDown} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 [overflow-wrap:anywhere]">
        <h4 id={titleId} tabIndex={-1} className="font-display text-xl text-midnight focus:outline-none">
          {title}
        </h4>
        {purpose !== undefined ? <p className="text-sm text-text-muted">{purpose}</p> : null}
        {children}
      </div>
    );
  }
  const open = layout === null ? true : layout.isOpen(titleId);
  const panelId = `${titleId}-panel`;
  if (layout !== null) {
    // Tarjeta contraíble del prototipo aprobado (T3618): sin icono ni descripción, título Tipi Display en el botón de ancho completo, rounded-3xl y filas planas dentro.
    return (
      <section aria-labelledby={titleId} data-testid={testId} onKeyDown={onKeyDown} className="grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-3xl border border-slate-200 bg-white p-5 shadow-admin [overflow-wrap:anywhere] sm:p-8">
        <h3 id={titleId} className="[overflow-wrap:anywhere] font-display text-2xl leading-tight text-midnight">
          <button type="button" aria-expanded={open ? 'true' : 'false'} aria-controls={panelId} onClick={() => layout.toggle(titleId)} className="-mx-3 -my-2 flex min-h-12 w-[calc(100%+1.5rem)] items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
            <span>{title}</span>
            {CHEVRON(open)}
          </button>
        </h3>
        <div id={panelId} hidden={!open} className={`${open ? 'grid' : 'hidden'} mt-4 min-w-0 grid-cols-[minmax(0,1fr)] gap-0`}>
          {children}
        </div>
      </section>
    );
  }
  return (
    <section aria-labelledby={titleId} data-testid={testId} onKeyDown={onKeyDown} className={`grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-2xl border border-border-strong ${tone === 'dark' ? 'bg-midnight text-white' : 'bg-white'} p-4 shadow-admin [overflow-wrap:anywhere] sm:p-6`}>
      <div className="flex items-start gap-3">
        {icon !== undefined ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracota/10">
            <AdminIcon name={icon} className="h-5 w-5 stroke-terracota" />
          </span>
        ) : null}
        <div className="grid min-w-0 flex-1 gap-1">
          <h3 id={titleId} tabIndex={-1} className={`[overflow-wrap:anywhere] font-display text-2xl focus:outline-none ${tone === 'dark' ? 'text-white' : 'text-midnight'}`}>
            {title}
          </h3>
          {purpose !== undefined ? <p className={`text-sm ${tone === 'dark' ? 'text-white/70' : 'text-text-muted'}`}>{purpose}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}
