/**
 * Repositorio PostgreSQL de `registration_summary_state` (migracion 0081; 024 Bloque F, T4015, D24-12 = A), con paridad con SQLite (0085) y memoria. SQL parametrizado `$n`.
 * `claim` es un `UPDATE ... WHERE next_due_at = $1` atomico: solo una instancia gana la reserva. NO VERIFICADO EN VIVO contra PostgreSQL (solo con `TEST_DATABASE_URL`).
 *
 * @implements REQ-PAR24-004, EDGE-024-014, INV-023-011, REQ-PG-002
 */
import type { RegistrationSummaryState, RegistrationSummaryStateRepository } from '../../../application/ports/registration-summary-state.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresRegistrationSummaryStateRepository(client: PoolClientLike): RegistrationSummaryStateRepository {
  return {
    async hold(dueAt) {
      await client.query('INSERT INTO registration_summary_state (id, next_due_at, pending_count) VALUES (1, $1, 1) ON CONFLICT (id) DO UPDATE SET next_due_at = COALESCE(registration_summary_state.next_due_at, EXCLUDED.next_due_at), pending_count = registration_summary_state.pending_count + 1', [dueAt]);
    },
    async find(): Promise<RegistrationSummaryState> {
      const row = (await client.query('SELECT next_due_at, pending_count FROM registration_summary_state WHERE id = 1', [])).rows[0] as { next_due_at: string | null; pending_count: number | string } | undefined;
      return { nextDueAt: row?.next_due_at ?? null, pendingCount: row === undefined ? 0 : Number(row.pending_count) };
    },
    async claim(dueAt) {
      return (await client.query('UPDATE registration_summary_state SET next_due_at = NULL, pending_count = 0 WHERE id = 1 AND next_due_at = $1', [dueAt])).rowCount === 1;
    },
  };
}
