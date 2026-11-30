/**
 * Repositorios SQLite del enlace temporal de cuidador (Feature 015, Bloque E, GH #90; T2055): `care_links`, `care_link_routine_optins` y `care_link_audit` (migración 0044). Mismo contrato que PostgreSQL y memoria.
 * Estado derivado (ADR-015-07): ninguna consulta lee una columna de estado; la vigencia se compara con el `now` que llega por parámetro (reloj del servidor). La traza solo guarda `care_links.id` (N-1).
 *
 * @implements REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, REQ-ENL15-009, INV-ENL15-003, ADR-015-07, NFR-015-002, MAG-E-01
 */
import type {
  CareLinkAuditRecord,
  CareLinkAuditRepositoryPort,
  CareLinkRecord,
  CareLinkRepositoryPort,
  CareLinkRoutineOptInRecord,
  CareLinkRoutineOptInRepositoryPort,
} from '../../../application/ports/care-link.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

type Row = Record<string, unknown>;

const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

const toLink = (r: Row): CareLinkRecord => ({
  id: String(r['id']),
  petId: String(r['pet_id']),
  tokenHash: String(r['token_hash']),
  label: String(r['label']),
  createdByUserId: text(r['created_by_user_id']),
  createdAt: String(r['created_at']),
  expiresAt: String(r['expires_at']),
  revokedAt: text(r['revoked_at']),
  revokedByUserId: text(r['revoked_by_user_id']),
  revokeReason: text(r['revoke_reason']) as CareLinkRecord['revokeReason'],
  version: Number(r['version']),
});

const COLUMNS = 'id, pet_id, token_hash, label, created_by_user_id, created_at, expires_at, revoked_at, revoked_by_user_id, revoke_reason, version';

export function sqliteCareLinkRepository(db: SqliteDatabase): CareLinkRepositoryPort {
  const insert = db.prepare(`INSERT INTO care_links (${COLUMNS}) VALUES (${COLUMNS.split(',').map(() => '?').join(', ')})`);
  const byId = db.prepare<[string, string], Row>(`SELECT ${COLUMNS} FROM care_links WHERE id = ? AND pet_id = ?`);
  const byHash = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM care_links WHERE token_hash = ?`);
  const ofPet = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM care_links WHERE pet_id = ? ORDER BY created_at, id`);
  const count = db.prepare<[string, string], { n: number }>('SELECT COUNT(*) AS n FROM care_links WHERE pet_id = ? AND revoked_at IS NULL AND expires_at > ?');
  const revokeOne = db.prepare('UPDATE care_links SET revoked_at = ?, revoked_by_user_id = ?, revoke_reason = ?, version = version + 1 WHERE id = ? AND pet_id = ? AND revoked_at IS NULL');
  const revokeById = db.prepare('UPDATE care_links SET revoked_at = ?, revoked_by_user_id = ?, revoke_reason = ?, version = version + 1 WHERE id = ? AND revoked_at IS NULL');
  const activeOfCreatorOnPet = db.prepare<[string, string, string], Row>(`SELECT ${COLUMNS} FROM care_links WHERE pet_id = ? AND created_by_user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY id`);
  const activeOfCreator = db.prepare<[string, string], Row>(`SELECT ${COLUMNS} FROM care_links WHERE created_by_user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY id`);
  const activeOfPet = db.prepare<[string, string], Row>(`SELECT ${COLUMNS} FROM care_links WHERE pet_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY id`);
  const purgeable = db.prepare<[string, number], { id: string }>('SELECT id FROM care_links WHERE min(expires_at, COALESCE(revoked_at, expires_at)) <= ? ORDER BY id LIMIT ?');
  const revokeAll = (rows: Row[], reason: { revokedAt: string; revokedByUserId: string | null; reason: string }): CareLinkRecord[] =>
    rows.map(toLink).map((link) => {
      revokeById.run(reason.revokedAt, reason.revokedByUserId, reason.reason, link.id);
      return { ...link, revokedAt: reason.revokedAt, revokedByUserId: reason.revokedByUserId, revokeReason: reason.reason as CareLinkRecord['revokeReason'], version: link.version + 1 };
    });
  return {
    async insert(l) {
      insert.run(l.id, l.petId, l.tokenHash, l.label, l.createdByUserId, l.createdAt, l.expiresAt, l.revokedAt, l.revokedByUserId, l.revokeReason, l.version);
    },
    async findById(petId, id) {
      const row = byId.get(id, petId);
      return row === undefined ? null : toLink(row);
    },
    async findByTokenHash(tokenHash) {
      const row = byHash.get(tokenHash);
      return row === undefined ? null : toLink(row);
    },
    async listByPet(petId) {
      return ofPet.all(petId).map(toLink);
    },
    async countActive(petId, now) {
      return count.get(petId, now)!.n;
    },
    async revoke(petId, id, r) {
      return revokeOne.run(r.revokedAt, r.revokedByUserId, r.reason, id, petId).changes > 0;
    },
    async revokeActiveOfCreatorOnPet(petId, userId, r) {
      return revokeAll(activeOfCreatorOnPet.all(petId, userId, r.revokedAt), r);
    },
    async revokeActiveOfCreator(userId, r, now) {
      return revokeAll(activeOfCreator.all(userId, now), r);
    },
    async revokeActiveOfPet(petId, r, now) {
      return revokeAll(activeOfPet.all(petId, now), r);
    },
    async listPurgeableIds(cutoff, limit) {
      return purgeable.all(cutoff, limit).map((r) => r.id);
    },
    async deleteByIds(ids) {
      if (ids.length === 0) return 0;
      return Number(db.prepare(`DELETE FROM care_links WHERE id IN (${ids.map(() => '?').join(', ')})`).run(...ids).changes);
    },
  };
}

