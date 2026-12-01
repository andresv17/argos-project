import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';

/**
 * T2220 (Feature 016, Bloque B, GH #95; PRUEBAS ROJAS hasta T2222; `/keymaker`): UNA migración por motor (Q16-15 = A) y PARIDAD de migraciones SQLite 0047 <-> PostgreSQL 0043 (`/mifune` P2, `/rama` H-16-05):
 * mismas columnas, mismos `CHECK`, mismas claves foráneas y mismos índices; aditivas (sin DROP, UPDATE ni ALTER de tablas ajenas); sin `CHECK IN` del catálogo de `type` (`/mifune` P5); sin 0048 ni 0044.
 *
 * @implements REQ-NOT16-001, REQ-NOT16-002, NFR-016-002, NFR-016-004
 * Cubre SC-016-003, SC-016-025
 */
const dirOf = (engine: string): string => `${fileURLToPath(new URL(`../../../src/infrastructure/persistence/${engine}/migrations/`, import.meta.url))}/`;
const list = (engine: string): string[] => readdirSync(dirOf(engine)).filter((f) => f.endsWith('.sql')).sort();
/** SQL sin comentarios `--` (los comentarios documentan lo que la tabla NO guarda). */
const code = (engine: string, file: string): string => readFileSync(`${dirOf(engine)}${file}`, 'utf8').split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
const sqliteFile = '0047_notifications_016.sql';
const postgresFile = '0043_notifications_016.sql';
const squash = (text: string): string => text.replace(/\s+/g, ' ').replace(/\s*([(),])\s*/g, '$1').trim().toLowerCase();

/** Expresiones `CHECK (...)` con paréntesis balanceados de una sentencia `CREATE TABLE name (...)`. */
function checksOf(sql: string, table: string): string[] {
  const start = sql.search(new RegExp(`CREATE TABLE ${table}\\s*\\(`, 'i'));
  if (start < 0) return [];
  const body = sql.slice(start);
  const out: string[] = [];
  const re = /CHECK\s*\(/gi;
  let m: RegExpExecArray | null;
  const end = body.indexOf('\n)');
  while ((m = re.exec(body)) !== null && (end < 0 || m.index < end)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const from = i;
    while (i < body.length && depth > 0) {
      if (body[i] === '(') depth += 1;
      if (body[i] === ')') depth -= 1;
      i += 1;
    }
    out.push(squash(body.slice(from, i - 1)));
  }
  return out.sort();
}
const indexesOf = (sql: string): string[] =>
  [...sql.matchAll(/CREATE (?:UNIQUE )?INDEX (\w+) ON (\w+)\s*\(([^)]*)\)([^;]*);/gi)].map((m) => squash(`${m[1]} on ${m[2]} (${m[3]})${m[4] ?? ''}`)).sort();

