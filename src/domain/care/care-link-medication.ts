/** @implements INV-ENL15-011 */
/**
 * Medicación por enlace temporal (Feature 015, Bloque E): opt-in por rutina apagado por defecto, exclusiones clínicas, nunca `SKIPPED` ni `late`, nivel `BASIC_LOG` y confirmación al deshacer.
 * Funciones puras (`now` por parámetro; día civil en `America/Bogota`). Sin elegibilidad adicional por D3 (pendiente de Neo).
 *
 * @implements REQ-ENL15-003, REQ-ENL15-006, INV-ENL15-011, MAG-E-01, MAG-E-02, MAG-E-03, MAG-E-04
 */
import { DomainError } from '../../generated/v39/index.ts';
import { CARE_LINK_MED_RECENT_VERSION_DAYS } from '../platform/feature-015-limits.ts';
import { DOSE_CONFIRM_THRESHOLDS, type CareSpeciesGroup, type DoseUnit } from './care-routine.ts';
import { bogotaCivilDate } from './care-time.ts';

const DAY_MS = 86_400_000;

/** El enlace nunca supera `BASIC_LOG` (MAG-E-04). */
export const CARE_LINK_LEVEL = 'BASIC_LOG';
export type CareLinkAction = 'LOG_DONE' | 'LOG_SKIPPED' | 'CREATE_ROUTINE' | 'EDIT_ROUTINE' | 'DEACTIVATE_ROUTINE' | 'REVERT_OTHERS_ENTRY' | 'READ_CLINICAL' | 'USE_VET_LINK' | 'CREATE_LINK';

/** Solo registrar una toma `DONE`. */
export const linkCan = (action: CareLinkAction): boolean => action === 'LOG_DONE';

/** Una versión nueva de una rutina nace sin opt-in aunque la anterior lo tuviera. */
export const nextVersionOptIn = (_previous: boolean): boolean => false;

export type MedicationIneligibleReason = 'NOT_OPTED_IN' | 'RECENT_VERSION' | 'FUTURE_EFFECTIVE' | 'DOSE_ABOVE_THRESHOLD' | 'EXPIRED';
export type MedicationEligibility = { eligible: true } | { eligible: false; reason: MedicationIneligibleReason };

export interface LinkRoutineInput {
  readonly kind: string;
  readonly doseAmount: number | null;
  readonly doseUnit: string | null;
  readonly effectiveFrom: string;
  readonly endDate: string | null;
  readonly supersedesRoutineId: string | null;
  readonly versionCreatedAt: string;
}

/** Elegibilidad de una rutina para el enlace. Solo `MEDICATION` se filtra; las demás categorías siguen visibles. */
export function checkMedicationRoutineForLink(input: { routine: LinkRoutineInput; optedIn: boolean; now: string; speciesGroup: CareSpeciesGroup }): MedicationEligibility {
  const { routine, now } = input;
  if (routine.kind !== 'MEDICATION') return { eligible: true };
  if (routine.supersedesRoutineId !== null && Date.parse(now) - Date.parse(routine.versionCreatedAt) < CARE_LINK_MED_RECENT_VERSION_DAYS * DAY_MS) return { eligible: false, reason: 'RECENT_VERSION' };
  const today = bogotaCivilDate(now);
  if (routine.effectiveFrom > today) return { eligible: false, reason: 'FUTURE_EFFECTIVE' };
  const threshold = routine.doseUnit === null ? undefined : DOSE_CONFIRM_THRESHOLDS[input.speciesGroup][routine.doseUnit as DoseUnit];
  if (threshold !== undefined && routine.doseAmount !== null && routine.doseAmount > threshold) return { eligible: false, reason: 'DOSE_ABOVE_THRESHOLD' };
  if (routine.endDate !== null && routine.endDate < today) return { eligible: false, reason: 'EXPIRED' };
  // NOT_OPTED_IN va al final: solo se informa cuando la rutina, por lo demás, sería elegible (D3 = A).
  if (!input.optedIn) return { eligible: false, reason: 'NOT_OPTED_IN' };
  return { eligible: true };
}

/** MEDICATION por enlace: rutina no habilitada o no elegible, `ERR-CAR12-ROUTINE-STALE`; `SKIPPED` o `late`, `ERR-CAR12-OUT-OF-WINDOW` (sin escribir fila). */
export function assertLinkCanLog(input: { kind: string; status: string; late: boolean; eligible: boolean }): void {
  if (input.kind !== 'MEDICATION') return;
  if (!input.eligible) throw new DomainError('ERR-CAR12-ROUTINE-STALE');
  if (input.status === 'SKIPPED' || input.late) throw new DomainError('ERR-CAR12-OUT-OF-WINDOW');
}

/** Deshacer un `DONE` de MEDICATION por enlace exige `confirmNotGiven = true`; otras categorías no. */
export function assertLinkRevertMedication(input: { linkId: string; entry: { kind: string }; now: string; confirmNotGiven?: boolean }): void {
  if (input.entry.kind === 'MEDICATION' && input.confirmNotGiven !== true) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', undefined, 'confirmNotGiven');
}
