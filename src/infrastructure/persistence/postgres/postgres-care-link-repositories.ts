/**
 * Repositorios PostgreSQL del enlace temporal de cuidador (Feature 015, Bloque E, GH #90; T2055): `care_links`, `care_link_routine_optins` y `care_link_audit` (migración 0040). Mismo contrato que SQLite y memoria. SQL siempre parametrizado con `$n`.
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
import type { PoolClientLike } from './postgres-database.ts';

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
const REVOKE_BY_ID = 'UPDATE care_links SET revoked_at = $1, revoked_by_user_id = $2, revoke_reason = $3, version = version + 1 WHERE id = $4 AND revoked_at IS NULL';

export function postgresCareLinkRepository(client: PoolClientLike): CareLinkRepositoryPort {
  const revokeAll = async (rows: Row[], r: { revokedAt: string; revokedByUserId: string | null; reason: string }): Promise<CareLinkRecord[]> => {
    const out: CareLinkRecord[] = [];
    for (const link of rows.map(toLink)) {
      await client.query(REVOKE_BY_ID, [r.revokedAt, r.revokedByUserId, r.reason, link.id]);
      out.push({ ...link, revokedAt: r.revokedAt, revokedByUserId: r.revokedByUserId, revokeReason: r.reason as CareLinkRecord['revokeReason'], version: link.version + 1 });
    }
    return out;
  };
  return {
    async insert(l) {
      await client.query(`INSERT INTO care_links (${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`, [
        l.id, l.petId, l.tokenHash, l.label, l.createdByUserId, l.createdAt, l.expiresAt, l.revokedAt, l.revokedByUserId, l.revokeReason, l.version,
      ]);
    },
    async findById(petId, id) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM care_links WHERE id = $1 AND pet_id = $2`, [id, petId]);
      return rows[0] === undefined ? null : toLink(rows[0]);
    },
    async findByTokenHash(tokenHash) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM care_links WHERE token_hash = $1`, [tokenHash]);
      return rows[0] === undefined ? null : toLink(rows[0]);
    },
    async listByPet(petId) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM care_links WHERE pet_id = $1 ORDER BY created_at, id`, [petId]);
      return rows.map(toLink);
    },
    async countActive(petId, now) {
      const { rows } = await client.query('SELECT COUNT(*) AS n FROM care_links WHERE pet_id = $1 AND revoked_at IS NULL AND expires_at > $2', [petId, now]);
      return Number(rows[0]!['n']);
    },
    async revoke(petId, id, r) {
      const result = await client.query(
        'UPDATE care_links SET revoked_at = $1, revoked_by_user_id = $2, revoke_reason = $3, version = version + 1 WHERE id = $4 AND pet_id = $5 AND revoked_at IS NULL',
        [r.revokedAt, r.revokedByUserId, r.reason, id, petId],
      );
      return (result.rowCount ?? 0) > 0;
    },
    async revokeActiveOfCreatorOnPet(petId, userId, r) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM care_links WHERE pet_id = $1 AND created_by_user_id = $2 AND revoked_at IS NULL AND expires_at > $3 ORDER BY id FOR UPDATE`, [petId, userId, r.revokedAt]);
      return revokeAll(rows, r);
    },
    async revokeActiveOfCreator(userId, r, now) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM care_links WHERE created_by_user_id = $1 AND revoked_at IS NULL AND expires_at > $2 ORDER BY id FOR UPDATE`, [userId, now]);
      return revokeAll(rows, r);
    },
    async revokeActiveOfPet(petId, r, now) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM care_links WHERE pet_id = $1 AND revoked_at IS NULL AND expires_at > $2 ORDER BY id FOR UPDATE`, [petId, now]);
      return revokeAll(rows, r);
    },
    async listPurgeableIds(cutoff, limit) {
      const { rows } = await client.query('SELECT id FROM care_links WHERE LEAST(expires_at, COALESCE(revoked_at, expires_at)) <= $1 ORDER BY id LIMIT $2', [cutoff, limit]);
      return rows.map((r) => String(r['id']));
    },
    async deleteByIds(ids) {
      if (ids.length === 0) return 0;
      const result = await client.query('DELETE FROM care_links WHERE id = ANY($1::text[])', [[...ids]]);
      return result.rowCount ?? 0;
    },
  };
}

export function postgresCareLinkRoutineOptInRepository(client: PoolClientLike): CareLinkRoutineOptInRepositoryPort {
  const toOptIn = (r: Row): CareLinkRoutineOptInRecord => ({ routineId: String(r['routine_id']), enabledByUserId: text(r['enabled_by_user_id']), enabledAt: String(r['enabled_at']) });
  return {
    async enable(row) {
      await client.query('INSERT INTO care_link_routine_optins (routine_id, enabled_by_user_id, enabled_at) VALUES ($1, $2, $3) ON CONFLICT (routine_id) DO NOTHING', [row.routineId, row.enabledByUserId, row.enabledAt]);
    },
    async disable(routineId) {
      const result = await client.query('DELETE FROM care_link_routine_optins WHERE routine_id = $1', [routineId]);
      return (result.rowCount ?? 0) > 0;
    },
    async find(routineId) {
      const { rows } = await client.query('SELECT routine_id, enabled_by_user_id, enabled_at FROM care_link_routine_optins WHERE routine_id = $1', [routineId]);
      return rows[0] === undefined ? null : toOptIn(rows[0]);
    },
    async listByPet(petId) {
      const { rows } = await client.query(
        'SELECT o.routine_id, o.enabled_by_user_id, o.enabled_at FROM care_link_routine_optins o JOIN care_routines r ON r.id = o.routine_id WHERE r.pet_id = $1 ORDER BY o.enabled_at, o.routine_id',
        [petId],
      );
      return rows.map(toOptIn);
    },
  };
}

export function postgresCareLinkAuditRepository(client: PoolClientLike): CareLinkAuditRepositoryPort {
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
  return {
    async record(a) {
      await client.query(`INSERT INTO care_link_audit (${columns}) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (link_id, event) DO NOTHING`, [a.linkId, a.event, a.petId, a.actorUserId, a.occurredAt, a.expiresAt, a.revokeReason]);
    },
    async recordExpired(now) {
      const result = await client.query(
        `INSERT INTO care_link_audit (${columns}) SELECT id, 'EXPIRED', pet_id, NULL, expires_at, expires_at, NULL FROM care_links WHERE revoked_at IS NULL AND expires_at <= $1 ON CONFLICT (link_id, event) DO NOTHING`,
        [now],
      );
      return result.rowCount ?? 0;
    },
    async listByLink(linkId) {
      const { rows } = await client.query(`SELECT ${columns} FROM care_link_audit WHERE link_id = $1 ORDER BY occurred_at, event`, [linkId]);
      return rows.map(toAudit);
    },
    async purgeBefore(before) {
      const result = await client.query('DELETE FROM care_link_audit WHERE occurred_at < $1', [before]);
      return result.rowCount ?? 0;
    },
  };
}
