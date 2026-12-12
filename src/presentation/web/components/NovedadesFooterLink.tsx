/**
 * Enlace discreto «Novedades» del pie del portal (023, Bloque J, T3714; REQ-NOV23-003; prototipo `claude/prototipos-023-novedades/`). Lleva a `/novedades`. Si hay una version MENOR o MAYOR que el visitante aun no vio,
 * muestra un punto y el texto «Nuevo» (nunca solo color) y un aviso solo para lectores de pantalla; un parche no lo enciende y se apaga al abrir `/novedades` (`novedades-seen.ts`).
 * Vive aparte de `LegalFooter` para que este siga siendo un componente puro (sin hooks).
 *
 * @implements REQ-NOV23-003
 */
import { Link } from 'react-router-dom';
import { LATEST_NOVEDAD_VERSION } from '../../../domain/novedades/novedades-content.ts';
import { useNovedadesIndicator } from '../novedades-seen.ts';

export const NOVEDADES_FOOTER_CLASS =
  'inline-flex min-h-12 items-center text-sm text-text-muted underline underline-offset-4 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

/** Marcado del enlace (puro, para probar los dos estados sin efectos). */
export function NovedadesFooterLinkView({ isNew }: { readonly isNew: boolean }): JSX.Element {
  return (
    <nav aria-label="Novedades">
      <Link to="/novedades" className={NOVEDADES_FOOTER_CLASS} data-testid="novedades-footer-link">
        {isNew ? <span aria-hidden="true" data-testid="novedades-dot" className="mr-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-amber-700" /> : null}
        Novedades
        {isNew ? (
          <>
            <span className="sr-only">: hay una versión nueva</span>
            <span aria-hidden="true" data-testid="novedades-new" className="ml-1.5 font-semibold text-amber-800 no-underline">
              · Nuevo
            </span>
          </>
        ) : null}
      </Link>
    </nav>
  );
}

export function NovedadesFooterLink({ latest = LATEST_NOVEDAD_VERSION }: { readonly latest?: string | null }): JSX.Element {
  return <NovedadesFooterLinkView isNew={useNovedadesIndicator(latest)} />;
}
