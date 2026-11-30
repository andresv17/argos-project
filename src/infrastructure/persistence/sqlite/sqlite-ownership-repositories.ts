/**
 * Repositorios SQLite de la co-propiedad (Feature 012, Bloque A, #22): `pet_co_owners`, `owner_requests` y las operaciones de propiedad de `pets` (`ownership_version`).
 * Mismo contrato que PostgreSQL y memoria (los tres pasan las mismas pruebas de paridad). `BEGIN IMMEDIATE` (SqliteUnitOfWork) ya es el bloqueo por mascota (REQ-OWN12-011).
 *
 * @implements REQ-OWN12-001, REQ-OWN12-004, REQ-OWN12-011, NFR-012-006, NFR-012-008, STATE-COOWN12-001, STATE-OWNREQ12-001
 */

import type { CoOwnerPatch, CoOwnerRepositoryPort, CoOwnerUnresolvedRecord, CoOwnerUnresolvedRepositoryPort, OwnerRequestRecord, OwnerRequestRepositoryPort, OwnerRequestSoloRecord } from '../../../application/ports/co-ownership.port.ts';
import type { OwnershipState } from '../../../application/ports/repositories.port.ts';
import { CO_OWNER_COLUMNS, OWNER_REQUEST_COLUMNS, TERMINAL_CO_OWNER_STATUSES, coOwnerParams, mentionsUser, ownerRequestParams, scrubUserFromRequest, toCoOwnerRecord, toOwnerRequestRecord, type SqlRow } from '../ownership-rows.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

const placeholders = (n: number): string => Array.from({ length: n }, () => '?').join(', ');

export function sqliteCoOwnerRepository(db: SqliteDatabase): CoOwnerRepositoryPort {
  const ofPet = db.prepare<[string], SqlRow>(`SELECT ${CO_OWNER_COLUMNS} FROM pet_co_owners WHERE pet_id = ? ORDER BY invited_at, id`);
  const byId = db.prepare<[string], SqlRow>(`SELECT ${CO_OWNER_COLUMNS} FROM pet_co_owners WHERE id = ?`);
  const ofUser = db.prepare<[string], SqlRow>(`SELECT ${CO_OWNER_COLUMNS} FROM pet_co_owners WHERE user_id = ? ORDER BY invited_at, id`);
  const insert = db.prepare(`INSERT INTO pet_co_owners (${CO_OWNER_COLUMNS}) VALUES (${placeholders(13)})`);
  const transition = db.prepare(
    `UPDATE pet_co_owners SET status = ?, joined_at = CASE WHEN ? = 1 THEN ? ELSE joined_at END, left_at = CASE WHEN ? = 1 THEN ? ELSE left_at END,
       promotion_kind = CASE WHEN ? = 1 THEN ? ELSE promotion_kind END, version = version + 1 WHERE id = ? AND status = ?`,
  );
  const ack = db.prepare("UPDATE pet_co_owners SET promotion_notice_ack_at = ?, version = version + 1 WHERE id = ? AND status = 'PROMOTED' AND promotion_notice_ack_at IS NULL");
  const scrubUser = db.prepare('UPDATE pet_co_owners SET user_pseudonym = ?, user_id = NULL, version = version + 1 WHERE user_id = ?');
  const scrubInviter = db.prepare('UPDATE pet_co_owners SET invited_by_user_id = NULL WHERE invited_by_user_id = ?');
  const purge = db.prepare(`DELETE FROM pet_co_owners WHERE status IN (${placeholders(TERMINAL_CO_OWNER_STATUSES.length)}) AND COALESCE(left_at, expires_at) < ?`);
  const purgeUnrealized = db.prepare(
    `DELETE FROM pet_co_owners WHERE (status IN ('DECLINED', 'CANCELLED', 'EXPIRED') AND COALESCE(left_at, expires_at) < ?) OR (status = 'INVITED' AND expires_at < ?)`,
  );
  return {
    async purgeUnrealizedInvitationsBefore(cutoffExclusive) {
      return purgeUnrealized.run(cutoffExclusive, cutoffExclusive).changes;
    },
    async listByPet(petId) {
      return ofPet.all(petId).map(toCoOwnerRecord);
    },
    async findById(id) {
      const row = byId.get(id);
      return row === undefined ? null : toCoOwnerRecord(row);
    },
    async listByUser(userId) {
      return ofUser.all(userId).map(toCoOwnerRecord);
    },
    async insert(row) {
      insert.run(...coOwnerParams(row));
    },
    async transition(id, expectedStatus, patch: CoOwnerPatch) {
      const has = (value: unknown): number => (value === undefined ? 0 : 1);
      return transition.run(patch.status, has(patch.joinedAt), patch.joinedAt ?? null, has(patch.leftAt), patch.leftAt ?? null, has(patch.promotionKind), patch.promotionKind ?? null, id, expectedStatus).changes === 1;
    },
    async acknowledgePromotion(id, at) {
      return ack.run(at, id).changes === 1;
    },
    async pseudonymizeUser(userId, pseudonym) {
      scrubUser.run(pseudonym, userId);
      scrubInviter.run(userId);
    },
    async purgeTerminalBefore(cutoffExclusive) {
      return purge.run(...TERMINAL_CO_OWNER_STATUSES, cutoffExclusive).changes;
    },
  };
}

