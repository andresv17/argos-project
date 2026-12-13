/**
 * Traza mínima de usuarios (023, Bloque C, #164; D23-05 a y b; REQ-USR23-004, REQ-USR23-005, REQ-USR23-013; INV-023-002): reglas puras de la clave de nombre reservada, el canal de baja y la fecha de purga.
 * La traza no lleva correo, fecha de nacimiento, edad, mascotas, IP ni id interno de la cuenta; vive 36 meses desde la baja (`purge_after`); la reserva del nombre es de 30 días (reserva 30 días; historial/purga 36 meses).
 *
 * @implements REQ-USR23-004, REQ-USR23-005, REQ-USR23-013, INV-023-002
 */

import { fromEpochMillis } from '../auth/utc-timestamp.ts';

/** Plazo de retención del HISTORIAL de la traza (D23-05, 36 meses desde la baja). La reserva del nombre es otro reloj (`RESERVATION_DAYS`, contrato admin-users 0.1.3). */
export const TRACE_RETENTION_MONTHS = 36;

/** Reserva del nombre tras la baja (D23-05 b, cambio de Neo 2026-12-13, admin-users 0.1.3): 30 días, independiente de la purga del historial. */
export const RESERVATION_DAYS = 30;

/** Canales de baja: `ADMIN_BAJA` («Dado de baja») y `SELF_PORTAL` («Eliminación voluntaria por portal web»). */
export type DeletionChannel = 'ADMIN_BAJA' | 'SELF_PORTAL';

/** Motivos codificados de la baja administrativa (sin texto libre, INV-023-001). */
export type DeactivationReason = 'ABUSE' | 'DUPLICATE_ACCOUNT' | 'OWNER_REQUEST' | 'LEGAL_REQUEST' | 'TEST_ACCOUNT' | 'OTHER';
export const DEACTIVATION_REASONS: readonly DeactivationReason[] = ['ABUSE', 'DUPLICATE_ACCOUNT', 'OWNER_REQUEST', 'LEGAL_REQUEST', 'TEST_ACCOUNT', 'OTHER'];

/** Forma normalizada del nombre para la reserva (D23-05 b): minúsculas y sin acentos (NFD sin marcas combinantes). Distinta de la unicidad vigente (`lower`), que no se toca. */
export function usernameKeyOf(username: string): string {
  return username.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** `purge_after` = baja + 36 meses de calendario (UTC). Un instante mal formado es un error de programacion (la baja siempre sale del reloj inyectado). */
export function purgeAfterOf(deletedAtIso: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(deletedAtIso);
  if (parts === null) throw new Error('Instante UTC invalido para la traza.');
  const [year, month, day, hour, minute, second] = parts.slice(1, 7).map(Number) as [number, number, number, number, number, number];
  const millis = Number((parts[7] ?? '0').padEnd(3, '0'));
  return fromEpochMillis(Date.UTC(year, month - 1 + TRACE_RETENTION_MONTHS, day, hour, minute, second, millis));
}

/** `reserved_until` = baja + 30 días (UTC, aritmética de milisegundos: sin saltos de calendario). Mismo error de programación que `purgeAfterOf` ante un instante mal formado. */
export function reservedUntilOf(deletedAtIso: string): string {
  const millis = Date.parse(deletedAtIso);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(deletedAtIso) || Number.isNaN(millis)) throw new Error('Instante UTC invalido para la traza.');
  return fromEpochMillis(millis + RESERVATION_DAYS * 86_400_000);
}
