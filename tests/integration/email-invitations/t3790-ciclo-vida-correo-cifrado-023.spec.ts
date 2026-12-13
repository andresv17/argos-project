import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { EmailInvitationRecord, EmailInvitationRepositoryPort } from '../../../src/application/ports/email-invitation.port.ts';
import { addDaysIso, hashInviteEmail, hashInviteToken } from '../../../src/domain/invitations/email-invitation.ts';
import { memoryEmailInvitationRepository, type EmailInvitationMemoryState } from '../../../src/infrastructure/persistence/memory/in-memory-email-invitation-repository.ts';
import { postgresEmailInvitationRepository } from '../../../src/infrastructure/persistence/postgres/postgres-email-invitation-repository.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { sqliteEmailInvitationRepository } from '../../../src/infrastructure/persistence/sqlite/sqlite-email-invitation-repository.ts';

/**
 * Ciclo de vida del correo cifrado en los TRES adaptadores (023 F, D23-27; veredicto /trinity M-1, M-2, M-3, secciones 6.8 y 6.12): toda transicion fuera de PENDING deja `email_ciphertext` y `email_key_version` en NULL en la
 * misma sentencia, el barrido por reloj limpia las vencidas, el CHECK de la base lo impide por construccion y ninguna lectura generica devuelve la columna. PostgreSQL se verifica por su SQL (no hay base real en este entorno).
 * @implements REQ-INV23-005, REQ-INV23-010, INV-023-003
 */
const NOW = '2026-12-10T12:00:00.000Z';
const SECRET = 'a'.repeat(64);
const BLOB = new Uint8Array(40).fill(9);
const SEALED = { ciphertext: BLOB, keyVersion: 1 };
const record = (over: Partial<EmailInvitationRecord> = {}): EmailInvitationRecord => ({
  id: 'inv-1', inviterUserId: 'user-1', emailHash: hashInviteEmail('lucia@ejemplo.com', SECRET), emailHashVersion: 1, tokenHash: hashInviteToken('t1'), expiresAt: addDaysIso(NOW, 7), status: 'PENDING',
  contextKind: null, contextRef: null, contextRole: null, createdAt: NOW, lastSentAt: NOW, resendCount: 0, consumedAt: null, consumedByUserId: null, ...over,
});

interface Engine {
  readonly repo: EmailInvitationRepositoryPort;
  /** Columnas crudas de cifrado de una fila, o null si no hay fila. */
  readonly raw: (id: string) => { readonly ciphertext: Uint8Array | null; readonly keyVersion: number | null; readonly status: string; readonly emailHash: string } | null;
  readonly rawInsert?: (status: string) => void;
}
let db: SqliteDatabase | null = null;
afterEach(() => {
  db?.close();
  db = null;
});
const engines: ReadonlyArray<readonly [string, () => Engine]> = [
  [
    'memoria',
    () => {
      const state: EmailInvitationMemoryState = {};
      return {
        repo: memoryEmailInvitationRepository(state),
        raw: (id) => {
          const row = state.emailInvitations?.find((r) => r.id === id);
          const seal = state.emailInvitationSeals?.find((s) => s.id === id);
          return row === undefined ? null : { ciphertext: seal?.ciphertext ?? null, keyVersion: seal?.keyVersion ?? null, status: row.status, emailHash: row.emailHash };
        },
      };
    },
  ],
  [
    'sqlite',
    () => {
      db = openSqliteDatabase(IN_MEMORY_DATABASE);
      const handle = db;
      return {
        repo: sqliteEmailInvitationRepository(handle),
        raw: (id) => {
          const row = handle.prepare('SELECT email_ciphertext AS c, email_key_version AS v, status, email_hash AS h FROM email_invitations WHERE id = ?').get(id) as { c: Uint8Array | null; v: number | null; status: string; h: string } | undefined;
          return row === undefined ? null : { ciphertext: row.c === null ? null : new Uint8Array(row.c), keyVersion: row.v, status: row.status, emailHash: row.h };
        },
      };
    },
  ],
];

