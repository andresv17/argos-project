/**
 * Punto de encuadre (foco) de la foto de perfil (feature 021, Bloque N, `[GH:#148]`; contrato `avatar-focus.schema.json`; REQ-PRF21-007, EDGE-021-022, DD-21-15): par de enteros 0..100 (porcentaje CSS de
 * `object-position`); `null` = centrado 50/50. Siempre las dos coordenadas o ninguna. Funciones puras y sin dependencias.
 *
 * @implements REQ-PRF21-007, EDGE-021-022
 */

export interface AvatarFocus {
  readonly x: number;
  readonly y: number;
}

const isCoordinate = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;

/** Cuerpo JSON `{x, y}` del `PATCH`: objeto cerrado con dos enteros 0..100; cualquier otra forma es `null` (se responde 422). */
export function parseAvatarFocusBody(value: unknown): AvatarFocus | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes('x') || !keys.includes('y')) return null;
  const { x, y } = value as { x: unknown; y: unknown };
  return isCoordinate(x) && isCoordinate(y) ? { x, y } : null;
}

export type AvatarFocusQuery = { readonly ok: true; readonly focus: AvatarFocus | null } | { readonly ok: false };

/** `?focusX=&focusY=` del `PUT`: ambos ausentes = sin foco; ambos presentes y enteros decimales 0..100 = foco; cualquier otra combinación es inválida. */
export function parseAvatarFocusQuery(rawX: unknown, rawY: unknown): AvatarFocusQuery {
  if (rawX === undefined && rawY === undefined) return { ok: true, focus: null };
  if (typeof rawX !== 'string' || typeof rawY !== 'string') return { ok: false };
  if (!/^[0-9]{1,3}$/.test(rawX) || !/^[0-9]{1,3}$/.test(rawY)) return { ok: false };
  const x = Number(rawX);
  const y = Number(rawY);
  return isCoordinate(x) && isCoordinate(y) ? { ok: true, focus: { x, y } } : { ok: false };
}

/** Foco desde las dos columnas (`NULL`/`NULL` = sin foco). */
export function focusFromColumns(x: number | null | undefined, y: number | null | undefined): AvatarFocus | null {
  return x === null || x === undefined || y === null || y === undefined ? null : { x: Number(x), y: Number(y) };
}
