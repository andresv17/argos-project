/**
 * Tarjetas «botón de Tipis» (020, F6; acta v2 de sati): todos los Tipis de la persona, propios primero y luego aquellos a los que se unió; cada una con «Abrir» hacia el detalle actual del Tipi
 * (`/households?tipi=<id>`). Mismo vidrio que el resto de la página.
 *
 * @implements REQ-MAS19-001
 */
import { Link } from 'react-router-dom';
import { GLASS_CARD } from './PortalHero.tsx';
import { Icon } from './icons.tsx';
import { HOUSEHOLD_ROLE_LABEL, TIPIS_TAB_LABEL, tipiCardOrder, type HouseholdView } from '../view-model.ts';

export function TipiCards({ households }: { readonly households: readonly HouseholdView[] }): JSX.Element {
  return (
    <div className="grid min-w-0 gap-4">
      <h2 className="sr-only">{TIPIS_TAB_LABEL}</h2>
      <ul className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tipiCardOrder(households).map((view) => {
          const count = view.members.filter((m) => m.membership.status === 'ACTIVE').length;
          return (
            <li key={view.household.id} data-tipi-card={view.household.id} className={`${GLASS_CARD} grid min-w-0 gap-3 rounded-hero p-5 sm:p-8`}>
              <div className="flex min-w-0 items-center gap-4">
                <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-midnight/5 bg-white text-forest shadow-inner">
                  <Icon name="home-smile" className="h-8 w-8" />
                </span>
                <div className="grid min-w-0 gap-1">
                  <h3 className="min-w-0 break-words font-display text-2xl tracking-tight text-midnight sm:text-3xl">{view.household.name}</h3>
                  <p className="text-xs tracking-tight text-midnight/70">{count === 1 ? '1 miembro activo' : `${count} miembros activos`}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="rounded-full bg-midnight/5 px-3 py-1 text-xs font-semibold text-midnight">
                  {`tu rol: ${HOUSEHOLD_ROLE_LABEL[view.myRole]}${view.isHouseholdOwner ? ' (Propietario)' : ''}`}
                </span>
                <Link
                  to={`/households?tipi=${encodeURIComponent(view.household.id)}`}
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-midnight px-6 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
                >
                  Abrir
                  <span className="sr-only">{` ${view.household.name}`}</span>
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
