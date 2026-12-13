/**
 * Repositorio PostgreSQL de `pet_finder_contacts` (023, Bloque G, T3653; migracion 0067). Mismo contrato que SQLite y memoria. SQL siempre parametrizado con `$n`.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-003, REQ-QRC23-004
 */
import type { FinderContactRepositoryPort } from '../../../application/ports/finder-contact.port.ts';
import { FINDER_CONTACT_COLUMNS, toFinderContact } from '../sqlite/sqlite-finder-contact-repository.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresFinderContactRepository(client: PoolClientLike): FinderContactRepositoryPort {
  return {
    async findForPet(petId, contactId, now) {
      const { rows } = await client.query(`SELECT ${FINDER_CONTACT_COLUMNS} FROM pet_finder_contacts WHERE id = $1 AND pet_id = $2 AND expires_at > $3`, [contactId, petId, now]);
      return rows[0] === undefined ? null : toFinderContact(rows[0]);
    },
    async markRead(petId, contactId, at) {
      const { rows } = await client.query('UPDATE pet_finder_contacts SET read_at = COALESCE(read_at, $1) WHERE id = $2 AND pet_id = $3 RETURNING read_at', [at, contactId, petId]);
      return rows[0] === undefined ? null : String(rows[0]['read_at']);
    },
    async deleteForPet(petId, contactId) {
      const result = await client.query('DELETE FROM pet_finder_contacts WHERE id = $1 AND pet_id = $2', [contactId, petId]);
      return (result.rowCount ?? 0) > 0;
    },
    async acceptedOnDay(petId, day) {
      const { rows } = await client.query('SELECT accepted FROM pet_finder_contact_daily WHERE pet_id = $1 AND day = $2', [petId, day]);
      return rows[0] === undefined ? 0 : Number(rows[0]['accepted']);
    },
    async bumpDay(petId, day) {
      await client.query('INSERT INTO pet_finder_contact_daily (pet_id, day, accepted) VALUES ($1, $2, 1) ON CONFLICT (pet_id, day) DO UPDATE SET accepted = pet_finder_contact_daily.accepted + 1', [petId, day]);
    },
    async purgeDaysBefore(dayExclusive) {
      const result = await client.query('DELETE FROM pet_finder_contact_daily WHERE day < $1', [dayExclusive]);
      return result.rowCount ?? 0;
    },
    async insert(r) {
      await client.query(`INSERT INTO pet_finder_contacts (${FINDER_CONTACT_COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [r.id, r.petId, r.displayName, r.contact, r.note, r.createdAt, r.expiresAt, r.readAt, r.limitKey]);
    },
    async listCreatedAtByLimitKeySince(limitKey, sinceInclusive) {
      const { rows } = await client.query('SELECT created_at FROM pet_finder_contacts WHERE limit_key = $1 AND created_at >= $2 ORDER BY created_at ASC', [limitKey, sinceInclusive]);
      return rows.map((row) => String(row['created_at']));
    },
    async listByPet(petId, now) {
      const { rows } = await client.query(`SELECT ${FINDER_CONTACT_COLUMNS} FROM pet_finder_contacts WHERE pet_id = $1 AND expires_at > $2 ORDER BY created_at DESC, id DESC`, [petId, now]);
      return rows.map(toFinderContact);
    },
    async purgeExpired(now, limit) {
      const result = await client.query('DELETE FROM pet_finder_contacts WHERE id IN (SELECT id FROM pet_finder_contacts WHERE expires_at <= $1 ORDER BY expires_at ASC, id ASC LIMIT $2)', [now, limit]);
      return result.rowCount ?? 0;
    },
    async clearLimitKeysBefore(cutoffExclusive) {
      const result = await client.query('UPDATE pet_finder_contacts SET limit_key = NULL WHERE limit_key IS NOT NULL AND created_at < $1', [cutoffExclusive]);
      return result.rowCount ?? 0;
    },
  };
}
