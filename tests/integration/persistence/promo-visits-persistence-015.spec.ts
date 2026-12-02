import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { purgePromoVisits } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { FixedClockAdapter } from '../../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { sqlitePromoVisitRepository } from '../../../src/infrastructure/persistence/sqlite/sqlite-promo-visit-repository.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';

/**
 * T2091 (Feature 015, Bloque G, GH #111; PRUEBAS ROJAS hasta T2093; `/keymaker`): migraciones SQLite 0046 y PostgreSQL 0042 de `promo_visits(src, day, count)` (data-model Bloque G): solo tres columnas, clave
 * `(src, day)`, `day` en `YYYY-MM-DD`, `count >= 0`, `src` de 1..24; sin IP, agente, cookie ni referencia (INV-PUB15-001); paridad entre motores.
 *
 * @implements REQ-PUB15-003, INV-PUB15-001, NFR-015-002, NFR-015-004
 * Cubre SC-015-050
 */
const dirOf = (engine: string): string => fileURLToPath(new URL(`../../../src/infrastructure/persistence/${engine}/migrations/`, import.meta.url)) + '/';
/** Contenido sin comentarios `--` (los comentarios documentan lo que la tabla NO guarda). */
const code = (path: string): string => readFileSync(path, 'utf8').split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
const list = (engine: string): string[] => readdirSync(dirOf(engine)).filter((f) => f.endsWith('.sql')).sort();

describe('T2091 migraciones de promo_visits (REQ-PUB15-003, NFR-015-002)', () => {
  it('[NFR-015-002] SQLite 0046 y PostgreSQL 0042 son las siguientes a 0045 y 0041', () => {
    expect(list('sqlite').filter((f) => f.startsWith('0046_'))).toHaveLength(1);
    expect(list('postgres').filter((f) => f.startsWith('0042_'))).toHaveLength(1);
    // 017 deuda cero: sin anclar a la posicion desde el final (la cadena crece); la 0046/0042 sigue a la 0045/0041 y precede a la 0047/0043
    expect(list('sqlite').findIndex((f) => f.startsWith('0046_'))).toBe(list('sqlite').findIndex((f) => f.startsWith('0045_')) + 1);
    expect(list('postgres').findIndex((f) => f.startsWith('0042_'))).toBe(list('postgres').findIndex((f) => f.startsWith('0041_')) + 1);
  });

  it('[INV-PUB15-001] la tabla tiene exactamente (src, day, count), PK (src, day) y los CHECK del modelo', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const columns = db.prepare("SELECT name, type, \"notnull\" AS nn, pk FROM pragma_table_info('promo_visits') ORDER BY cid").all() as Array<{ name: string; type: string; nn: number; pk: number }>;
    expect(columns.map((c) => c.name)).toEqual(['src', 'day', 'count']);
    expect(columns.every((c) => c.nn === 1)).toBe(true);
    expect(columns.filter((c) => c.pk > 0).map((c) => c.name).sort()).toEqual(['day', 'src']);
    db.prepare('INSERT INTO promo_visits (src, day, count) VALUES (?, ?, ?)').run('instagram', '2026-11-26', 1);
    for (const bad of [['', '2026-11-26', 1], ['x'.repeat(25), '2026-11-26', 1], ['a', '26-11-2026', 1], ['a', '2026-11-26', -1]] as const) {
      expect(() => db.prepare('INSERT INTO promo_visits (src, day, count) VALUES (?, ?, ?)').run(...bad), JSON.stringify(bad)).toThrow(/CHECK constraint failed/);
    }
    expect(() => db.prepare('INSERT INTO promo_visits (src, day, count) VALUES (?, ?, ?)').run('instagram', '2026-11-26', 2)).toThrow(/UNIQUE constraint failed/);
    db.close();
  });

  it('[NFR-015-002] la migración de PostgreSQL declara la misma tabla (columnas, PK y CHECK) y el UPSERT incremental es posible', () => {
    const file = list('postgres').find((f) => f.startsWith('0042_'))!;
    const sql = code(`${dirOf('postgres')}${file}`);
    expect(sql).toMatch(/CREATE TABLE promo_visits/i);
    expect(sql).toMatch(/PRIMARY KEY\s*\(src, day\)/i);
    expect(sql).toMatch(/count\s+INTEGER\s+NOT NULL/i);
    expect(sql).toMatch(/CHECK/i);
    expect(sql).not.toMatch(/\b(ip|user_agent|referer|cookie)\b/i);
  });

  it('[INV-CFG9-003] las claves del catálogo no se siembran: ninguna migración inserta public.stats_threshold ni public.promo_sources', () => {
    for (const engine of ['sqlite', 'postgres']) {
      for (const file of list(engine)) expect(code(`${dirOf(engine)}${file}`), `${engine}/${file}`).not.toMatch(/public\.stats_threshold|public\.promo_sources/);
    }
  });
});

describe('T2093 contador y purga de 400 días (VR-3, REQ-PUB15-004)', () => {
  it('[REQ-PUB15-003] increment es un UPSERT atómico por (src, day) y listRange devuelve el rango ordenado', async () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const repo = sqlitePromoVisitRepository(db);
    await repo.increment('instagram', '2026-11-25');
    await repo.increment('instagram', '2026-11-25');
    await repo.increment('OTRAS', '2026-11-26');
    expect(await repo.listRange('2026-11-25', '2026-11-26')).toEqual([
      { src: 'OTRAS', day: '2026-11-26', count: 1 },
      { src: 'instagram', day: '2026-11-25', count: 2 },
    ]);
    expect(await repo.listRange('2026-11-27', '2026-11-30')).toEqual([]);
    db.close();
  });

  it('[VR-3][NFR-015-004] la purga diaria borra day < hoy_Bogotá − 400 (se conserva hoy − 400) con el día civil de Bogotá', async () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const repo = sqlitePromoVisitRepository(db);
    // 2026-11-26 − 400 días = 2025-10-22.
    for (const day of ['2025-10-20', '2025-10-21', '2025-10-22', '2025-10-23', '2026-11-26']) await repo.increment('instagram', day);
    const clock = new FixedClockAdapter('2026-11-26', '2026-11-26T15:00:00.000Z');
    expect(await purgePromoVisits({ uow: new SqliteUnitOfWork(db), clock })).toBe(2);
    expect((await repo.listRange('2000-01-01', '2100-01-01')).map((r) => r.day)).toEqual(['2025-10-22', '2025-10-23', '2026-11-26']);
    expect(await purgePromoVisits({ uow: new SqliteUnitOfWork(db), clock })).toBe(0);
    db.close();
  });
});
