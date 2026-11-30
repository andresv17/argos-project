/** @implements SC-015-037, SC-015-038, SC-015-039, SC-015-040, SC-015-041, SC-015-042, SC-015-043, ERR-ADM15-SOLO-LIMIT, ERR-ADM15-SOLO-NOT-AVAILABLE, ERR-ADM15-SOLO-WINDOW-OPEN */
/**
 * Arbitraje por administrador único (Feature 015, Bloque F, T2077, GH #91; `STATE-ADMSOLO15-001` 0.3.0 APPROVED; REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-003, INV-ADM15-005).
 * Dominio PURO: sin reloj propio (el instante entra por parámetro), sin E/S. Estados persistidos: `BLOCKED`, `SOLO_ENABLED`, `SUPERSEDED_BY_DUAL`, `EXECUTED`, `MOOT`; `SOLO_EXECUTABLE` es DERIVADO
 * (`now >= executesAfter`) y `CANCELLED` es transitorio (cancelar vuelve a `BLOCKED` conservando el conteo de habilitaciones, tope de `ADMIN_SOLO_ENABLES_PER_DISPUTE`).
 * El desenlace (`outcome`) se SELLA al habilitar y la ejecución solo lo aplica (INV-ADM15-005); `executesAfter` es un dato persistido (la ventana sellada no se mueve si cambia la configuración).
 * Dual = al menos dos administradores ACTIVOS (sesión Google verificada, no desactivados) con `person_id` válido y DISTINTO en forma canónica (minúsculas, M-4).
 * Errores del catálogo por `DomainError.code`: `ERR-ADM15-SOLO-NOT-AVAILABLE`, `ERR-ADM15-SOLO-LIMIT`, `ERR-ADM15-SOLO-WINDOW-OPEN` y `ERR-SCHEMA-VALIDATION-FAILED` (desenlace o evento inválido).
 *
 * @implements REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-003, INV-ADM15-005, TRI-F-09, TRI-F-10, TRI-F-11, TRI-F-12, TRI-F-13, TRI-F-14, TRI-F-15, TRI-F-16, TRI-F-19, RD-10, EDGE-015-028, EDGE-015-029, EDGE-015-030, EDGE-015-032, EDGE-015-036, EDGE-015-050, EDGE-015-052, EDGE-015-054
 */

import { DomainError } from '../../generated/index.ts';
import { DomainError as DomainErrorV39 } from '../../generated/v39/index.ts';
import { addMillis } from '../auth/utc-timestamp.ts';
import { ADMIN_SOLO_ENABLES_PER_DISPUTE, ADMIN_SOLO_NOTICE_HOURS } from '../platform/feature-015-limits.ts';
import { canonicalPersonId, isRootPartyToConflict as rootPartyOf, isValidPersonId, type ConflictParty } from './person-id.ts';

export type SoloState = 'BLOCKED' | 'SOLO_ENABLED' | 'SOLO_EXECUTABLE' | 'EXECUTED' | 'CANCELLED' | 'SUPERSEDED_BY_DUAL' | 'MOOT';
export type SoloOutcome = 'REJECT' | 'ADD_CO_OWNER' | 'REQUEST_CHANGE_PRINCIPAL';
export const SOLO_OUTCOMES: readonly SoloOutcome[] = ['REJECT', 'ADD_CO_OWNER', 'REQUEST_CHANGE_PRINCIPAL'];

export interface SoloSnapshot {
  readonly state: SoloState;
  readonly outcome: SoloOutcome | null;
  readonly enabledAt: string | null;
  readonly executesAfter: string | null;
  readonly enableCount: number;
  readonly resolvedAt: string | null;
}

/** Hecho de un administrador para el conteo dual. */
export interface AdminFact {
  readonly adminId: string;
  readonly verifiedGoogle: boolean;
  readonly disabled: boolean;
  readonly personId: string | null;
}

export type SoloEvent = { readonly type: string; readonly [key: string]: unknown };

const HOUR_MS = 3_600_000;
const TERMINAL: readonly SoloState[] = ['EXECUTED', 'MOOT'];
const notAvailable = (): DomainErrorV39 => new DomainErrorV39('ERR-ADM15-SOLO-NOT-AVAILABLE');
const invalid = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La petición no cumple el formato esperado.', field);

/** Administradores ACTIVOS con `person_id` válido y distinto en forma canónica (un mismo valor con otras mayúsculas cuenta una sola vez). */
export function countActiveAdminsWithPersonId(admins: readonly AdminFact[]): number {
  const seen = new Set<string>();
  for (const admin of admins) {
    if (!admin.verifiedGoogle || admin.disabled || !isValidPersonId(admin.personId)) continue;
    seen.add(canonicalPersonId(admin.personId));
  }
  return seen.size;
}

/** Control dual: dos o más administradores activos con `person_id` distinto. */
export const isDualControl = (admins: readonly AdminFact[]): boolean => countActiveAdminsWithPersonId(admins) >= 2;

