/**
 * Tarjeta de /admin → Parámetros (Feature 017, Bloque J1, T2466; `AD-17-43`): `section` con `h3` propio y contenedor propio. Las tres tarjetas de la pantalla son hermanas (ninguna ancestro de otra) y no hay
 * un contenedor blanco común: el borde de cada una y el hueco entre ellas (`ADMIN_CARDS_GRID`) rompen el panel continuo.
 *
 * @implements REQ-ADM17-008, REQ-ADM17-010; SC-017-028
 */
import type { KeyboardEventHandler, ReactNode } from 'react';

/** Hueco entre tarjetas: 16 px y 24 px desde 1024 px. */
export const ADMIN_CARDS_GRID = 'grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6';

export interface AdminCardProps {
  /** Id del `h3` (la sección se nombra por él). */
  readonly titleId: string;
  readonly title: string;
  readonly testId?: string | undefined;
  readonly purpose?: string | undefined;
  readonly onKeyDown?: KeyboardEventHandler<HTMLElement> | undefined;
  readonly children?: ReactNode;
}

export function AdminCard({ titleId, title, testId, purpose, onKeyDown, children }: AdminCardProps): JSX.Element {
  return (
    <section aria-labelledby={titleId} data-testid={testId} onKeyDown={onKeyDown} className="grid min-w-0 gap-4 rounded-2xl border border-border-strong bg-white p-4 shadow-admin [overflow-wrap:anywhere] sm:p-6">
      <div className="grid gap-1">
        <h3 id={titleId} tabIndex={-1} className="break-words text-lg font-semibold text-text-primary focus:outline-none">
          {title}
        </h3>
        {purpose !== undefined ? <p className="text-sm text-text-muted">{purpose}</p> : null}
      </div>
      {children}
    </section>
  );
}
