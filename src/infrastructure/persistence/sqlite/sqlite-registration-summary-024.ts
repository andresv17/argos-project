/**
 * Repositorio SQLite de `registration_summary_state` (migracion 0085; 024 Bloque F, T4015, D24-12 = A). Una sola fila (id = 1); `claim` es una escritura condicional atomica dentro del `BEGIN IMMEDIATE` de la unidad de trabajo.
 *
 * @implements REQ-PAR24-004, EDGE-024-014, INV-023-011, INV-ARCH-005
 */
import type { RegistrationSummaryState, RegistrationSummaryStateRepository } from '../../../application/ports/registration-summary-state.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function sqliteRegistrationSummaryStateRepository(db: SqliteDatabase): RegistrationSummaryStateRepository {
  const hold = db.prepare('INSERT INTO registration_summary_state (id, next_due_at, pending_count) VALUES (1, ?, 1) ON CONFLICT (id) DO UPDATE SET next_due_at = COALESCE(registration_summary_state.next_due_at, excluded.next_due_at), pending_count = registration_summary_state.pending_count + 1');
  const find = db.prepare<[], { next_due_at: string | null; pending_count: number }>('SELECT next_due_at, pending_count FROM registration_summary_state WHERE id = 1');
  const claim = db.prepare('UPDATE registration_summary_state SET next_due_at = NULL, pending_count = 0 WHERE id = 1 AND next_due_at = ?');
  return {
    async hold(dueAt) {
      hold.run(dueAt);
    },
    async find(): Promise<RegistrationSummaryState> {
      const row = find.get();
      return { nextDueAt: row?.next_due_at ?? null, pendingCount: row?.pending_count ?? 0 };
    },
    async claim(dueAt) {
      return claim.run(dueAt).changes === 1;
    },
  };
}
