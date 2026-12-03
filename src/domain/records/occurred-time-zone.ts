/**
 * Zona IANA en que se anotó la hora del síntoma (020, T2801 parcial; REQ-LOC20-002, EDGE-020-004, AD-20-13, NFR-020-003). Función pura de validación contra la base IANA del runtime (`Intl`), sin enum cableado
 * y sin reflejar jamás el valor recibido. Aún NO está cableada a los casos de uso: eso espera la firma de Neo del sobre de respaldo 3.5.0 (T2708, DRAFT) y la compilación del contrato.
 *
 * @implements REQ-LOC20-002, EDGE-020-004
 */
/** Misma forma que `OccurredTimeZone` de `symptom-time-zone.schema.json` (sin el `null`). */
const IANA_SHAPE = /^[A-Za-z]+(?:[_+\-][A-Za-z0-9]+)*(?:\/[A-Za-z0-9_+\-]+){0,2}$/;
export const OCCURRED_TIME_ZONE_MAX_LENGTH = 64;
/** Zona de pared del hogar: la que se asume cuando el registro no trae zona (lectura tolerante). */
export const DEFAULT_OCCURRED_TIME_ZONE = 'America/Bogota';

export type OccurredTimeZoneCheck = { readonly ok: true; readonly zone: string | null } | { readonly ok: false };

/** `undefined` y `null` = sin zona (válido). Una cadena válida y reconocida por el runtime = válida. Cualquier otra cosa = rechazo, sin eco del valor. */
export function checkOccurredTimeZone(value: unknown): OccurredTimeZoneCheck {
  if (value === undefined || value === null) return { ok: true, zone: null };
  if (typeof value !== 'string' || value.length === 0 || value.length > OCCURRED_TIME_ZONE_MAX_LENGTH || !IANA_SHAPE.test(value)) return { ok: false };
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return { ok: true, zone: value };
  } catch {
    return { ok: false };
  }
}

/** Zona con la que se interpreta la hora de pared de un registro: la guardada o, si falta (registros previos), `America/Bogota`. */
export const effectiveOccurredTimeZone = (stored: string | null | undefined): string => stored ?? DEFAULT_OCCURRED_TIME_ZONE;
