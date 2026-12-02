/**
 * Cifras públicas en `/login` (015, Bloque G, T2095; REQ-PUB15-002; diseño de `/sati` §2.3): dos frases en texto corrido, sin tarjetas, iconos ni animación; sin `aria-live` ni foco.
 *
 * 019 (Q19-03 = 1, REQ-ACC19-001): solo se reubica y estiliza (mitad oscura de `AuthLayout`, texto white/70 y cifras en lima); la lógica y el umbral +50 no cambian.
 *
 * @implements REQ-PUB15-002, INV-PUB15-002, REQ-ACC19-001
 */
import { formatCount, type PublicStats } from '../use-public-stats.ts';

export function PublicStatsBlock({ stats }: { readonly stats: PublicStats }): JSX.Element {
  return (
    <aside aria-label="Tipi en cifras" data-testid="public-stats" className="grid gap-1 border-t border-white/20 pt-4 text-base text-white/70">
      <p>
        <span className="font-display text-2xl font-extrabold tabular-nums text-lime">{formatCount(stats.owners)}</span> dueños confían en nosotros
      </p>
      <p>
        Llevamos <span className="font-display text-2xl font-extrabold tabular-nums text-lime">{formatCount(stats.pets)}</span> mascotas registradas
      </p>
    </aside>
  );
}
