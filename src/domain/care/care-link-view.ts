/**
 * Vista mínima del enlace temporal de cuidador (Feature 015, Bloque E, REQ-ENL15-002): próxima ocurrencia y autoría genérica. Funciones puras (`now` por parámetro, día civil de `America/Bogota`).
 *
 * @implements REQ-ENL15-002, REQ-ENL15-006, INV-ENL15-009, NFR-015-004
 */
import { toEpochDays } from '../shared/date-utils.ts';
import { computeCareOccurrences, type OccurrenceEntry, type OccurrenceRoutine } from './care-occurrences.ts';
import { bogotaCivilDate, bogotaInstantMs, isoFromEpochMs } from './care-time.ts';

/** Autoría que ve quien abre el enlace anónimo cuando el registro NO es de su propio enlace (INV-ENL15-009): nunca un nombre de cuenta. */
export const CARE_LINK_OTHER_AUTHOR_LABEL = 'Otra persona del hogar';
/** Horizonte (días) de la próxima ocurrencia; mismo valor que `HCARE_HORIZON_DAYS` de la SPA. */
export const CARE_LINK_NEXT_HORIZON_DAYS = 7;

const DAY_MS = 86_400_000;

export interface NextCareLinkOccurrence {
  readonly routineId: string;
  readonly title: string;
  readonly date: string;
  readonly time: string;
}

const dateAfter = (date: string, days: number): string => isoFromEpochMs((toEpochDays(date) + days) * DAY_MS + DAY_MS / 2).slice(0, 10);

/**
 * Próxima ocurrencia de las rutinas visibles cuando HOY no queda ninguna `PENDING`; `null` si aún hay pendientes hoy o no hay ocurrencia en el horizonte.
 * Hoy solo cuenta una hora posterior a la actual; la autoría y los registros no influyen (solo el calendario).
 */
export function nextCareLinkOccurrence(input: { routines: readonly OccurrenceRoutine[]; entriesToday: readonly OccurrenceEntry[]; now: string }): NextCareLinkOccurrence | null {
  const { routines, now } = input;
  const today = bogotaCivilDate(now);
  const nowMs = Date.parse(now);
  if (computeCareOccurrences({ routines, entries: input.entriesToday, date: today, now }).items.some((i) => i.state === 'PENDING')) return null;
  for (let ahead = 0; ahead <= CARE_LINK_NEXT_HORIZON_DAYS; ahead += 1) {
    const date = ahead === 0 ? today : dateAfter(today, ahead);
    const first = computeCareOccurrences({ routines, entries: [], date, now }).items.find((i) => bogotaInstantMs(date, i.occurrenceTime) > nowMs);
    if (first !== undefined) return { routineId: first.routineId, title: first.title, date, time: first.occurrenceTime };
  }
  return null;
}