describe.each(engines)('ciclo de vida del ciphertext, adaptador %s', (_name, make) => {
  const seed = async (e: Engine, over: Partial<EmailInvitationRecord> = {}): Promise<void> => e.repo.insert(record(over), SEALED);

  it('insertado PENDING guarda ciphertext y version; el registro leido por findById/findByTokenHash no los expone (M-3)', async () => {
    const e = make();
    await seed(e);
    expect(e.raw('inv-1')).toMatchObject({ keyVersion: 1, status: 'PENDING' });
    expect(Array.from(e.raw('inv-1')!.ciphertext!)).toEqual(Array.from(BLOB));
    for (const row of [await e.repo.findById('inv-1'), await e.repo.findByTokenHash(hashInviteToken('t1')), await e.repo.findActiveByInviterAndEmail('user-1', record().emailHash, NOW)]) {
      expect(Object.keys(row!).filter((k) => /cipher|key_?version|keyversion/i.test(k))).toEqual([]);
      expect(JSON.stringify(row)).not.toMatch(/cipher/i);
    }
  });

  it('M-2: revoke, consume, revokePendingByInviter, retireOtherKeyVersions y anonymizeForUser dejan ciphertext y version en NULL y conservan email_hash (salvo el cero de la anonimizacion)', async () => {
    const e = make();
    await seed(e, { id: 'rev' });
    await seed(e, { id: 'con', tokenHash: hashInviteToken('t2') });
    await seed(e, { id: 'all', tokenHash: hashInviteToken('t3') });
    await seed(e, { id: 'old', tokenHash: hashInviteToken('t4'), emailHashVersion: 7 });
    await seed(e, { id: 'anon', inviterUserId: 'user-9', tokenHash: hashInviteToken('t5') });
    const hash = record().emailHash;
    expect(await e.repo.revoke('rev')).toBe(true);
    expect(await e.repo.consume('con', 'user-5', NOW)).toBe(true);
    expect(await e.repo.retireOtherKeyVersions(1)).toBe(1); // 'old'
    expect(await e.repo.anonymizeForUser('user-9', 'pseudo-9')).toBe(1);
    expect(await e.repo.revokePendingByInviter('user-1')).toBe(1); // 'all' (rev, con y old ya salieron de PENDING)
    for (const id of ['rev', 'con', 'all', 'old', 'anon']) expect(e.raw(id), id).toMatchObject({ ciphertext: null, keyVersion: null });
    expect(e.raw('rev')).toMatchObject({ status: 'REVOKED', emailHash: hash });
    expect(e.raw('con')).toMatchObject({ status: 'CONSUMED', emailHash: hash });
    expect(e.raw('all')).toMatchObject({ status: 'REVOKED', emailHash: hash });
    expect(e.raw('old')).toMatchObject({ status: 'REVOKED', emailHash: hash });
    expect(e.raw('anon')).toMatchObject({ status: 'REVOKED', emailHash: '0'.repeat(64) });
  });

  it('M-1: expireDue pasa a EXPIRED las PENDING vencidas por reloj y limpia su ciphertext; una vigente no se toca; idempotente', async () => {
    const e = make();
    await seed(e, { id: 'vencida', expiresAt: '2026-12-10T11:59:59.000Z' });
    await seed(e, { id: 'vigente', tokenHash: hashInviteToken('t2') });
    expect(await e.repo.expireDue(NOW)).toBe(1);
    expect(await e.repo.expireDue(NOW)).toBe(0);
    expect(e.raw('vencida')).toMatchObject({ status: 'EXPIRED', ciphertext: null, keyVersion: null });
    expect(e.raw('vigente')).toMatchObject({ status: 'PENDING', keyVersion: 1 });
    expect((await e.repo.listPendingSealedByInviter('user-1', NOW)).map((r) => r.id)).toEqual(['vigente']);
  });

  it('M-3: la lectura dedicada filtra por titular, PENDING, vigencia y presencia de ciphertext en la consulta (otra cuenta, vencida, sin ciphertext y terminal no salen) y no devuelve hashes ni token', async () => {
    const e = make();
    await seed(e, { id: 'mia' });
    await seed(e, { id: 'ajena', inviterUserId: 'user-2', tokenHash: hashInviteToken('t2') });
    await e.repo.insert(record({ id: 'legada', tokenHash: hashInviteToken('t3') }), null);
    await seed(e, { id: 'vencida', tokenHash: hashInviteToken('t4'), expiresAt: '2026-12-09T00:00:00.000Z' });
    await seed(e, { id: 'revocada', tokenHash: hashInviteToken('t5') });
    await e.repo.revoke('revocada');
    const rows = await e.repo.listPendingSealedByInviter('user-1', NOW);
    expect(rows.map((r) => r.id)).toEqual(['mia']);
    expect(Object.keys(rows[0]!).sort()).toEqual(['createdAt', 'expiresAt', 'id', 'inviterUserId', 'sealed']);
    expect(rows[0]!.sealed.keyVersion).toBe(1);
    expect((await e.repo.listPendingSealedByInviter('user-2', NOW)).map((r) => r.id)).toEqual(['ajena']);
    expect(await e.repo.listPendingSealedByInviter('user-3', NOW)).toEqual([]);
  });

  it('rotateToken con sellado vuelve a cifrar (cura una fila legada sin ciphertext); con null deja el que tenia; rewriteSealed exige PENDING y la version de origen', async () => {
    const e = make();
    await e.repo.insert(record({ id: 'legada' }), null);
    expect(e.raw('legada')).toMatchObject({ ciphertext: null, keyVersion: null });
    const fresh = { ciphertext: new Uint8Array(41).fill(3), keyVersion: 2 };
    expect(await e.repo.rotateToken('legada', hashInviteToken('n1'), addDaysIso(NOW, 7), NOW, fresh)).toBe(true);
    expect(e.raw('legada')).toMatchObject({ keyVersion: 2 });
    expect(Array.from(e.raw('legada')!.ciphertext!)).toEqual(Array.from(fresh.ciphertext));
    expect(await e.repo.rotateToken('legada', hashInviteToken('n2'), addDaysIso(NOW, 7), NOW, null)).toBe(true);
    expect(e.raw('legada')).toMatchObject({ keyVersion: 2 });
    expect(await e.repo.rewriteSealed('legada', 1, SEALED)).toBe(false); // otra version de origen
    expect(await e.repo.rewriteSealed('legada', 2, { ciphertext: new Uint8Array(45).fill(4), keyVersion: 3 })).toBe(true);
    expect(e.raw('legada')).toMatchObject({ keyVersion: 3 });
    await e.repo.revoke('legada');
    expect(await e.repo.rewriteSealed('legada', 3, SEALED)).toBe(false);
    expect(e.raw('legada')).toMatchObject({ ciphertext: null });
  });

  it('purgeBefore borra la fila junto con su ciphertext', async () => {
    const e = make();
    await seed(e, { id: 'p', expiresAt: NOW });
    expect(await e.repo.purgeBefore(addDaysIso(NOW, 1), 10)).toBe(1);
    expect(e.raw('p')).toBeNull();
  });
});

