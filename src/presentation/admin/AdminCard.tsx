/**
 * Tarjeta de /admin → Parámetros (Feature 017, Bloque J1, T2466; `AD-17-43`): `section` con `h3` propio y contenedor propio. Las tres tarjetas de la pantalla son hermanas (ninguna ancestro de otra) y no hay
 * un contenedor blanco común: el borde de cada una y el hueco entre ellas (`ADMIN_CARDS_GRID`) rompen el panel continuo.
 *
 * @implements REQ-ADM17-008, REQ-ADM17-010; SC-017-028
 */
import type { KeyboardEventHandler, ReactNode } from 'react';
import { AdminIcon, type AdminIconName } from './admin-icons.tsx';

/** Hueco entre tarjetas: 16 px y 24 px desde 1024 px. */
export const ADMIN_CARDS_GRID = 'grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6';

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

export function AdminCard({ titleId, title, testId, purpose, icon, onKeyDown, tone, children }: AdminCardProps): JSX.Element {
  return (
    <section aria-labelledby={titleId} data-testid={testId} onKeyDown={onKeyDown} className={`grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-2xl border border-border-strong ${tone === 'dark' ? 'bg-midnight text-white' : 'bg-white'} p-4 shadow-admin [overflow-wrap:anywhere] sm:p-6`}>
      <div className="flex items-start gap-3">
        {icon !== undefined ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracota/10">
            <AdminIcon name={icon} className="h-5 w-5 stroke-terracota" />
          </span>
        ) : null}
        <div className="grid min-w-0 gap-1">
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
