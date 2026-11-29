import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import type { CareLinkRecord } from '../../../src/application/ports/care-link.port.ts';
import type { CareLogRecord, CareRoutineRecord } from '../../../src/application/ports/care.port.ts';
import { purgeCareLinkData } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { CARE_AUTHOR_DELETED_LABEL, CARE_LINK_PURGED_LABEL, isValidAuthorship } from '../../../src/domain/care/care-actor.ts';
import { ANDRES, CARE_ENGINE_FACTORIES, CARLOS, MARIA, PET, careCases, codeOf, type CareEngine } from '../../fixtures/care-012.ts';

/**
 * T2055 (Feature 015, Bloque E, GH #90; `/keymaker`): persistencia del enlace temporal de cuidador, FASE A del despliegue rodante (`deploy-rolling-bloque-E.md`): migraciones SQLite 0044 y PostgreSQL 0040
 * (`care_links`, `care_link_routine_optins`, `care_link_audit`, `care_log_entries.performed_by_link_id/performed_by_label/reverted_by_link_id`), repositorios `careLinks`, `careLinkOptIns` y `careLinkAudit`, traza N-1
 * (solo `care_links.id`), purga por lotes con anonimización «Cuidador temporal» (D1) y borrado de la cuenta autora con «Usuario eliminado» (A-1, `eraseAccountInTransaction`).
 * Parte 1: SQLite en memoria (esquema, CHECK, FK, cascadas, ausencia deliberada del CHECK de autoría de la fase B). Parte 2: los mismos casos sobre memoria y SQLite; PostgreSQL real (`TEST_DATABASE_URL`) se OMITE sin
 * servidor y queda PENDIENTE DE CI (la paridad estática del DDL vive en `schema-parity.spec.ts`).
 *
 * @implements REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, REQ-ENL15-009, INV-ENL15-003, ADR-015-07, NFR-015-002, MAG-E-01, N-1, A-1, D1
 */
const NOW = '2026-11-29T15:00:00.000Z';
const DAY = 86_400_000;
const iso = (offsetMs: number): string => new Date(Date.parse(NOW) + offsetMs).toISOString();
const ID = (n: number): string => `15000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const HASH = (n: number): string => String(n).padStart(64, 'a');
const U1 = '00000000-0000-4000-8000-0000000000a1';
const U2 = '00000000-0000-4000-8000-0000000000a2';
const P1 = '00000000-0000-4000-8000-0000000000b1';
const R1 = '00000000-0000-4000-8000-0000000000c1';

const MIGRATIONS = new URL('../../../src/infrastructure/persistence/', import.meta.url);
const SQLITE_0044 = readFileSync(new URL('sqlite/migrations/0044_care_links.sql', MIGRATIONS), 'utf8');
const PG_0040 = readFileSync(new URL('postgres/migrations/0040_care_links.sql', MIGRATIONS), 'utf8');

type Db = ReturnType<typeof openSqliteDatabase>;
function seed(db: Db): void {
  for (const [id, name] of [[U1, 'ana'], [U2, 'beto']] as const) db.prepare("INSERT INTO users (id, username, password_hash, data) VALUES (?, ?, 'x', '{}')").run(id, name);
  db.prepare("INSERT INTO pets (id, owner_user_id, data) VALUES (?, ?, '{}')").run(P1, U1);
  db.prepare(
    `INSERT INTO care_routines (id, series_id, pet_id, kind, title, instructions, dose_amount, dose_unit, times_of_day, days_of_week, start_date, end_date, ongoing, effective_from, effective_to, created_by_user_id, created_at, updated_at)
     VALUES (?, ?, ?, 'MEDICATION', 'Amoxicilina', '', 1.5, 'TABLET', '["08:00","20:00"]', '[1,2,3,4,5,6,7]', '2026-11-27', '2026-12-05', 0, ?, NULL, ?, ?, ?)`,
  ).run(R1, R1, P1, NOW, U1, NOW, NOW);
}
const LINK_COLS = 'id, pet_id, token_hash, label, created_by_user_id, created_at, expires_at';
const insertLink = (db: Db, n: number, over: Partial<Record<'label' | 'hash' | 'created' | 'expires' | 'by', string | null>> = {}): void => {
  db.prepare(`INSERT INTO care_links (${LINK_COLS}) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(ID(n), P1, over.hash ?? HASH(n), over.label ?? `Paseador ${n}`, over.by === undefined ? U1 : over.by, over.created ?? NOW, over.expires ?? iso(72 * 3_600_000));
};
const insertEntry = (db: Db, n: number, cols: { user?: string | null; link?: string | null; label?: string | null }): void => {
  db.prepare('INSERT INTO care_log_entries (id, routine_id, series_id, occurrence_date, occurrence_time, status, performed_at, performed_by_user_id, performed_by_link_id, performed_by_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    ID(900 + n), R1, R1, '2026-11-28', `0${n}:00`, 'DONE', NOW, cols.user ?? null, cols.link ?? null, cols.label ?? null,
  );
};
const passes = (action: () => unknown): boolean => {
  try {
    action();
    return true;
  } catch {
    return false;
  }
};
const one = (db: Db, sql: string, ...args: unknown[]): Record<string, unknown> | undefined => db.prepare(sql).get(...args) as Record<string, unknown> | undefined;