const UNRESOLVED_COLUMNS = 'id, pet_id, inviter_user_id, username_typed, created_at, expires_at, cancelled_at';
const toUnresolved = (row: SqlRow): CoOwnerUnresolvedRecord => ({
  id: String(row['id']),
  petId: String(row['pet_id']),
  inviterUserId: String(row['inviter_user_id']),
  usernameTyped: String(row['username_typed']),
  createdAt: String(row['created_at']),
  expiresAt: String(row['expires_at']),
  cancelledAt: row['cancelled_at'] === null || row['cancelled_at'] === undefined ? null : String(row['cancelled_at']),
});

/** Filas salientes uniformes de co-propiedad (015, Bloque C): ver `data-model.md`. @implements REQ-INV15-002, INV-INV15-001, EDGE-015-056, NFR-015-002 */
export function sqliteCoOwnerUnresolvedRepository(db: SqliteDatabase): CoOwnerUnresolvedRepositoryPort {
  const insert = db.prepare(`INSERT INTO co_owner_invitation_unresolved (${UNRESOLVED_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const ofPet = db.prepare<[string], SqlRow>(`SELECT ${UNRESOLVED_COLUMNS} FROM co_owner_invitation_unresolved WHERE pet_id = ? ORDER BY created_at, id`);
  const all = db.prepare<[], SqlRow>(`SELECT ${UNRESOLVED_COLUMNS} FROM co_owner_invitation_unresolved ORDER BY created_at, id`);
  const cancel = db.prepare('UPDATE co_owner_invitation_unresolved SET cancelled_at = ? WHERE id = ? AND pet_id = ? AND cancelled_at IS NULL');
  const removeForInviter = db.prepare('DELETE FROM co_owner_invitation_unresolved WHERE inviter_user_id = ?');
  const purge = db.prepare('DELETE FROM co_owner_invitation_unresolved WHERE MIN(expires_at, COALESCE(cancelled_at, expires_at)) < ?');
  return {
    async insert(row) {
      insert.run(row.id, row.petId, row.inviterUserId, row.usernameTyped, row.createdAt, row.expiresAt, row.cancelledAt);
    },
    async listByPet(petId) {
      return ofPet.all(petId).map(toUnresolved);
    },
    async listAll() {
      return all.all().map(toUnresolved);
    },
    async cancel(petId, id, at) {
      return cancel.run(at, id, petId).changes === 1;
    },
    async deleteForInviter(userId) {
      removeForInviter.run(userId);
    },
    async purgeBefore(cutoffExclusive) {
      return purge.run(cutoffExclusive).changes;
    },
  };
}

export function sqliteOwnerRequestRepository(db: SqliteDatabase): OwnerRequestRepositoryPort {
  const ofPet = db.prepare<[string], SqlRow>(`SELECT ${OWNER_REQUEST_COLUMNS} FROM owner_requests WHERE pet_id = ? ORDER BY created_at, id`);
  const ofPets = db.prepare<[string], SqlRow>(`SELECT ${OWNER_REQUEST_COLUMNS} FROM owner_requests WHERE pet_id IN (SELECT value FROM json_each(?)) ORDER BY created_at, id`);
  const all = db.prepare<[], SqlRow>(`SELECT ${OWNER_REQUEST_COLUMNS} FROM owner_requests ORDER BY created_at, id`);
  const openDisputes = db.prepare<[string], SqlRow>(`SELECT ${OWNER_REQUEST_COLUMNS} FROM owner_requests WHERE action = 'CHIP_DISPUTE' AND status = 'UNDER_REVIEW' AND sla_due_at IS NOT NULL AND expires_at > ? ORDER BY sla_due_at, id`);
  const ofRequester = db.prepare<[string], SqlRow>(`SELECT ${OWNER_REQUEST_COLUMNS} FROM owner_requests WHERE requester_user_id = ? ORDER BY created_at, id`);
  const byId = db.prepare<[string], SqlRow>(`SELECT ${OWNER_REQUEST_COLUMNS} FROM owner_requests WHERE id = ?`);
  const insert = db.prepare(`INSERT INTO owner_requests (${OWNER_REQUEST_COLUMNS}) VALUES (${placeholders(39)})`);
  const update = db.prepare(
    `UPDATE owner_requests SET status = ?, approver_set = ?, approvals = ?, rejected_by = ?, rejected_by_pseudonym = ?, message = ?, decided_at = ?, stale_reason = ?, target_username_sealed = ?,
       target_response = ?, requester_user_id = ?, requester_pseudonym = ?, target_user_id = ?, frozen_until = ?, freeze_extended_at = ?, sla_due_at = ?, escalated_at = ?, resolved_at = ?,
       resolution = ?, moot_reason = ?, resolved_by_user_id = ?, second_approver_user_id = ?, executes_after = ?, resolved_by_admin_id = ?, second_approver_admin_id = ?, resolved_by_person_id = ?,
       second_approver_person_id = ?, second_approved_at = ?, version = version + 1 WHERE id = ? AND status = ?`,
  );
  const deleteById = db.prepare('DELETE FROM owner_requests WHERE id = ?');
  const soloById = db.prepare<[string], SqlRow>('SELECT solo_state, solo_outcome, solo_enabled_at, solo_executes_after, solo_enabled_by_admin_id, solo_enable_count, solo_cancelled_at FROM owner_requests WHERE id = ?');
  const saveSolo = db.prepare(
    'UPDATE owner_requests SET solo_state = ?, solo_outcome = ?, solo_enabled_at = ?, solo_executes_after = ?, solo_enabled_by_admin_id = ?, solo_enable_count = ?, solo_cancelled_at = ?, version = version + 1 WHERE id = ?',
  );
  const reserved = db.prepare<[string, string], { id: string }>("SELECT id FROM owner_requests WHERE chip_hmac = ? AND action = 'CHIP_DISPUTE' AND dispute_reason = 'CHIP_APPROPRIATION' AND status = 'UNDER_REVIEW' AND expires_at > ? LIMIT 1");
  const ofChip = db.prepare<[string], SqlRow>(`SELECT ${OWNER_REQUEST_COLUMNS} FROM owner_requests WHERE chip_hmac = ? ORDER BY created_at, id`);
  const mentioning = db.prepare<[string, string, string, string, string, string, string], SqlRow>(
    `SELECT ${OWNER_REQUEST_COLUMNS} FROM owner_requests WHERE requester_user_id = ? OR target_user_id = ? OR rejected_by = ? OR resolved_by_user_id = ? OR second_approver_user_id = ? OR approver_set LIKE ? OR approvals LIKE ?`,
  );
  return {
    async findSolo(id) {
      const row = soloById.get(id);
      if (row === undefined) return null;
      return {
        state: (row['solo_state'] as OwnerRequestSoloRecord['state']) ?? null,
        outcome: (row['solo_outcome'] as OwnerRequestSoloRecord['outcome']) ?? null,
        enabledAt: (row['solo_enabled_at'] as string | null) ?? null,
        executesAfter: (row['solo_executes_after'] as string | null) ?? null,
        enabledByAdminId: (row['solo_enabled_by_admin_id'] as string | null) ?? null,
        enableCount: Number(row['solo_enable_count'] ?? 0),
        cancelledAt: (row['solo_cancelled_at'] as string | null) ?? null,
      };
    },
    async saveSolo(id, solo) {
      saveSolo.run(solo.state, solo.outcome, solo.enabledAt, solo.executesAfter, solo.enabledByAdminId, solo.enableCount, solo.cancelledAt, id);
    },
    async listByPet(petId) {
      return ofPet.all(petId).map(toOwnerRequestRecord);
    },
    async listByPets(petIds) {
      return ofPets.all(JSON.stringify([...petIds])).map(toOwnerRequestRecord);
    },
    async listByRequester(userId) {
      return ofRequester.all(userId).map(toOwnerRequestRecord);
    },
    async listAll() {
      return all.all().map(toOwnerRequestRecord);
    },
    async listOpenDisputes(now) {
      return openDisputes.all(now).map(toOwnerRequestRecord);
    },
    async findById(id) {
      const row = byId.get(id);
      return row === undefined ? null : toOwnerRequestRecord(row);
    },
    async insert(row) {
      insert.run(...ownerRequestParams(row));
    },
    async update(row: OwnerRequestRecord, expectedStatus) {
      return (
        update.run(
          row.status, JSON.stringify(row.approverSet), JSON.stringify(row.approvals), row.rejectedBy, row.rejectedByPseudonym, row.message, row.decidedAt, row.staleReason, row.targetUsernameSealed,
          row.targetResponse, row.requesterUserId, row.requesterPseudonym, row.targetUserId, row.frozenUntil, row.freezeExtendedAt, row.slaDueAt, row.escalatedAt, row.resolvedAt,
          row.resolution, row.mootReason, row.resolvedByUserId, row.secondApproverUserId, row.executesAfter, row.resolvedByAdminId ?? null, row.secondApproverAdminId ?? null, row.resolvedByPersonId ?? null,
          row.secondApproverPersonId ?? null, row.secondApprovedAt ?? null, row.id, expectedStatus,
        ).changes === 1
      );
    },
    async pseudonymizeUser(userId, pseudonym) {
      const like = `%${userId}%`;
      for (const raw of mentioning.all(userId, userId, userId, userId, userId, like, like)) {
        const row = toOwnerRequestRecord(raw);
        if (!mentionsUser(row, userId)) continue;
        const next = scrubUserFromRequest(row, userId, pseudonym);
        // Seudonimización dentro de la fila SIN la guarda de estado (cualquier estado conserva la identidad en claro cero).
        db.prepare(
          `UPDATE owner_requests SET requester_user_id = ?, requester_pseudonym = ?, target_user_id = ?, rejected_by = ?, rejected_by_pseudonym = ?, resolved_by_user_id = ?, second_approver_user_id = ?, approver_set = ?, approvals = ? WHERE id = ?`,
        ).run(next.requesterUserId, next.requesterPseudonym, next.targetUserId, next.rejectedBy, next.rejectedByPseudonym, next.resolvedByUserId, next.secondApproverUserId, JSON.stringify(next.approverSet), JSON.stringify(next.approvals), row.id);
      }
    },
    async hasOpenChipReservation(chipHmac, nowIso) {
      return reserved.get(chipHmac, nowIso) !== undefined;
    },
    async listByChipHmac(chipHmac) {
      return ofChip.all(chipHmac).map(toOwnerRequestRecord);
    },
    async deleteByIds(ids) {
      let removed = 0;
      for (const id of ids) removed += deleteById.run(id).changes;
      return removed;
    },
  };
}

/** Operaciones de propiedad de `pets` (SQLite). */
export function sqliteOwnershipOps(db: SqliteDatabase) {
  const find = db.prepare<[string], { owner_user_id: string; ownership_version: number }>('SELECT owner_user_id, ownership_version FROM pets WHERE id = ?');
  const cas = db.prepare(
    "UPDATE pets SET owner_user_id = ?, data = json_set(data, '$.ownerUserId', ?), ownership_version = ownership_version + 1 WHERE id = ? AND owner_user_id = ? AND ownership_version = ?",
  );
  const bump = db.prepare('UPDATE pets SET ownership_version = ownership_version + 1 WHERE id = ? AND ownership_version = ?');
  const holder = db.prepare<[string], { id: string; owner_user_id: string }>('SELECT id, owner_user_id FROM pets WHERE microchip_id = ? LIMIT 1');
  const toState = (row: { owner_user_id: string; ownership_version: number } | undefined): OwnershipState | null => (row === undefined ? null : { ownerUserId: row.owner_user_id, ownershipVersion: row.ownership_version });
  return {
    async findOwnership(petId: string): Promise<OwnershipState | null> {
      return toState(find.get(petId));
    },
    async findOwnershipForUpdate(petId: string): Promise<OwnershipState | null> {
      return toState(find.get(petId)); // BEGIN IMMEDIATE ya es el candado (REQ-OWN12-011)
    },
    async compareAndSetOwner(petId: string, expectedOwnerUserId: string, expectedOwnershipVersion: number, newOwnerUserId: string): Promise<number> {
      return cas.run(newOwnerUserId, newOwnerUserId, petId, expectedOwnerUserId, expectedOwnershipVersion).changes;
    },
    async bumpOwnershipVersion(petId: string, expectedOwnershipVersion: number): Promise<number> {
      return bump.run(petId, expectedOwnershipVersion).changes;
    },
    async findMicrochipHolder(microchipId: string): Promise<{ petId: string; ownerUserId: string } | null> {
      const row = holder.get(microchipId);
      return row === undefined ? null : { petId: row.id, ownerUserId: row.owner_user_id };
    },
  };
}