describe('CHECK de la base (SQLite): impide el ciphertext fuera de PENDING y los pares incoherentes por construccion', () => {
  it('UPDATE a CONSUMED/REVOKED/EXPIRED sin limpiar el ciphertext falla; ciphertext sin version, version 0 o largo fuera de 29..282 fallan', async () => {
    db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const repo = sqliteEmailInvitationRepository(db);
    await repo.insert(record(), SEALED);
    for (const status of ['CONSUMED', 'REVOKED', 'EXPIRED']) expect(() => db!.prepare('UPDATE email_invitations SET status = ? WHERE id = ?').run(status, 'inv-1'), status).toThrow(/CHECK/);
    expect(() => db!.prepare('UPDATE email_invitations SET email_key_version = NULL WHERE id = ?').run('inv-1')).toThrow(/CHECK/);
    expect(() => db!.prepare('UPDATE email_invitations SET email_key_version = 0 WHERE id = ?').run('inv-1')).toThrow(/CHECK/);
    expect(() => db!.prepare('UPDATE email_invitations SET email_ciphertext = ? WHERE id = ?').run(Buffer.alloc(28), 'inv-1')).toThrow(/CHECK/);
    expect(() => db!.prepare('UPDATE email_invitations SET email_ciphertext = ? WHERE id = ?').run(Buffer.alloc(283), 'inv-1')).toThrow(/CHECK/);
    await expect(repo.insert(record({ id: 'x', tokenHash: hashInviteToken('x'), status: 'REVOKED' }), SEALED)).rejects.toThrow(/CHECK/);
    await expect(repo.insert(record({ id: 'y', tokenHash: hashInviteToken('y') }), { ciphertext: BLOB, keyVersion: 0 })).rejects.toThrow(/CHECK/);
    // la migracion no toco datos previos: una fila insertada sin ciphertext (como las previas a 0.2.0) es valida
    await repo.insert(record({ id: 'legada', tokenHash: hashInviteToken('l') }), null);
    expect(db.prepare("SELECT email_ciphertext FROM email_invitations WHERE id = 'legada'").pluck().get()).toBeNull();
  });
  it('la memoria rechaza el ciphertext de una fila no PENDING igual que el CHECK', async () => {
    await expect(memoryEmailInvitationRepository({}).insert(record({ status: 'CONSUMED' }), SEALED)).rejects.toThrow(/CHECK/);
  });
});

