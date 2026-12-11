/**
 * Repositorio SQLite de `pet_finder_contacts` (023, Bloque G, T3653; migracion 0071). Mismo contrato que PostgreSQL y memoria. SQL siempre parametrizado.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-003, REQ-QRC23-004
 */
import type { FinderContactRecord, FinderContactRepositoryPort } from '../../../application/ports/finder-contact.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

type Row = Record<string, unknown>;
const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

export const FINDER_CONTACT_COLUMNS = 'id, pet_id, display_name, contact, note, created_at, expires_at, read_at, limit_key';
export const toFinderContact = (r: Row): FinderContactRecord => ({
  id: String(r['id']),
  petId: String(r['pet_id']),
  displayName: String(r['display_name']),
  contact: String(r['contact']),
  note: text(r['note']),
  createdAt: String(r['created_at']),
  expiresAt: String(r['expires_at']),
  readAt: text(r['read_at']),
  limitKey: text(r['limit_key']),
});

export function sqliteFinderContactRepository(db: SqliteDatabase): FinderContactRepositoryPort {
  const insert = db.prepare(`INSERT INTO pet_finder_contacts (${FINDER_CONTACT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const byKey = db.prepare<[string, string], Row>('SELECT created_at FROM pet_finder_contacts WHERE limit_key = ? AND created_at >= ? ORDER BY created_at ASC');
  const byPet = db.prepare<[string, string], Row>(`SELECT ${FINDER_CONTACT_COLUMNS} FROM pet_finder_contacts WHERE pet_id = ? AND expires_at > ? ORDER BY created_at DESC, id DESC`);
  const purge = db.prepare('DELETE FROM pet_finder_contacts WHERE id IN (SELECT id FROM pet_finder_contacts WHERE expires_at <= ? ORDER BY expires_at ASC, id ASC LIMIT ?)');
  const clear = db.prepare('UPDATE pet_finder_contacts SET limit_key = NULL WHERE limit_key IS NOT NULL AND created_at < ?');
  const one = db.prepare<[string, string, string], Row>(`SELECT ${FINDER_CONTACT_COLUMNS} FROM pet_finder_contacts WHERE id = ? AND pet_id = ? AND expires_at > ?`);
  const read = db.prepare('UPDATE pet_finder_contacts SET read_at = COALESCE(read_at, ?) WHERE id = ? AND pet_id = ?');
  const readAtOf = db.prepare<[string, string], Row>('SELECT read_at FROM pet_finder_contacts WHERE id = ? AND pet_id = ?');
  const del = db.prepare('DELETE FROM pet_finder_contacts WHERE id = ? AND pet_id = ?');
  const dayCount = db.prepare<[string, string], Row>('SELECT accepted FROM pet_finder_contact_daily WHERE pet_id = ? AND day = ?');
  const bump = db.prepare('INSERT INTO pet_finder_contact_daily (pet_id, day, accepted) VALUES (?, ?, 1) ON CONFLICT (pet_id, day) DO UPDATE SET accepted = accepted + 1');
  const purgeDays = db.prepare('DELETE FROM pet_finder_contact_daily WHERE day < ?');
  return {
    async findForPet(petId, contactId, now) {
      const row = one.get(contactId, petId, now);
      return row === undefined ? null : toFinderContact(row);
    },
    async markRead(petId, contactId, at) {
      read.run(at, contactId, petId);
      const row = readAtOf.get(contactId, petId);
      return row === undefined ? null : text(row['read_at']);
    },
    async deleteForPet(petId, contactId) {
      return Number(del.run(contactId, petId).changes) > 0;
    },
    async acceptedOnDay(petId, day) {
      const row = dayCount.get(petId, day);
      return row === undefined ? 0 : Number(row['accepted']);
    },
    async bumpDay(petId, day) {
      bump.run(petId, day);
    },
    async purgeDaysBefore(dayExclusive) {
      return Number(purgeDays.run(dayExclusive).changes);
    },
    async insert(r) {
      insert.run(r.id, r.petId, r.displayName, r.contact, r.note, r.createdAt, r.expiresAt, r.readAt, r.limitKey);
    },
    async listCreatedAtByLimitKeySince(limitKey, sinceInclusive) {
      return byKey.all(limitKey, sinceInclusive).map((row) => String(row['created_at']));
    },
    async listByPet(petId, now) {
      return byPet.all(petId, now).map(toFinderContact);
    },
    async purgeExpired(now, limit) {
      return Number(purge.run(now, limit).changes);
    },
    async clearLimitKeysBefore(cutoffExclusive) {
      return Number(clear.run(cutoffExclusive).changes);
    },
  };
}
