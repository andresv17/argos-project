import { afterEach, describe, expect, it } from 'vitest';
import { purgeOwnershipData } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { GOV_NOW, PID_24, bootGov, openDispute, setNow, type Gov } from '../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBAS ROJAS hasta T2076; `/keymaker`): persistencia de la gobernanza sobre SQLite (migración `0045`): columnas `solo_*` de `owner_requests` sin columnas de usuario (RD-12), todas NULL salvo
 * `solo_enable_count` (RD-17), `CHECK` por columna (RD-18), índice `UNIQUE` sobre `lower(person_id)` (M-4), purga de la fila con sus `solo_*` (RD-11) y `admin_identities` sin borrado físico (RD-14). Rojas por columnas/índice ausentes.
 * La paridad PostgreSQL (`0041`) se verifica con la suite de paridad de migraciones de T2076 (esta prueba no necesita servidor).
 *
 * @implements REQ-ADM15-003, NFR-015-002, RD-11, RD-12, RD-14, RD-17, RD-18, M-4
 * Cubre SC-015-044, SC-015-045
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const SOLO_COLUMNS = ['solo_enabled_at', 'solo_executes_after', 'solo_enabled_by_admin_id', 'solo_enable_count', 'solo_cancelled_at', 'solo_state', 'solo_outcome'] as const;
interface Column {
  name: string;
  notnull: number;
  dflt_value: string | null;
  type: string;
}
const columns = (h: Gov): Column[] => h.api.db.prepare("PRAGMA table_info('owner_requests')").all() as Column[];
const failure = (work: () => unknown): string => {
  try {
    work();
    return 'OK';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

describe('T2073 columnas solo_* (RD-12, RD-17)', () => {
  it('[RD-17] la migración añade EXACTAMENTE las columnas solo_*: todas NULL salvo solo_enable_count INTEGER NOT NULL DEFAULT 0 (sin backfill)', async () => {
    g = await bootGov();
    const solo = columns(g).filter((c) => c.name.startsWith('solo_'));
    expect(solo.map((c) => c.name).sort()).toEqual([...SOLO_COLUMNS].sort());
    for (const c of solo) {
      if (c.name === 'solo_enable_count') expect(c).toMatchObject({ notnull: 1, dflt_value: '0', type: 'INTEGER' });
      else expect(c, c.name).toMatchObject({ notnull: 0, dflt_value: null });
    }
  });

  it('[RD-12] ninguna columna solo_* guarda al usuario (user_id, target_user_id, requester): solo el administrador y el desenlace', async () => {
    g = await bootGov();
    const names = columns(g).map((c) => c.name);
    expect(names).toContain('solo_enabled_by_admin_id');
    expect(names.filter((n) => /^solo_.*(user|requester|target|owner)/.test(n))).toEqual([]);
  });

  it('[RD-17] las filas existentes de disputas no cambian: una disputa recién abierta nace con solo_enable_count = 0 y el resto NULL', async () => {
    g = await bootGov();
    const id = await openDispute(g);
    expect(g.api.db.prepare('SELECT solo_state AS s, solo_outcome AS o, solo_enabled_at AS e, solo_executes_after AS x, solo_enabled_by_admin_id AS a, solo_cancelled_at AS c, solo_enable_count AS n FROM owner_requests WHERE id = ?').get(id)).toEqual({ s: null, o: null, e: null, x: null, a: null, c: null, n: 0 });
  });
});

describe('T2073 CHECK por columna en ambos motores; los invariantes cruzados quedan en dominio (RD-18)', () => {
  const update = (h: Gov, id: string, set: string, value: unknown): string => failure(() => h.api.db.prepare(`UPDATE owner_requests SET ${set} = ? WHERE id = ?`).run(value, id));

  it('[RD-18] solo_state y solo_outcome aceptan su catálogo cerrado y rechazan cualquier otro valor con CHECK', async () => {
    g = await bootGov();
    const id = await openDispute(g);
    for (const ok of ['BLOCKED', 'SOLO_ENABLED', 'SOLO_EXECUTABLE', 'EXECUTED', 'CANCELLED', 'SUPERSEDED_BY_DUAL', 'MOOT']) expect(update(g, id, 'solo_state', ok), ok).toBe('OK');
    for (const bad of ['PENDING', 'solo_enabled', '', 'END_CO_OWNERSHIP']) expect(update(g, id, 'solo_state', bad), bad).toMatch(/CHECK constraint/i);
    for (const ok of ['REJECT', 'ADD_CO_OWNER', 'REQUEST_CHANGE_PRINCIPAL']) expect(update(g, id, 'solo_outcome', ok), ok).toBe('OK');
    for (const bad of ['END_CO_OWNERSHIP', 'reject', '']) expect(update(g, id, 'solo_outcome', bad), bad).toMatch(/CHECK constraint/i);
  });

  it('[RD-18][TRI-F-11] solo_enable_count queda entre 0 y 2 (cambiar el tope exige migración)', async () => {
    g = await bootGov();
    const id = await openDispute(g);
    for (const ok of [0, 1, 2]) expect(update(g, id, 'solo_enable_count', ok), String(ok)).toBe('OK');
    for (const bad of [3, -1, 99]) expect(update(g, id, 'solo_enable_count', bad), String(bad)).toMatch(/CHECK constraint/i);
  });
});

describe('T2073 person_id canónico: índice UNIQUE sobre lower(person_id) (M-4, EDGE-015-050)', () => {
  const insertAdmin = (h: Gov, n: number, personId: string | null): string =>
    failure(() =>
      h.api.db
        .prepare('INSERT INTO admin_identities (admin_id, provider, provider_subject, email, created_at, person_id) VALUES (?, ?, ?, ?, ?, ?)')
        .run(`7000000${n}-0000-4000-8000-000000000000`, 'GOOGLE', `sub-persist-${n}`, `persist.${n}@example.test`, GOV_NOW, personId),
    );

  it('[EDGE-015-035] [M-4] AbC12345 y abc12345 no pueden coexistir: la segunda inserción viola el índice único; un valor distinto sí cabe y varios NULL conviven', async () => {
    g = await bootGov();
    expect(insertAdmin(g, 1, 'AbC12345')).toBe('OK');
    expect(insertAdmin(g, 2, 'abc12345')).toMatch(/UNIQUE constraint/i);
    expect(insertAdmin(g, 3, 'ABC12345')).toMatch(/UNIQUE constraint/i);
    expect(insertAdmin(g, 4, 'otro_valor_9')).toBe('OK');
    expect(insertAdmin(g, 5, null)).toBe('OK');
    expect(insertAdmin(g, 6, null)).toBe('OK');
  });

  it('[M-4] el índice es sobre lower(person_id) (no el sensible a mayúsculas heredado de 0037)', async () => {
    g = await bootGov();
    const sql = (g.api.db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'admin_identities' AND sql IS NOT NULL").all() as Array<{ sql: string }>).map((r) => r.sql.toLowerCase());
    expect(sql.some((s) => s.includes('unique') && s.includes('lower(person_id)'))).toBe(true);
  });
});

describe('T2073 purga de la fila con sus solo_* (RD-11) y administrador sin DELETE (RD-14)', () => {
  it('[RD-11] tras ARBITER_AUDIT_RETENTION_DAYS (1095) desde el cierre, la purga borra la fila de owner_requests y con ella TODOS sus solo_* y resolved_by_person_id; antes del plazo se conserva', async () => {
    g = await bootGov();
    const id = await openDispute(g);
    g.api.db.prepare('DELETE FROM dispute_evidence WHERE request_id = ?').run(id); // la evidencia se purga primero (RESTRICT, 012)
    const closedAt = '2026-12-01T00:00:00.000Z';
    g.api.db
      .prepare("UPDATE owner_requests SET status = 'RESOLVED', resolution = 'REJECT', resolved_at = ?, decided_at = ?, resolved_by_person_id = ?, solo_state = 'EXECUTED', solo_outcome = 'REJECT', solo_enabled_at = ?, solo_executes_after = ?, solo_enable_count = 1, solo_enabled_by_admin_id = ? WHERE id = ?")
      .run(closedAt, closedAt, PID_24, GOV_NOW, closedAt, g.root.adminId, id);
    const day = 86_400_000;
    setNow(g, new Date(Date.parse(closedAt) + 1000 * day).toISOString());
    await purgeOwnershipData(g.api.deps);
    expect(g.api.db.prepare('SELECT COUNT(*) AS n FROM owner_requests WHERE id = ?').get(id)).toEqual({ n: 1 });
    setNow(g, new Date(Date.parse(closedAt) + 1096 * day).toISOString());
    await purgeOwnershipData(g.api.deps);
    expect(g.api.db.prepare('SELECT COUNT(*) AS n FROM owner_requests WHERE id = ?').get(id)).toEqual({ n: 0 });
    const leftovers = g.api.db.prepare('SELECT COUNT(*) AS n FROM owner_requests WHERE solo_state IS NOT NULL OR solo_outcome IS NOT NULL OR resolved_by_person_id = ?').get(PID_24);
    expect(leftovers).toEqual({ n: 0 });
  });

  it('[RD-14] un administrador que decidió una disputa no se puede borrar físicamente (FK RESTRICT en solo_enabled_by_admin_id): la baja es desactivación; uno sin expedientes sí se borra', async () => {
    g = await bootGov();
    const id = await openDispute(g);
    g.api.db.prepare("UPDATE owner_requests SET solo_state = 'SOLO_ENABLED', solo_outcome = 'REJECT', solo_enabled_by_admin_id = ? WHERE id = ?").run(g.root.adminId, id);
    expect(failure(() => g!.api.db.prepare('DELETE FROM admin_identities WHERE admin_id = ?').run(g!.root.adminId))).toMatch(/FOREIGN KEY constraint/i);
    g.api.db.prepare('INSERT INTO admin_identities (admin_id, provider, provider_subject, email, created_at) VALUES (?, ?, ?, ?, ?)').run('70000099-0000-4000-8000-000000000000', 'GOOGLE', 'sub-sin-expedientes', 'sin.expedientes@example.test', GOV_NOW);
    expect(failure(() => g!.api.db.prepare('DELETE FROM admin_identities WHERE admin_id = ?').run('70000099-0000-4000-8000-000000000000'))).toBe('OK');
  });
});