describe('PostgreSQL (por su SQL: sin base real en este entorno)', () => {
  interface Call { readonly sql: string; readonly params: readonly unknown[] }
  const fake = (): { calls: Call[]; repo: EmailInvitationRepositoryPort } => {
    const calls: Call[] = [];
    const client = {
      async query(sql: string, params: readonly unknown[] = []) {
        calls.push({ sql, params });
        return { rows: [], rowCount: 1 };
      },
    };
    return { calls, repo: postgresEmailInvitationRepository(client as never) };
  };
  const sqlOf = (calls: Call[]): string[] => calls.map((c) => c.sql.replace(/\s+/g, ' '));

  it('M-2: cada UPDATE que sale de PENDING (revoke, consume, revokePendingByInviter, retireOtherKeyVersions, expireDue, anonymizeForUser) anula ciphertext y version en la MISMA sentencia', async () => {
    const { calls, repo } = fake();
    await repo.revoke('a');
    await repo.consume('a', 'u', NOW);
    await repo.revokePendingByInviter('u');
    await repo.retireOtherKeyVersions(2);
    await repo.expireDue(NOW);
    await repo.anonymizeForUser('u', 'p');
    const [revoke, consume, revokeAll, retire, expire, anonymize] = sqlOf(calls);
    for (const sql of [revoke, consume, revokeAll, retire, expire]) expect(sql).toMatch(/SET status = '(REVOKED|CONSUMED|EXPIRED)'.*email_ciphertext = NULL, email_key_version = NULL/);
    expect(retire).toContain("email_hash_version <> $1"); // el UPDATE masivo de la rotacion de HMAC
    expect(anonymize).toMatch(/email_ciphertext = CASE WHEN status = 'PENDING' AND inviter_user_id = \$1 THEN NULL/);
    expect(anonymize).toMatch(/email_key_version = CASE WHEN status = 'PENDING' AND inviter_user_id = \$1 THEN NULL/);
  });

  it('M-3: ninguna lectura generica incluye email_ciphertext; la dedicada filtra titular, PENDING, vigencia y ciphertext en SQL; insert y rotateToken llevan el blob como Buffer', async () => {
    const { calls, repo } = fake();
    await repo.findById('a');
    await repo.findByTokenHash('h');
    await repo.findByConsumer('u');
    await repo.findActiveByInviterAndEmail('u', 'h', NOW);
    await repo.listPendingSealedByInviter('u', NOW);
    await repo.insert(record(), SEALED);
    await repo.rotateToken('a', 'h', NOW, NOW, SEALED);
    await repo.rewriteSealed('a', 1, SEALED);
    const sql = sqlOf(calls);
    for (const generic of sql.slice(0, 4)) expect(generic).not.toContain('email_ciphertext');
    expect(sql.slice(0, 4).join(' ')).not.toMatch(/SELECT \*/);
    expect(sql[4]).toMatch(/WHERE inviter_user_id = \$1 AND status = 'PENDING' AND expires_at > \$2 AND email_ciphertext IS NOT NULL/);
    expect(sql[4]).not.toMatch(/token_hash|email_hash/);
    expect(Buffer.isBuffer(calls[5]!.params[15])).toBe(true);
    expect(calls[5]!.params[16]).toBe(1);
    expect(Buffer.isBuffer(calls[6]!.params[4])).toBe(true);
    expect(sql[7]).toMatch(/WHERE id = \$3 AND status = 'PENDING' AND email_key_version = \$4/);
  });

  it('la migracion de PostgreSQL impone el CHECK de ciclo de vida y de par (texto identico al de SQLite) y es aditiva (solo ALTER ... ADD)', () => {
    const pg = readFileSync(new URL('../../../src/infrastructure/persistence/postgres/migrations/0076_email_invitations_ciphertext_023.sql', import.meta.url), 'utf8');
    const lite = readFileSync(new URL('../../../src/infrastructure/persistence/sqlite/migrations/0080_email_invitations_ciphertext_023.sql', import.meta.url), 'utf8');
    const statements = (text: string): string[] => text.split('\n').filter((l) => !l.startsWith('--')).join(' ').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    for (const statement of [...statements(pg), ...statements(lite)]) expect(statement).toMatch(/^ALTER TABLE email_invitations ADD /);
    expect(pg).toContain("CHECK (email_ciphertext IS NULL OR (status = 'PENDING' AND length(email_ciphertext) BETWEEN 29 AND 282))");
    expect(lite).toContain("CHECK (email_ciphertext IS NULL OR (status = 'PENDING' AND length(email_ciphertext) BETWEEN 29 AND 282))");
    expect(pg).toContain('CHECK ((email_ciphertext IS NULL) = (email_key_version IS NULL) AND (email_key_version IS NULL OR email_key_version >= 1))');
    expect(pg).toContain('BYTEA');
    expect(pg + lite).not.toMatch(/UPDATE |INSERT |DELETE /); // sin migracion de datos (decision (a) de Neo)
  });
});

