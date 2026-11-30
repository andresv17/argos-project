/**
 * Cifras públicas en `/login` (015, Bloque G, T2095; REQ-PUB15-002; diseño de `/sati` §2.3): dos frases en texto corrido, sin tarjetas, iconos ni animación; sin `aria-live` ni foco.
 *
 * @implements REQ-PUB15-002, INV-PUB15-002
 */
import { formatCount, type PublicStats } from '../use-public-stats.ts';

export function PublicStatsBlock({ stats }: { readonly stats: PublicStats }): JSX.Element {
  return (
    <aside aria-label="Tipi en cifras" data-testid="public-stats" className="grid gap-1 border-t border-slate-200 pt-4 text-base text-text-primary lg:col-start-1 lg:row-start-2 lg:self-start">
      <p>
        <span className="font-display text-2xl font-extrabold tabular-nums text-primary">{formatCount(stats.owners)}</span> dueños confían en nosotros
      </p>
      <p>
        Llevamos <span className="font-display text-2xl font-extrabold tabular-nums text-primary">{formatCount(stats.pets)}</span> mascotas registradas
      </p>
    </aside>
  );
}
