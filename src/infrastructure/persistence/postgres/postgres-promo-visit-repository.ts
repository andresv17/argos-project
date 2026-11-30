/**
 * Repositorio PostgreSQL de `promo_visits` (feature 015, Bloque G, T2093; migración 0042): `(src, day) -> count` por UPSERT atómico. Mismo contrato que SQLite y memoria.
 *
 * @implements REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001, NFR-015-002
 */
import type { PromoVisitRecord, PromoVisitRepositoryPort } from '../../../application/ports/promo-visit.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresPromoVisitRepository(client: PoolClientLike): PromoVisitRepositoryPort {
  return {
    async countPublicStats() {
      const owners = await client.query("SELECT COUNT(*) AS c FROM users WHERE account_status = 'ACTIVE'");
      const pets = await client.query("SELECT COUNT(*) AS c FROM pets WHERE owner_user_id IN (SELECT id FROM users WHERE account_status = 'ACTIVE')");
      return { owners: Number(owners.rows[0]?.['c'] ?? 0), pets: Number(pets.rows[0]?.['c'] ?? 0) };
    },
    async increment(src, day) {
      await client.query('INSERT INTO promo_visits (src, day, count) VALUES ($1, $2, 1) ON CONFLICT (src, day) DO UPDATE SET count = promo_visits.count + 1', [src, day]);
    },
    async listRange(from, to): Promise<PromoVisitRecord[]> {
      const { rows } = await client.query('SELECT src, day, count FROM promo_visits WHERE day >= $1 AND day <= $2 ORDER BY src, day', [from, to]);
      return rows.map((r: Record<string, unknown>) => ({ src: String(r['src']), day: String(r['day']), count: Number(r['count']) }));
    },
    async purgeBefore(cutoffDay) {
      const result = await client.query('DELETE FROM promo_visits WHERE day < $1', [cutoffDay]);
      return result.rowCount ?? 0;
    },
  };
}
