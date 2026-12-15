/**
 * Historial de reinicios de cuota por usuario (024, Bloque B, T3927, #179; tabla `admin_quota_reset_log`, sin FK a `users`; contrato admin-users 0.2.0, REQ-USR24-003, REQ-USR24-009, EDGE-024-003).
 * Sin correo, nombre de usuario, texto libre ni IP. `targetRef` = `users.id` mientras la cuenta vive y `null` tras la baja (anonimizada en la misma transaccion). Todo es `Promise` (INV-ARCH-005).
 *
 * @implements REQ-USR24-003, REQ-USR24-009, EDGE-024-003, INV-024-004
 */
export type QuotaResetFeature = 'SCENES' | 'ASSISTANT' | 'SUGGESTIONS';

export interface QuotaResetLogRow {
  readonly id: string;
  readonly targetRef: string | null;
  readonly actorRef: string;
  readonly feature: QuotaResetFeature;
  readonly resetAt: string;
  readonly valueBefore: number;
  readonly valueAfter: number;
  /** `resetAt` + 36 meses; nunca se amplia por la baja. */
  readonly purgeAfter: string;
}

/** Posicion del cursor: orden `reset_at DESC, id DESC`. */
export interface QuotaResetPosition {
  readonly resetAt: string;
  readonly id: string;
}

export interface AdminQuotaResetLogRepository {
  insert(row: QuotaResetLogRow): Promise<void>;
  /** Filas de un usuario, la mas reciente primero, tras `after` (exclusive). */
  listByTarget(targetRef: string, after: QuotaResetPosition | null, limit: number): Promise<QuotaResetLogRow[]>;
  /** En la MISMA transaccion de la baja: `target_ref` = NULL para las filas del usuario; conserva funcion, instante, valores y actor. Devuelve el conteo. */
  anonymizeTarget(targetRef: string): Promise<number>;
  /** Barrido: borra las filas con `purge_after <= now`. */
  purgeDue(now: string): Promise<number>;
}