describe('T2220 migraciones de notificaciones (Q16-15 = A: una por motor)', () => {
  it('[NFR-016-002] SQLite 0047 y PostgreSQL 0043 son las siguientes a 0046 y 0042; 0047 y 0043 son unicas', () => {
    expect(list('sqlite').filter((f) => f.startsWith('0047_'))).toEqual([sqliteFile]);
    expect(list('postgres').filter((f) => f.startsWith('0043_'))).toEqual([postgresFile]);
    expect(list('sqlite').indexOf(sqliteFile)).toBeGreaterThan(list('sqlite').findIndex((f) => f.startsWith('0046_'))); // 017 deuda cero: la 0047 sigue a la 0046 (posteriores 0048+ de 017 permitidas)
    expect(list('postgres').indexOf(postgresFile)).toBeGreaterThan(list('postgres').findIndex((f) => f.startsWith('0042_')));
  });

  it('[REQ-NOT16-001][Q16-15] cada motor crea notifications Y notification_preferences en la MISMA migración', () => {
    for (const [engine, file] of [['sqlite', sqliteFile], ['postgres', postgresFile]] as const) {
      const sql = code(engine, file);
      expect(sql, engine).toMatch(/CREATE TABLE notifications\s*\(/i);
      expect(sql, engine).toMatch(/CREATE TABLE notification_preferences\s*\(/i);
    }
  });

  it('[NFR-016-002] aditivas: sin DROP, UPDATE, DELETE, INSERT ni ALTER de tablas existentes, y sin reconstrucción de tablas', () => {
    for (const [engine, file] of [['sqlite', sqliteFile], ['postgres', postgresFile]] as const) {
      const sql = code(engine, file).replace(/ON (?:DELETE|UPDATE) (?:CASCADE|SET NULL)/gi, '');
      expect(sql, engine).not.toMatch(/\b(DROP|UPDATE|DELETE|INSERT|ALTER|RENAME|TRUNCATE)\b/i);
      expect(sql, engine).not.toMatch(/BEGIN|COMMIT/i); // el migrador abre la transacción y registra la versión
    }
  });

  it('[/mifune P5] sin CHECK IN del catálogo de type (solo la cota de longitud); sin care_link_id (Q16-10 = B); params es TEXT y no jsonb', () => {
    for (const [engine, file] of [['sqlite', sqliteFile], ['postgres', postgresFile]] as const) {
      const sql = code(engine, file);
      expect(sql, engine).not.toMatch(/type\s+IN\s*\(/i);
      expect(sql, engine).toMatch(/length\(type\)\s+BETWEEN\s+1\s+AND\s+40/i);
      expect(sql, engine).not.toMatch(/care_link_id/i);
      expect(sql, engine).not.toMatch(/jsonb/i);
      expect(sql, engine).toMatch(/params\s+TEXT\s+NOT NULL/i);
      expect(sql, engine).not.toMatch(/\b(ip|user_agent|referer|microchip|phone|email|token)\b\s+TEXT/i);
    }
  });

  it('[REQ-NOT16-002][/rama H-16-05] mismos CHECK en notifications y mismos índices (nombre, columnas y predicado parcial) en los dos motores', () => {
    const sqlite = code('sqlite', sqliteFile);
    const postgres = code('postgres', postgresFile);
    const checks = checksOf(sqlite, 'notifications');
    expect(checks.length).toBeGreaterThanOrEqual(10);
    expect(checksOf(postgres, 'notifications')).toEqual(checks);
    expect(checks).toContain(squash("target_kind NOT IN ('PET', 'PET_CARE', 'PET_RECORDS', 'PET_ALBUM', 'PET_QR') OR pet_id IS NOT NULL"));
    expect(checks).toContain(squash("target_kind <> 'HOUSEHOLD' OR household_id IS NOT NULL"));
    expect(checks).toContain(squash('length(params) <= 512'));
    const indexes = indexesOf(sqlite);
    expect(indexes.length).toBeGreaterThanOrEqual(6);
    expect(indexesOf(postgres)).toEqual(indexes);
    expect(indexes.join('\n')).toMatch(/\(recipient_user_id,read_at,created_at desc,id\)/); // índice de bandeja
    expect(indexes.join('\n')).toMatch(/where category = 'action_required' and resolved_at is null/); // parcial de pendientes
    expect(indexes.join('\n')).toMatch(/where source_id is not null/);
    expect(indexes.join('\n')).toMatch(/\(recipient_user_id,pet_id\)/);
    expect(indexes.join('\n')).toMatch(/\(recipient_user_id,household_id\)/);
  });

  it('[REQ-NOT16-002] las FK y las cascadas coinciden: users y pets y households en CASCADE; actor_user_id en SET NULL', () => {
    for (const [engine, file] of [['sqlite', sqliteFile], ['postgres', postgresFile]] as const) {
      const sql = squash(code(engine, file));
      expect(sql, engine).toContain('recipient_user_id text not null references users(id)on delete cascade');
      expect(sql, engine).toContain('pet_id text references pets(id)on delete cascade');
      expect(sql, engine).toContain('household_id text references households(id)on delete cascade');
      expect(sql, engine).toContain('actor_user_id text references users(id)on delete set null');
      expect(sql, engine).toContain('unique(recipient_user_id,dedupe_key)');
      expect(sql, engine).toContain('user_id text primary key references users(id)on delete cascade');
    }
  });

  it('[REQ-NOT16-001] SQLite en vivo: las 15 columnas del modelo (incluidas resolved_at y actor_user_id), nulabilidad y tabla STRICT', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const columns = db.prepare("SELECT name, type, \"notnull\" AS nn, pk FROM pragma_table_info('notifications') ORDER BY cid").all() as Array<{ name: string; type: string; nn: number; pk: number }>;
    expect(columns.map((c) => [c.name, c.type, c.nn])).toEqual([
      ['id', 'TEXT', 1],
      ['recipient_user_id', 'TEXT', 1],
      ['category', 'TEXT', 1],
      ['type', 'TEXT', 1],
      ['target_kind', 'TEXT', 1],
      ['target_ref', 'TEXT', 0],
      ['pet_id', 'TEXT', 0],
      ['household_id', 'TEXT', 0],
      ['source_id', 'TEXT', 0],
      ['params', 'TEXT', 1],
      ['dedupe_key', 'TEXT', 1],
      ['created_at', 'TEXT', 1],
      ['read_at', 'TEXT', 0],
      ['resolved_at', 'TEXT', 0],
      ['actor_user_id', 'TEXT', 0],
    ]);
    const preferences = db.prepare("SELECT name, type, \"notnull\" AS nn FROM pragma_table_info('notification_preferences') ORDER BY cid").all() as Array<{ name: string; type: string; nn: number }>;
    expect(preferences.map((c) => [c.name, c.nn])).toEqual([['user_id', 1], ['caregiver', 1], ['activity', 1], ['health_qr', 1], ['updated_at', 1]]);
    expect((preferences.find((c) => c.name === 'caregiver') as { type: string }).type).toBe('INTEGER');
    const strict = db.prepare("SELECT strict FROM pragma_table_list WHERE name IN ('notifications', 'notification_preferences')").all() as Array<{ strict: number }>;
    expect(strict.map((r) => r.strict)).toEqual([1, 1]);
    expect(() => db.prepare("INSERT INTO notification_preferences (user_id, caregiver, activity, health_qr, updated_at) VALUES ('x', 2, 1, 1, 't')").run()).toThrow(/constraint/i);
    db.close();
  });

  it('[INV-CFG9-003] ninguna migración siembra filas de notificaciones ni de preferencias (fila ausente = todo activo)', () => {
    for (const [engine, file] of [['sqlite', sqliteFile], ['postgres', postgresFile]] as const) expect(code(engine, file), engine).not.toMatch(/INSERT/i);
  });
});