describe('T2055 [REQ-ENL15-004][NFR-015-002] migración SQLite 0044 (fase A, aditiva)', () => {
  it('queda anotada y crea las tres tablas y las tres columnas nuevas de care_log_entries, nulables', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    expect(one(db, "SELECT version FROM schema_migrations WHERE version = '0044_care_links.sql'")).toEqual({ version: '0044_care_links.sql' });
    const names = (table: string): string[] => (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name);
    expect(names('care_links')).toEqual(['id', 'pet_id', 'token_hash', 'label', 'created_by_user_id', 'created_at', 'expires_at', 'revoked_at', 'revoked_by_user_id', 'revoke_reason', 'version']);
    expect(names('care_link_routine_optins')).toEqual(['routine_id', 'enabled_by_user_id', 'enabled_at']);
    const log = db.prepare('PRAGMA table_info(care_log_entries)').all() as Array<{ name: string; notnull: number }>;
    for (const column of ['performed_by_link_id', 'performed_by_label', 'reverted_by_link_id']) expect(log.find((c) => c.name === column)?.notnull, column).toBe(0);
  });

  it('[A-1][deploy-rolling] la fase A NO incluye el CHECK ni triggers de autoría ni backfill: una fila con los tres campos de autoría en NULL (la revisión anterior) sigue siendo válida', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    seed(db);
    expect(passes(() => insertEntry(db, 1, {}))).toBe(true);
    expect((db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'care_log_entries'").all() as unknown[]).length).toBe(0);
    for (const sql of [SQLITE_0044, PG_0040]) {
      expect(sql).not.toMatch(/CREATE\s+TRIGGER/i);
      expect(sql).not.toMatch(/ADD\s+CONSTRAINT/i);
      expect(sql).not.toMatch(/^\s*UPDATE\s/im);
      expect(sql).not.toMatch(/DROP\s+(TABLE|COLUMN)/i);
    }
  });

  it('care_links rechaza etiqueta fuera de 1..60, hash que no mide 64, vigencia invertida, motivo fuera del catálogo y revocación incoherente; token_hash es UNIQUE', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    seed(db);
    insertLink(db, 1);
    expect(() => insertLink(db, 2, { label: '' })).toThrow(/CHECK constraint failed/);
    expect(() => insertLink(db, 3, { label: 'x'.repeat(61) })).toThrow(/CHECK constraint failed/);
    expect(() => insertLink(db, 4, { hash: 'corto' })).toThrow(/CHECK constraint failed/);
    expect(() => insertLink(db, 5, { expires: NOW })).toThrow(/CHECK constraint failed/); // expires_at > created_at
    expect(() => insertLink(db, 6, { hash: HASH(1) })).toThrow(/UNIQUE constraint failed: care_links.token_hash/);
    const revoke = (reason: string | null, at: string | null): unknown => db.prepare('UPDATE care_links SET revoked_at = ?, revoke_reason = ? WHERE id = ?').run(at, reason, ID(1));
    expect(() => revoke('OTRO', NOW)).toThrow(/CHECK constraint failed/);
    expect(() => revoke(null, NOW)).toThrow(/CHECK constraint failed/); // revocado sin motivo
    expect(() => revoke('OWNER', null)).toThrow(/CHECK constraint failed/); // motivo sin revocar
    for (const reason of ['OWNER', 'CREATOR_LEFT', 'ACCOUNT_DELETED', 'PET_DECEASED']) expect(passes(() => revoke(reason, NOW)), reason).toBe(true);
  });

  it('cascadas: la mascota arrastra sus enlaces; el borrado del creador deja created_by NULL; el borrado del enlace deja la autoría y la reversión en NULL sin tocar el registro; la rutina arrastra su opt-in', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    seed(db);
    insertLink(db, 1, { by: U2 });
    insertEntry(db, 1, { link: ID(1), label: 'Paseador 1' });
    db.prepare("UPDATE care_log_entries SET reverted_at = ?, reverted_by_link_id = ?, revert_reason = 'error' WHERE id = ?").run(NOW, ID(1), ID(901));
    db.prepare('INSERT INTO care_link_routine_optins (routine_id, enabled_by_user_id, enabled_at) VALUES (?, ?, ?)').run(R1, U2, NOW);
    db.prepare('DELETE FROM users WHERE id = ?').run(U2);
    expect(one(db, 'SELECT created_by_user_id FROM care_links WHERE id = ?', ID(1))).toEqual({ created_by_user_id: null });
    expect(one(db, 'SELECT enabled_by_user_id FROM care_link_routine_optins WHERE routine_id = ?', R1)).toEqual({ enabled_by_user_id: null });
    db.prepare('DELETE FROM care_links WHERE id = ?').run(ID(1));
    expect(one(db, 'SELECT performed_by_link_id, performed_by_label, reverted_by_link_id FROM care_log_entries WHERE id = ?', ID(901))).toEqual({ performed_by_link_id: null, performed_by_label: 'Paseador 1', reverted_by_link_id: null });
    insertLink(db, 2);
    db.prepare('DELETE FROM pets WHERE id = ?').run(P1);
    expect(one(db, 'SELECT COUNT(*) AS n FROM care_links')).toEqual({ n: 0 });
    expect(one(db, 'SELECT COUNT(*) AS n FROM care_link_routine_optins')).toEqual({ n: 0 });
  });

  it('[N-1] la traza no tiene FK a care_links ni a pets, ni columna de etiqueta, token, hash ni derivado: sobrevive a la purga y es única por (enlace, evento)', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    seed(db);
    const columns = (db.prepare('PRAGMA table_info(care_link_audit)').all() as Array<{ name: string }>).map((c) => c.name);
    expect(columns).toEqual(['link_id', 'event', 'pet_id', 'actor_user_id', 'occurred_at', 'expires_at', 'revoke_reason']);
    const fks = (db.prepare('PRAGMA foreign_key_list(care_link_audit)').all() as Array<{ table: string }>).map((f) => f.table);
    expect(fks).toEqual(['users']);
    const insert = db.prepare("INSERT INTO care_link_audit (link_id, event, pet_id, occurred_at) VALUES (?, 'CREATED', ?, ?)");
    insert.run(ID(77), ID(78), NOW); // sin enlace ni mascota vivos: no hay FK
    expect(() => insert.run(ID(77), ID(78), NOW)).toThrow(/UNIQUE constraint failed/);
    expect(() => db.prepare("INSERT INTO care_link_audit (link_id, event, pet_id, occurred_at) VALUES (?, 'OTRO', ?, ?)").run(ID(79), ID(78), NOW)).toThrow(/CHECK constraint failed/);
  });

  it('los índices por token_hash (UNIQUE) y por (pet_id, expires_at) existen y las consultas los usan', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const plan = (sql: string, arg: string): string => (db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(arg) as Array<{ detail: string }>).map((r) => r.detail).join(' | ');
    expect(plan('SELECT id FROM care_links WHERE token_hash = ?', HASH(1))).toMatch(/USING (COVERING )?INDEX sqlite_autoindex_care_links_\d/);
    expect(plan('SELECT id FROM care_links WHERE pet_id = ?', P1)).toMatch(/USING (COVERING )?INDEX care_links_pet_expires/);
  });
});