describe('M-3 en el codigo: la columna solo la tocan los repositorios de invitaciones, las migraciones y el redactor del logger', () => {
  it('ningun otro archivo de src menciona email_ciphertext', () => {
    const root = fileURLToPath(new URL('../../../src/', import.meta.url));
    const hits = (readdirSync(root, { recursive: true, encoding: 'utf8' }) as string[])
      .filter((name) => /\.(ts|tsx|sql)$/.test(name) && !name.startsWith('generated'))
      .filter((name) => /email_ciphertext|emailCiphertext/.test(readFileSync(`${root}${name}`, 'utf8')))
      .map((name) => `src/${name}`)
      .sort();
    expect(hits).toEqual([
      'src/application/ports/email-invitation.port.ts', // solo en comentarios del contrato del puerto
      'src/infrastructure/http/cloud-logging.ts',
      'src/infrastructure/persistence/postgres/migrations/0076_email_invitations_ciphertext_023.sql',
      'src/infrastructure/persistence/postgres/postgres-email-invitation-repository.ts',
      'src/infrastructure/persistence/sqlite/migrations/0080_email_invitations_ciphertext_023.sql',
      'src/infrastructure/persistence/sqlite/sqlite-email-invitation-repository.ts',
    ]);
  });
  it('COLUMNS de PostgreSQL y SQLite no incluye la columna y ningun SELECT * toca email_invitations', () => {
    for (const file of ['postgres/postgres-email-invitation-repository.ts', 'sqlite/sqlite-email-invitation-repository.ts']) {
      const text = readFileSync(new URL(`../../../src/infrastructure/persistence/${file}`, import.meta.url), 'utf8');
      const columns = /const COLUMNS = '([^']*)'/.exec(text)![1]!;
      expect(columns).not.toMatch(/cipher|key_version/);
      expect(text).not.toMatch(/SELECT \*/);
    }
  });
});
