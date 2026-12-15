/**
 * Repositorio en memoria de `registration_summary_state` (024 Bloque F, T4015): misma semantica que SQLite (0085) y PostgreSQL (0081). Opera sobre el borrador de la unidad de trabajo.
 *
 * @implements REQ-PAR24-004, EDGE-024-014
 */
import type { RegistrationSummaryState, RegistrationSummaryStateRepository } from '../../../application/ports/registration-summary-state.port.ts';

export interface RegistrationSummaryMemoryState {
  registrationSummary?: { nextDueAt: string | null; pendingCount: number };
}

export function memoryRegistrationSummaryStateRepository(state: RegistrationSummaryMemoryState): RegistrationSummaryStateRepository {
  const row = (): { nextDueAt: string | null; pendingCount: number } => (state.registrationSummary ??= { nextDueAt: null, pendingCount: 0 });
  return {
    async hold(dueAt) {
      const current = row();
      state.registrationSummary = { nextDueAt: current.nextDueAt ?? dueAt, pendingCount: current.pendingCount + 1 };
    },
    async find(): Promise<RegistrationSummaryState> {
      return { ...row() };
    },
    async claim(dueAt) {
      if (row().nextDueAt !== dueAt) return false;
      state.registrationSummary = { nextDueAt: null, pendingCount: 0 };
      return true;
    },
  };
}