export function sqliteCareLinkRoutineOptInRepository(db: SqliteDatabase): CareLinkRoutineOptInRepositoryPort {
  const toOptIn = (r: Row): CareLinkRoutineOptInRecord => ({ routineId: String(r['routine_id']), enabledByUserId: text(r['enabled_by_user_id']), enabledAt: String(r['enabled_at']) });
  const enable = db.prepare('INSERT INTO care_link_routine_optins (routine_id, enabled_by_user_id, enabled_at) VALUES (?, ?, ?) ON CONFLICT (routine_id) DO NOTHING');
  const disable = db.prepare('DELETE FROM care_link_routine_optins WHERE routine_id = ?');
  const one = db.prepare<[string], Row>('SELECT routine_id, enabled_by_user_id, enabled_at FROM care_link_routine_optins WHERE routine_id = ?');
  const ofPet = db.prepare<[string], Row>(
    'SELECT o.routine_id, o.enabled_by_user_id, o.enabled_at FROM care_link_routine_optins o JOIN care_routines r ON r.id = o.routine_id WHERE r.pet_id = ? ORDER BY o.enabled_at, o.routine_id',
  );
  return {
    async enable(row) {
      enable.run(row.routineId, row.enabledByUserId, row.enabledAt);
    },
    async disable(routineId) {
      return disable.run(routineId).changes > 0;
    },
    async find(routineId) {
      const row = one.get(routineId);
      return row === undefined ? null : toOptIn(row);
    },
    async listByPet(petId) {
      return ofPet.all(petId).map(toOptIn);
    },
  };
}

export function sqliteCareLinkAuditRepository(db: SqliteDatabase): CareLinkAuditRepositoryPort {
  const columns = 'link_id, event, pet_id, actor_user_id, occurred_at, expires_at, revoke_reason';
  const toAudit = (r: Row): CareLinkAuditRecord => ({
    linkId: String(r['link_id']),
    event: r['event'] as CareLinkAuditRecord['event'],
    petId: String(r['pet_id']),
    actorUserId: text(r['actor_user_id']),
    occurredAt: String(r['occurred_at']),
    expiresAt: text(r['expires_at']),
    revokeReason: text(r['revoke_reason']) as CareLinkAuditRecord['revokeReason'],
  });
  const record = db.prepare(`INSERT INTO care_link_audit (${columns}) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (link_id, event) DO NOTHING`);
  const expired = db.prepare(
    `INSERT INTO care_link_audit (${columns}) SELECT id, 'EXPIRED', pet_id, NULL, expires_at, expires_at, NULL FROM care_links WHERE revoked_at IS NULL AND expires_at <= ? ON CONFLICT (link_id, event) DO NOTHING`,
  );
  const ofLink = db.prepare<[string], Row>(`SELECT ${columns} FROM care_link_audit WHERE link_id = ? ORDER BY occurred_at, event`);
  const purge = db.prepare('DELETE FROM care_link_audit WHERE occurred_at < ?');
  return {
    async record(a) {
      record.run(a.linkId, a.event, a.petId, a.actorUserId, a.occurredAt, a.expiresAt, a.revokeReason);
    },
    async recordExpired(now) {
      return Number(expired.run(now).changes);
    },
    async listByLink(linkId) {
      return ofLink.all(linkId).map(toAudit);
    },
    async purgeBefore(before) {
      return Number(purge.run(before).changes);
    },
  };
}
