/**
 * Repositorio en memoria de `promo_visits` (feature 015, Bloque G, T2093): mismas reglas observables que SQLite y PostgreSQL (clave `(src, day)`, contador incremental, retención por `day`).
 *
 * @implements REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001
 */
import type { PromoVisitRecord, PromoVisitRepositoryPort } from '../../../application/ports/promo-visit.port.ts';

export interface PromoMemoryState {
  /** Contador agregado de visitas por fuente y día (015, Bloque G); opcional: ausente = vacío. */
  promoVisits?: PromoVisitRecord[] | undefined;
  /** Cuentas y mascotas del estado en memoria (solo lectura, para las métricas públicas). */
  users: readonly { readonly id: string; readonly accountStatus?: string | undefined }[];
  pets: readonly { readonly ownerUserId: string }[];
}

export function memoryPromoVisitRepository(state: PromoMemoryState): PromoVisitRepositoryPort {
  const rows = (): PromoVisitRecord[] => (state.promoVisits ??= []);
  return {
    async countPublicStats() {
      const active = new Set(state.users.filter((u) => (u.accountStatus ?? 'ACTIVE') === 'ACTIVE').map((u) => u.id));
      return { owners: active.size, pets: state.pets.filter((p) => active.has(p.ownerUserId)).length };
    },
    async increment(src, day) {
      const found = rows().find((r) => r.src === src && r.day === day);
      state.promoVisits = found === undefined ? [...rows(), { src, day, count: 1 }] : rows().map((r) => (r === found ? { ...r, count: r.count + 1 } : r));
    },
    async listRange(from, to) {
      return rows()
        .filter((r) => r.day >= from && r.day <= to)
        .map((r) => ({ ...r }))
        .sort((a, b) => (a.src < b.src ? -1 : a.src > b.src ? 1 : a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
    },
    async purgeBefore(cutoffDay) {
      const before = rows().length;
      state.promoVisits = rows().filter((r) => r.day >= cutoffDay);
      return before - state.promoVisits.length;
    },
  };
}
