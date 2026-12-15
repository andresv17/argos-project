/**
 * 024, Bloque M (HUM de Neo): la migracion 0087 (SQLite) / 0083 (PostgreSQL) rellena `usage_daily_counters` con el historico existente por dia civil de Bogota (UTC-5),
 * sin doble conteo y de forma repetible. Paridad: ambas migraciones rellenan EXACTAMENTE las mismas metricas. INV-024-003: solo numeros.
 *
 * @implements REQ-EST24-001, REQ-EST24-005, INV-024-003
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';

const SQLITE = readFileSync(new URL('../../../src/infrastructure/persistence/sqlite/migrations/0087_usage_daily_backfill_024.sql', import.meta.url), 'utf8');
const PG = readFileSync(new URL('../../../src/infrastructure/persistence/postgres/migrations/0083_usage_daily_backfill_024.sql', import.meta.url), 'utf8');
const BACKFILLED = ['CARE_ACTIONS', 'EMAILS_NOTIFICATION', 'HOUSEHOLDS_CREATED', 'LINKS_CARE', 'LINKS_QR', 'LINKS_VET', 'LOGINS', 'PETS_CREATED', 'SCENES_GENERATED'];
const metricsOf = (sql: string): string[] => [...sql.matchAll(/^SELECT .*?, '([A-Z_]+)', count\(\*\)/gm)].map((m) => m[1]!).sort();

const opened: SqliteDatabase[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) if (db.open) db.close();
});
function fresh(): SqliteDatabase {
  const db = openSqliteDatabase(IN_MEMORY_DATABASE);
  opened.push(db);
  db.pragma('foreign_keys = OFF');
  db.exec('DELETE FROM usage_daily_counters');
  return db;
}
const totals = (db: SqliteDatabase): Array<{ day: string; metric: string; total: number }> =>
  db.prepare('SELECT day, metric, total FROM usage_daily_counters ORDER BY day, metric').all() as Array<{ day: string; metric: string; total: number }>;

describe('T4132b relleno historico de las estadisticas de uso [REQ-EST24-001, REQ-EST24-005]', () => {
  it('paridad: SQLite y PostgreSQL rellenan las mismas metricas, con ON CONFLICT DO NOTHING y sin identificadores de persona', () => {
    expect(metricsOf(SQLITE)).toEqual(BACKFILLED);
    expect(metricsOf(PG)).toEqual(BACKFILLED);
    for (const sql of [SQLITE, PG]) {
      expect(sql.match(/ON CONFLICT \(day, metric\) DO NOTHING/g)).toHaveLength(BACKFILLED.length);
      expect(sql.replace(/--.*$/gm, '')).not.toMatch(/\bemail\b|user_id|ip_hmac|token_hash/i);
    }
    expect(PG).toContain("AT TIME ZONE 'America/Bogota'");
    expect(SQLITE).toContain("'-5 hours'");
  });

  it('cuenta manadas, mascotas y sesiones existentes en el dia civil de Bogota de su fecha de creacion (23:30 Bogota = 04:30Z del dia siguiente)', () => {
    const db = fresh();
    const household = db.prepare("INSERT INTO households (id, owner_user_id, data) VALUES (?, 'u1', ?)");
    household.run('h1', JSON.stringify({ createdAt: '2026-11-05T04:30:00.000Z' })); // 2026-11-04 23:30 en Bogota
    household.run('h2', JSON.stringify({ createdAt: '2026-11-05T15:00:00.000Z' }));
    household.run('h3', JSON.stringify({ createdAt: '2026-11-05T16:00:00.000Z' }));
    const pet = db.prepare("INSERT INTO pets (id, owner_user_id, data) VALUES (?, 'u1', ?)");
    pet.run('p1', JSON.stringify({ createdAt: '2026-11-05T15:00:00.000Z' }));
    db.prepare("INSERT INTO sessions (token_hash, user_id, data, created_at) VALUES ('t1', 'u1', '{}', '2026-11-05T12:00:00.000Z'), ('t2', 'u1', '{}', NULL)").run();
    db.exec(SQLITE);
    expect(totals(db)).toEqual([
      { day: '2026-11-04', metric: 'HOUSEHOLDS_CREATED', total: 1 },
      { day: '2026-11-05', metric: 'HOUSEHOLDS_CREATED', total: 2 },
      { day: '2026-11-05', metric: 'LOGINS', total: 1 },
      { day: '2026-11-05', metric: 'PETS_CREATED', total: 1 },
    ]);
  });

  it('es repetible y respeta el conteo en vivo ya existente del mismo dia y metrica (sin doble conteo)', () => {
    const db = fresh();
    db.prepare("INSERT INTO households (id, owner_user_id, data) VALUES ('h1', 'u1', ?)").run(JSON.stringify({ createdAt: '2026-11-05T15:00:00.000Z' }));
    db.prepare("INSERT INTO usage_daily_counters (day, metric, total) VALUES ('2026-11-05', 'HOUSEHOLDS_CREATED', 7)").run();
    db.exec(SQLITE);
    db.exec(SQLITE);
    expect(totals(db)).toEqual([{ day: '2026-11-05', metric: 'HOUSEHOLDS_CREATED', total: 7 }]);
  });

  it('una base vacia no genera filas', () => {
    const db = fresh();
    db.exec(SQLITE);
    expect(totals(db)).toEqual([]);
  });
});
