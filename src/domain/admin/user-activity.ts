/**
 * Ultima actividad de una cuenta (024, Bloque B, T3933, #179; D24-16, REQ-USR24-007, EDGE-024-005, INV-024-002): reglas puras de la escritura condicional de `users.last_active_at`.
 * Como maximo UNA escritura por hora UTC por usuario, mas una al cambiar el dia civil de `America/Bogota` (UTC-5 fijo, sin horario de verano). Precision de minuto. Sin reloj del sistema (INV-ARCH-001).
 *
 * @implements REQ-USR24-007, EDGE-024-005, INV-024-002
 */
import { MS_PER_DAY, fromEpochMillis, toEpochMillis } from '../auth/utc-timestamp.ts';

const MS_PER_HOUR = 3_600_000;
const BOGOTA_OFFSET_MS = 5 * MS_PER_HOUR;

/** Umbrales de la escritura condicional: se escribe si `last_active_at` es NULL o anterior a `hourCutoff` o anterior a `bogotaDayStart`. */
export interface ActivityWriteWindow {
  /** Instante a escribir (UTC, precision de minuto). */
  readonly now: string;
  /** `now` - 1 hora: una escritura mas reciente no se repite. */
  readonly hourCutoff: string;
  /** Inicio (UTC) del dia civil de Bogota de `now`: un valor anterior pertenece a otro dia civil y se reescribe. */
  readonly bogotaDayStart: string;
}

export function activityWriteWindow(nowIso: string): ActivityWriteWindow {
  const millis = toEpochMillis(nowIso, 'now');
  const minuteMillis = millis - (millis % 60_000);
  const bogotaMidnight = Math.floor((minuteMillis - BOGOTA_OFFSET_MS) / MS_PER_DAY) * MS_PER_DAY + BOGOTA_OFFSET_MS;
  return { now: fromEpochMillis(minuteMillis), hourCutoff: fromEpochMillis(minuteMillis - MS_PER_HOUR), bogotaDayStart: fromEpochMillis(bogotaMidnight) };
}

/** Misma regla que el `UPDATE` condicional, para el repositorio en memoria y las pruebas. */
export function shouldWriteActivity(previous: string | null, window: ActivityWriteWindow): boolean {
  return previous === null || previous < window.hourCutoff || previous < window.bogotaDayStart;
}