let engine: CareEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const routine = (n: number, over: Partial<CareRoutineRecord> = {}): CareRoutineRecord => ({
  id: ID(n), seriesId: ID(n), petId: PET, kind: 'MEDICATION', title: `R${n}`, instructions: null, doseAmount: 5, doseUnit: 'MG', timesOfDay: ['09:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
  startDate: '2026-11-01', endDate: '2027-01-01', ongoing: false, active: true, effectiveFrom: '2026-11-01T00:00:00.000Z', effectiveTo: null, supersedesRoutineId: null, version: 1, createdByUserId: ANDRES,
  createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z', ...over,
});
const link = (n: number, over: Partial<CareLinkRecord> = {}): CareLinkRecord => ({
  id: ID(n), petId: PET, tokenHash: HASH(n), label: `Etiqueta ${n}`, createdByUserId: ANDRES, createdAt: NOW, expiresAt: iso(72 * 3_600_000), revokedAt: null, revokedByUserId: null, revokeReason: null, version: 1, ...over,
});
const entry = (n: number, over: Partial<CareLogRecord> = {}): CareLogRecord => ({
  id: ID(n), petId: PET, routineId: ID(1), seriesId: ID(1), occurrenceDate: '2026-11-28', occurrenceTime: `${String(8 + (n % 12)).padStart(2, '0')}:00`, status: 'DONE', note: null, late: false,
  performedByUserId: null, performedAt: '2026-11-28T14:00:00.000Z', doseAmountAtTime: null, doseUnitAtTime: null, revertedAt: null, revertedByUserId: null, revertReason: null, ...over,
});
const authorship = (e: CareLogRecord) => ({ performedByUserId: e.performedByUserId, performedByLinkId: e.performedByLinkId ?? null, performedByLabel: e.performedByLabel ?? null });

for (const factory of CARE_ENGINE_FACTORIES) {
  // PostgreSQL real: pendiente de CI (se OMITE sin TEST_DATABASE_URL); memoria y SQLite corren siempre.
  describe.skipIf(!factory.enabled)(`T2055 repositorios del enlace temporal (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<CareEngine> => {
      engine = await factory.make();
      engine.setNow(NOW);
      await engine.run(async (r) => r.careRoutines.insert(routine(1)));
      return engine;
    };

    it('[REQ-ENL15-004][ADR-015-07] inserta, resuelve por id (solo con su mascota) y por hash; el token_hash es único; el estado es derivado del reloj', async () => {
      const e = await boot();
      await e.run((r) => r.careLinks.insert(link(1)));
      expect(await e.run((r) => r.careLinks.findById(PET, ID(1)))).toEqual(link(1));
      expect(await e.run((r) => r.careLinks.findById('00000000-0000-4000-8000-00000000dead', ID(1)))).toBeNull();
      expect(await e.run((r) => r.careLinks.findByTokenHash(HASH(1)))).toEqual(link(1));
      expect(await e.run((r) => r.careLinks.findByTokenHash(HASH(2)))).toBeNull();
      await expect(e.run((r) => r.careLinks.insert(link(2, { tokenHash: HASH(1) })))).rejects.toThrow(/token_hash|UNIQUE|unique/i);
    });

    it('[INV-ENL15-003] countActive cuenta solo los vigentes sin revocar (borde exclusivo en expires_at) y listByPet los devuelve todos por creación', async () => {
      const e = await boot();
      await e.run(async (r) => {
        await r.careLinks.insert(link(1));
        await r.careLinks.insert(link(2, { expiresAt: iso(1) }));
        await r.careLinks.insert(link(3, { createdAt: iso(-DAY), expiresAt: NOW }));
        await r.careLinks.insert(link(4, { revokedAt: iso(-1000), revokedByUserId: ANDRES, revokeReason: 'OWNER' }));
      });
      expect(await e.run((r) => r.careLinks.countActive(PET, NOW))).toBe(2); // 1 y 2; el 3 vence EN `now` (ya no activo); el 4 revocado
      expect(await e.run((r) => r.careLinks.countActive(PET, iso(2)))).toBe(1);
      expect((await e.run((r) => r.careLinks.listByPet(PET))).map((l) => l.id)).toEqual([ID(3), ID(1), ID(2), ID(4)]);
    });

    it('[REQ-ENL15-005] revocar es idempotente y no pisa la primera revocación; sube version una sola vez', async () => {
      const e = await boot();
      await e.run((r) => r.careLinks.insert(link(1)));
      expect(await e.run((r) => r.careLinks.revoke(PET, ID(1), { revokedAt: iso(10), revokedByUserId: ANDRES, reason: 'OWNER' }))).toBe(true);
      expect(await e.run((r) => r.careLinks.revoke(PET, ID(1), { revokedAt: iso(20), revokedByUserId: MARIA, reason: 'CREATOR_LEFT' }))).toBe(false);
      expect(await e.run((r) => r.careLinks.findById(PET, ID(1)))).toEqual(link(1, { revokedAt: iso(10), revokedByUserId: ANDRES, revokeReason: 'OWNER', version: 2 }));
      expect(await e.run((r) => r.careLinks.revoke(PET, ID(404), { revokedAt: iso(10), revokedByUserId: ANDRES, reason: 'OWNER' }))).toBe(false);
    });

    it('[EDGE-015-019][EDGE-015-022][EDGE-015-023] las revocaciones masivas (creador en una mascota, creador en todas, mascota) tocan solo los ACTIVOS y devuelven lo revocado', async () => {
      const e = await boot();
      await e.run(async (r) => {
        await r.careLinks.insert(link(1, { createdByUserId: MARIA }));
        await r.careLinks.insert(link(2, { createdByUserId: MARIA, expiresAt: iso(-1000), createdAt: iso(-DAY) })); // ya vencido: no se toca
        await r.careLinks.insert(link(3, { createdByUserId: ANDRES }));
      });
      const left = await e.run((r) => r.careLinks.revokeActiveOfCreatorOnPet(PET, MARIA, { revokedAt: NOW, revokedByUserId: null, reason: 'CREATOR_LEFT' }));
      expect(left.map((l) => [l.id, l.revokeReason, l.revokedByUserId])).toEqual([[ID(1), 'CREATOR_LEFT', null]]);
      expect(await e.run((r) => r.careLinks.revokeActiveOfCreator(MARIA, { revokedAt: NOW, revokedByUserId: null, reason: 'ACCOUNT_DELETED' }, NOW))).toEqual([]); // idempotente
      const deceased = await e.run((r) => r.careLinks.revokeActiveOfPet(PET, { revokedAt: NOW, revokedByUserId: null, reason: 'PET_DECEASED' }, NOW));
      expect(deceased.map((l) => l.id)).toEqual([ID(3)]);
      expect((await e.run((r) => r.careLinks.findById(PET, ID(2))))!.revokedAt).toBeNull();
    });

    it('[MAG-E-01] el opt-in nace apagado, se habilita de forma idempotente, se apaga y se lista por mascota; no admite una rutina inexistente', async () => {
      const e = await boot();
      expect(await e.run((r) => r.careLinkOptIns.find(ID(1)))).toBeNull();
      await e.run((r) => r.careLinkOptIns.enable({ routineId: ID(1), enabledByUserId: ANDRES, enabledAt: NOW }));
      await e.run((r) => r.careLinkOptIns.enable({ routineId: ID(1), enabledByUserId: MARIA, enabledAt: iso(5) })); // idempotente: conserva la primera
      expect(await e.run((r) => r.careLinkOptIns.find(ID(1)))).toEqual({ routineId: ID(1), enabledByUserId: ANDRES, enabledAt: NOW });
      expect(await e.run((r) => r.careLinkOptIns.listByPet(PET))).toHaveLength(1);
      await expect(e.run((r) => r.careLinkOptIns.enable({ routineId: ID(404), enabledByUserId: ANDRES, enabledAt: NOW }))).rejects.toThrow(/FOREIGN KEY|foreign key|violates/i);
      expect(await e.run((r) => r.careLinkOptIns.disable(ID(1)))).toBe(true);
      expect(await e.run((r) => r.careLinkOptIns.disable(ID(1)))).toBe(false);
      expect(await e.run((r) => r.careLinkOptIns.listByPet(PET))).toEqual([]);
    });

    it('[MAG-E-03] el registro conserva autoría por enlace y el deshacer por enlace con su hora; las filas de 012 (sin campos nuevos) se leen con NULL', async () => {
      const e = await boot();
      await e.run(async (r) => {
        await r.careLinks.insert(link(1));
        await r.careLog.insert(entry(11, { performedByLinkId: ID(1), performedByLabel: 'Etiqueta 1' }));
        await r.careLog.insert(entry(12, { performedByUserId: ANDRES, occurrenceTime: '07:00' }));
      });
      const undone = (await e.run((r) => r.careLog.findById(PET, ID(11))))!;
      await e.run((r) => r.careLog.update({ ...undone, revertedAt: iso(60_000), revertedByUserId: null, revertedByLinkId: ID(1), revertReason: 'No di esta toma' }));
      expect(await e.run((r) => r.careLog.findById(PET, ID(11)))).toMatchObject({ performedByLinkId: ID(1), performedByLabel: 'Etiqueta 1', revertedAt: iso(60_000), revertedByLinkId: ID(1), revertedByUserId: null });
      expect(await e.run((r) => r.careLog.findById(PET, ID(12)))).toMatchObject({ performedByUserId: ANDRES, performedByLinkId: null, performedByLabel: null, revertedByLinkId: null });
    });

    it('[REQ-ENL15-008][N-1] la traza es idempotente por (enlace, evento), registra EXPIRED de los vencidos sin revocar y NO contiene etiqueta, token ni hash; se purga por retención', async () => {
      const e = await boot();
      await e.run(async (r) => {
        await r.careLinks.insert(link(1, { label: 'Marta la vecina', createdAt: iso(-3 * DAY), expiresAt: iso(-DAY) }));
        await r.careLinks.insert(link(2));
        await r.careLinkAudit.record({ linkId: ID(2), event: 'CREATED', petId: PET, actorUserId: ANDRES, occurredAt: NOW, expiresAt: iso(72 * 3_600_000), revokeReason: null });
        await r.careLinkAudit.record({ linkId: ID(2), event: 'CREATED', petId: PET, actorUserId: MARIA, occurredAt: iso(5), expiresAt: null, revokeReason: null }); // segunda: sin efecto
      });
      expect(await e.run((r) => r.careLinkAudit.recordExpired(NOW))).toBe(1);
      expect(await e.run((r) => r.careLinkAudit.recordExpired(NOW))).toBe(0); // idempotente
      const trace = [...(await e.run((r) => r.careLinkAudit.listByLink(ID(1)))), ...(await e.run((r) => r.careLinkAudit.listByLink(ID(2))))];
      expect(trace.map((t) => [t.linkId, t.event, t.actorUserId])).toEqual([[ID(1), 'EXPIRED', null], [ID(2), 'CREATED', ANDRES]]);
      const dump = JSON.stringify(trace);
      expect(dump).not.toContain('Marta');
      expect(dump).not.toContain(HASH(1));
      expect(dump).not.toMatch(/label|token/i);
      expect(await e.run((r) => r.careLinkAudit.purgeBefore(iso(-1)))).toBe(1); // EXPIRED ocurrió en iso(-DAY)
      expect(await e.run((r) => r.careLinkAudit.listByLink(ID(1)))).toEqual([]);
      expect(await e.run((r) => r.careLinkAudit.listByLink(ID(2)))).toHaveLength(1);
    });

    it('[REQ-ENL15-009][D1] la purga del mantenimiento espera CARE_LINK_PURGE_DAYS (30) desde min(vence, revoca), sustituye la etiqueta por «Cuidador temporal», borra el enlace y deja la autoría válida; es idempotente', async () => {
      const e = await boot();
      await e.run(async (r) => {
        await r.careLinks.insert(link(1, { label: 'Marta la vecina', createdAt: iso(-40 * DAY), expiresAt: iso(-30 * DAY) })); // exactamente 30 d: se purga (borde inclusivo)
        await r.careLinks.insert(link(2, { createdAt: iso(-40 * DAY), expiresAt: iso(-30 * DAY + 1) })); // 30 d menos 1 ms: se conserva
        await r.careLinks.insert(link(3, { createdAt: iso(-40 * DAY), expiresAt: iso(10 * DAY), revokedAt: iso(-31 * DAY), revokedByUserId: ANDRES, revokeReason: 'OWNER' })); // revocado hace 31 d: min(vence, revoca)
        await r.careLinks.insert(link(4)); // activo: nunca
        await r.careLog.insert(entry(11, { performedByLinkId: ID(1), performedByLabel: 'Marta la vecina', occurrenceTime: '06:00' }));
        await r.careLog.insert(entry(12, { performedByLinkId: ID(2), performedByLabel: 'Etiqueta 2', occurrenceTime: '07:00' }));
        await r.careLog.insert(entry(13, { performedByLinkId: ID(3), performedByLabel: 'Etiqueta 3', occurrenceTime: '08:00' }));
        await r.careLog.insert(entry(14, { performedByUserId: ANDRES, occurrenceTime: '09:00' }));
      });
      expect(await purgeCareLinkData(e.deps)).toEqual({ linksPurged: 2, auditPurged: 0 });
      expect((await e.run((r) => r.careLinks.listByPet(PET))).map((l) => l.id).sort()).toEqual([ID(2), ID(4)]);
      const rows = await e.run((r) => r.careLog.listByPet(PET));
      const by = (n: number): CareLogRecord => rows.find((x) => x.id === ID(n))!;
      expect(authorship(by(11))).toEqual({ performedByUserId: null, performedByLinkId: null, performedByLabel: CARE_LINK_PURGED_LABEL });
      expect(authorship(by(13))).toEqual({ performedByUserId: null, performedByLinkId: null, performedByLabel: CARE_LINK_PURGED_LABEL });
      expect(authorship(by(12))).toEqual({ performedByUserId: null, performedByLinkId: ID(2), performedByLabel: 'Etiqueta 2' });
      expect(JSON.stringify(rows)).not.toContain('Marta');
      for (const row of rows) expect(isValidAuthorship(authorship(row)), row.id).toBe(true);
      expect(await purgeCareLinkData(e.deps)).toEqual({ linksPurged: 0, auditPurged: 0 }); // idempotente
    });

    it('[A-1][EDGE-015-023] borrar la cuenta autora deja autoría no nula («Usuario eliminado»), revoca sus enlaces ACTIVOS con ACCOUNT_DELETED antes de vaciar created_by, no toca las filas de enlace y el CHECK de autoría (fase B) sería íntegro', async () => {
      const e = await boot();
      await e.run(async (r) => {
        await r.careLinks.insert(link(1, { createdByUserId: CARLOS }));
        await r.careLinks.insert(link(2, { createdByUserId: CARLOS, createdAt: iso(-3 * DAY), expiresAt: iso(-DAY) }));
        await r.careLog.insert(entry(11, { performedByUserId: CARLOS, occurrenceTime: '06:00' }));
        await r.careLog.insert(entry(12, { performedByLinkId: ID(1), performedByLabel: 'Etiqueta 1', occurrenceTime: '07:00' }));
        await r.careLog.insert(entry(13, { performedByUserId: ANDRES, occurrenceTime: '08:00' }));
      });
      expect(await codeOf(careCases(e.deps).erase(CARLOS))).toBe('OK');
      const rows = await e.run((r) => r.careLog.listByPet(PET));
      const by = (n: number): CareLogRecord => rows.find((x) => x.id === ID(n))!;
      expect(authorship(by(11))).toEqual({ performedByUserId: null, performedByLinkId: null, performedByLabel: CARE_AUTHOR_DELETED_LABEL });
      expect(authorship(by(12))).toEqual({ performedByUserId: null, performedByLinkId: ID(1), performedByLabel: 'Etiqueta 1' });
      expect(authorship(by(13))).toEqual({ performedByUserId: ANDRES, performedByLinkId: null, performedByLabel: null });
      for (const row of rows) expect(isValidAuthorship(authorship(row)), row.id).toBe(true);
      const links = await e.run((r) => r.careLinks.listByPet(PET));
      expect(links.find((l) => l.id === ID(1))).toMatchObject({ createdByUserId: null, revokedAt: NOW, revokedByUserId: null, revokeReason: 'ACCOUNT_DELETED' });
      expect(links.find((l) => l.id === ID(2))).toMatchObject({ createdByUserId: null, revokedAt: null }); // vencido: no se revoca (solo pierde el creador)
      expect(await e.run((r) => r.careLinkAudit.listByLink(ID(1)))).toEqual([{ linkId: ID(1), event: 'REVOKED', petId: PET, actorUserId: null, occurredAt: NOW, expiresAt: links.find((l) => l.id === ID(1))!.expiresAt, revokeReason: 'ACCOUNT_DELETED' }]);
    });
  });
}
