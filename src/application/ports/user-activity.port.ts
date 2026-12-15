/**
 * Ultima actividad por cuenta (024, Bloque B, T3933, #179; columna `users.last_active_at`; D24-16, REQ-USR24-007, REQ-USR24-008, INV-024-002). Solo la lee `/admin` (SUPER_ADMIN y OPERATOR); nunca una API del usuario.
 * Todo es `Promise` (INV-ARCH-005).
 *
 * @implements REQ-USR24-007, REQ-USR24-008, INV-024-002, SC-024-003
 */
import type { ActivityWriteWindow } from '../../domain/admin/user-activity.ts';

export interface ActivityTouchResult {
  /** Cierto si esta llamada gano la escritura condicional. */
  readonly written: boolean;
  /** Valor anterior de `last_active_at` (`null` = sin dato o cuenta inexistente); lo usa el conteo de usuarios activos (T4135). */
  readonly previous: string | null;
}

export interface UserActivityRepository {
  /** `UPDATE users SET last_active_at = :now WHERE id = :id AND (last_active_at IS NULL OR last_active_at < :hourCutoff OR last_active_at < :bogotaDayStart)`; devuelve el valor anterior. */
  touch(userId: string, window: ActivityWriteWindow): Promise<ActivityTouchResult>;
  /** `last_active_at` de las cuentas pedidas (ausentes o sin dato = `null`). */
  lastActiveOf(userIds: readonly string[]): Promise<ReadonlyMap<string, string | null>>;
}
