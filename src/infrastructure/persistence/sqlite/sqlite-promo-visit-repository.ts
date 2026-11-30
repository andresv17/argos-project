/**
 * Repositorio SQLite de `promo_visits` (feature 015, Bloque G, T2093; migración 0046): `(src, day) -> count` por UPSERT atómico. Mismo contrato que PostgreSQL y memoria.
 *
 * @implements REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001, NFR-015-002
 */
import type { PromoVisitRecord, PromoVisitRepositoryPort } from '../../../application/ports/promo-visit.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function sqlitePromoVisitRepository(db: SqliteDatabase): PromoVisitRepositoryPort {
  const increment = db.prepare('INSERT INTO promo_visits (src, day, count) VALUES (?, ?, 1) ON CONFLICT (src, day) DO UPDATE SET count = count + 1');
  const range = db.prepare<[string, string], { src: string; day: string; count: number }>('SELECT src, day, count FROM promo_visits WHERE day >= ? AND day <= ? ORDER BY src, day');
  const purge = db.prepare('DELETE FROM promo_visits WHERE day < ?');
  const owners = db.prepare<[], { c: number }>("SELECT COUNT(*) AS c FROM users WHERE account_status = 'ACTIVE'");
  const pets = db.prepare<[], { c: number }>("SELECT COUNT(*) AS c FROM pets WHERE owner_user_id IN (SELECT id FROM users WHERE account_status = 'ACTIVE')");
  return {
    async countPublicStats() {
      return { owners: Number(owners.get()?.c ?? 0), pets: Number(pets.get()?.c ?? 0) };
    },
    async increment(src, day) {
      increment.run(src, day);
    },
    async listRange(from, to): Promise<PromoVisitRecord[]> {
      return range.all(from, to).map((r) => ({ src: r.src, day: r.day, count: Number(r.count) }));
    },
    async purgeBefore(cutoffDay) {
      return Number(purge.run(cutoffDay).changes);
    },
  };
}
