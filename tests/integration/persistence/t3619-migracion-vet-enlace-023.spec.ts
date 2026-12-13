/**
 * T3619 (023, Bloque D, #165): SQLite `0065_vet_link_total_023.sql` y PostgreSQL `0061_vet_link_total_023.sql`. (1) `share_link_ai_usage`: contador de vida del enlace del veterinario, con `ON DELETE CASCADE`
 * a `share_links`. (2) `ai.global_daily_cap` se migra a `ai.global_quota_max` y la clave vieja se retira; sin valor guardado no se crea fila; un valor ya escrito en la clave nueva no se pisa.
 *
 * @implements REQ-ADM23-011, REQ-ADM23-012
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_MIGRATIONS_DIR, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { sqliteAiUsageRepository } from '../../../src/infrastructure/persistence/sqlite/sqlite-ai-repositories.ts';

const PG_FILE = new URL('../../../src/infrastructure/persistence/postgres/migrations/0061_vet_link_total_023.sql', import.meta.url);
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function legacyDir(before: string): string {
  const cache = join(process.cwd(), 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, 'argos-t3619-'));
  dirs.push(dir);
  const upTo = join(dir, 'previas');
  mkdirSync(upTo);
  for (const name of readdirSync(DEFAULT_MIGRATIONS_DIR).filter((n) => n < before)) writeFileSync(join(upTo, name), readFileSync(join(DEFAULT_MIGRATIONS_DIR, name), 'utf8'));
  return upTo;
}
const T = '2026-12-10T10:00:00.000Z';
const put = (db: ReturnType<typeof openSqliteDatabase>, key: string, value: string): void => void db.prepare('INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, ?, ?)').run(key, value, 'prueba', T);
const keys = (db: ReturnType<typeof openSqliteDatabase>): Array<{ key: string; value: string }> => db.prepare("SELECT key, value FROM platform_parameters WHERE key LIKE 'ai.global%' ORDER BY key").all() as Array<{ key: string; value: string }>;

describe('T3619 SQLite 0065_vet_link_total_023', () => {
  it('[REQ-ADM23-011] el valor vigente de ai.global_daily_cap pasa a ai.global_quota_max y la clave vieja se retira', () => {
    const upTo = legacyDir('0065');
    const path = join(upTo, '..', 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: upTo });
    put(legacy, 'ai.global_daily_cap', '321');
    legacy.close();
    const db = openSqliteDatabase(path);
    expect(keys(db)).toEqual([{ key: 'ai.global_quota_max', value: '321' }]);
    db.close();
  });

  it('[REQ-ADM23-011] sin valor guardado no se crea fila (rige el defecto 150) y un valor ya escrito en la clave nueva no se pisa', () => {
    const none = legacyDir('0065');
    const a = openSqliteDatabase(join(none, '..', 'a.sqlite'), { migrationsDir: none });
    a.close();
    expect(keys(openSqliteDatabase(join(none, '..', 'a.sqlite')))).toEqual([]);
    const both = legacyDir('0065');
    const b = openSqliteDatabase(join(both, '..', 'b.sqlite'), { migrationsDir: both });
    put(b, 'ai.global_daily_cap', '321');
    put(b, 'ai.global_quota_max', '77');
    b.close();
    expect(keys(openSqliteDatabase(join(both, '..', 'b.sqlite')))).toEqual([{ key: 'ai.global_quota_max', value: '77' }]);
  });

  it('[REQ-ADM23-012] share_link_ai_usage cuenta con tope atomico y cae con el enlace (ON DELETE CASCADE)', async () => {
    const db = openSqliteDatabase(':memory:');
    db.prepare('INSERT INTO users (id, username, password_hash, data) VALUES (?, ?, ?, ?)').run('u1', 'ana', 'h', JSON.stringify({ id: 'u1', username: 'ana', displayName: 'A', createdAt: T }));
    db.prepare('INSERT INTO households (id, owner_user_id, data) VALUES (?, ?, ?)').run('h1', 'u1', JSON.stringify({ id: 'h1', ownerUserId: 'u1' }));
    db.prepare("INSERT INTO share_links (id, token_hash, scope, household_id, created_by_user_id, created_at, expires_in_days, expires_at, idempotency_key) VALUES ('l1', ?, 'HOUSEHOLD', 'h1', 'u1', ?, 7, '2026-12-17T10:00:00.000Z', 'k1')").run('a'.repeat(64), T);
    const usage = sqliteAiUsageRepository(db);
    expect([await usage.consumeLinkTotal('l1', 2), await usage.consumeLinkTotal('l1', 2), await usage.consumeLinkTotal('l1', 2)]).toEqual([true, true, false]);
    expect(await usage.usedLinkTotal('l1')).toBe(2);
    await usage.releaseLinkTotal('l1');
    expect(await usage.usedLinkTotal('l1')).toBe(1);
    db.prepare("DELETE FROM share_links WHERE id = 'l1'").run();
    expect(await usage.usedLinkTotal('l1')).toBe(0);
    db.close();
  });
});

describe('T3619 PostgreSQL 0061_vet_link_total_023', () => {
  const sql = readFileSync(PG_FILE, 'utf8').replace(/^--.*$/gm, '');
  it('[REQ-ADM23-012] crea solo share_link_ai_usage con FK en cascada y migra la clave sin tocar otras tablas', () => {
    expect(sql.match(/\bCREATE TABLE\b/g)).toHaveLength(1);
    expect(sql).toMatch(/link_id TEXT PRIMARY KEY REFERENCES share_links \(id\) ON DELETE CASCADE/);
    expect(sql).toMatch(/'ai\.global_quota_max'[\s\S]*WHERE key = 'ai\.global_daily_cap'[\s\S]*ON CONFLICT \(key\) DO NOTHING/);
    expect(sql).toMatch(/DELETE FROM platform_parameters WHERE key = 'ai\.global_daily_cap'/);
    expect(sql).not.toMatch(/\bBEGIN\b|\bCOMMIT\b|\bDROP\b|\bALTER\b/i);
  });
});