/** Parte del conflicto (M-3): por `users.id` o `person_id` canónico; FALLA CERRADA si el mapeo no se puede determinar (`rootUserId` nulo). */
export function isRootPartyToConflict(input: { readonly rootUserId: string | null; readonly rootPersonId: string | null; readonly parties: readonly ConflictParty[] }): boolean {
  return rootPartyOf(input);
}

/** Fin de la ventana sellada: `enabledAt` + `ADMIN_SOLO_NOTICE_HOURS` (120 h exactas, calculadas en servidor). */
export const soloExecutesAfter = (enabledAt: string): string => addMillis(enabledAt, ADMIN_SOLO_NOTICE_HOURS * HOUR_MS);

/** Estado efectivo: aplica por lectura la transición a dual (y su vuelta) y la ventana cumplida. */
export function deriveSoloState(snapshot: SoloSnapshot, now: string, dual: boolean): SoloState {
  if (TERMINAL.includes(snapshot.state)) return snapshot.state;
  if (dual) return 'SUPERSEDED_BY_DUAL';
  switch (snapshot.state) {
    case 'SOLO_ENABLED':
    case 'SOLO_EXECUTABLE':
      return snapshot.executesAfter !== null && now >= snapshot.executesAfter ? 'SOLO_EXECUTABLE' : 'SOLO_ENABLED';
    default:
      return 'BLOCKED'; // BLOCKED, CANCELLED y SUPERSEDED_BY_DUAL sin dual (DUAL_LOST)
  }
}

const blocked = (snapshot: SoloSnapshot): SoloSnapshot => ({ state: 'BLOCKED', outcome: null, enabledAt: null, executesAfter: null, enableCount: snapshot.enableCount, resolvedAt: null });
const flag = (event: SoloEvent, key: string): boolean => event[key] === true;

/** Transición pura de `STATE-ADMSOLO15-001`. Devuelve el snapshot nuevo o lanza el error del catálogo; nunca muta el de entrada. */
export function transitionSolo(snapshot: SoloSnapshot, event: SoloEvent): SoloSnapshot {
  const terminal = TERMINAL.includes(snapshot.state);
  switch (event.type) {
    case 'ENABLE_SOLO': {
      const outcome = event['outcome'];
      if (typeof outcome !== 'string' || !(SOLO_OUTCOMES as readonly string[]).includes(outcome)) throw invalid('outcome');
      if (snapshot.state !== 'BLOCKED') throw notAvailable();
      if (!flag(event, 'eligibleDispute') || flag(event, 'dual') || typeof event['rootPersonId'] !== 'string' || flag(event, 'rootIsParty') || !flag(event, 'partyMappingKnown')) throw notAvailable();
      if (snapshot.enableCount >= ADMIN_SOLO_ENABLES_PER_DISPUTE) throw new DomainErrorV39('ERR-ADM15-SOLO-LIMIT');
      const now = event['now'];
      if (typeof now !== 'string') throw invalid('now');
      return { state: 'SOLO_ENABLED', outcome: outcome as SoloOutcome, enabledAt: now, executesAfter: soloExecutesAfter(now), enableCount: snapshot.enableCount + 1, resolvedAt: null };
    }
    case 'CANCEL_SOLO':
      if (snapshot.state !== 'SOLO_ENABLED' && snapshot.state !== 'SOLO_EXECUTABLE') throw notAvailable();
      return blocked(snapshot); // conserva el conteo; NO fija resolved_at (RD-10)
    case 'EXECUTE_SOLO': {
      const now = event['now'];
      if (snapshot.state !== 'SOLO_ENABLED' && snapshot.state !== 'SOLO_EXECUTABLE') throw notAvailable();
      if (typeof now !== 'string') throw invalid('now');
      if (flag(event, 'dual') || flag(event, 'rootIsParty') || !flag(event, 'partyMappingKnown')) throw notAvailable(); // revalidación bajo el bloqueo (TRI-F-14)
      if (!flag(event, 'targetStillSubject') || !flag(event, 'requestsStillValid')) return { ...snapshot, state: 'MOOT', resolvedAt: null };
      if (snapshot.executesAfter === null || now < snapshot.executesAfter) throw new DomainErrorV39('ERR-ADM15-SOLO-WINDOW-OPEN');
      return { ...snapshot, state: 'EXECUTED', resolvedAt: now }; // aplica EXACTAMENTE el desenlace sellado: el evento no lo trae
    }
    case 'SECOND_ADMIN_ACTIVE':
      if (terminal || snapshot.state === 'SUPERSEDED_BY_DUAL') throw notAvailable();
      return { ...blocked(snapshot), state: 'SUPERSEDED_BY_DUAL' };
    case 'DUAL_LOST':
      if (snapshot.state !== 'SUPERSEDED_BY_DUAL') throw notAvailable();
      return blocked(snapshot);
    case 'TARGET_LEFT_OR_TRIGGER_LOST':
      if (terminal) throw notAvailable();
      return { ...snapshot, state: 'MOOT', resolvedAt: null };
    default:
      throw invalid('event');
  }
}
