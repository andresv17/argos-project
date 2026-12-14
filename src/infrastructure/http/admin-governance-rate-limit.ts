/**
 * Límites de tasa de la gobernanza de `/admin` (Feature 015, Bloque F, T2075; TRI-F-28, TRI-F-29, TRI-F-30, M-2 `/trinity`): ventana móvil en memoria con el reloj inyectado (INV-ARCH-001).
 * La clave es el ADMINISTRADOR AUTENTICADO (resuelto por la puerta única) más la IP efectiva normalizada (`ipLimitKey`), nunca un valor que el cliente elija. Se llama ANTES de la reverificación y del
 * consumo del grant y cuenta CADA intento que llega (también los que fallarán: M-2); los rechazos por CSRF o por rol ocurren antes y no consumen cupo. El intento rechazado no prolonga la ventana.
 * `429 ERR-RATE-LIMITED` con `Retry-After`. Dos cubos propios: `STEP_UP` (`createGovernanceStepUp`) y `PERSON_ID` (`setAdministratorPersonId`).
 *
 * @implements TRI-F-28, TRI-F-29, TRI-F-30, ERR-RATE-LIMITED, INV-ARCH-001
 */
import { ipLimitKey } from '../../domain/sharing/ip-limit-key.ts';
import { ADMIN_USER_DEACTIVATE_LIMIT } from '../../domain/platform/feature-023-limits.ts';
import { ADMIN_GOVERNANCE_STEPUP_LIMIT, ADMIN_PERSON_ID_WRITE_LIMIT, ADMIN_SOLO_ACTION_LIMIT, ADMIN_SOLO_CANCEL_LIMIT } from '../../domain/platform/feature-015-limits.ts';
import { DEFAULT_MAX_TRACKED, setBounded } from './bounded-map.ts';
import { CareRateLimitedError } from './care-rate-limit.ts';

export type GovernanceRateScope = 'STEP_UP' | 'PERSON_ID' | 'SOLO_ACTION' | 'SOLO_CANCEL' | 'USER_DEACTIVATE' | 'USER_PASSWORD_RESET' | 'USER_SESSIONS_REVOKE' | 'USER_UNLOCK' | 'USER_QUOTA_RESET' | 'USER_QUOTA_RESETS_READ' | 'USAGE_STATS_READ';

const LIMITS: Readonly<Record<GovernanceRateScope, { readonly maxAttempts: number; readonly windowMinutes: number }>> = { STEP_UP: ADMIN_GOVERNANCE_STEPUP_LIMIT, PERSON_ID: ADMIN_PERSON_ID_WRITE_LIMIT, SOLO_ACTION: ADMIN_SOLO_ACTION_LIMIT, SOLO_CANCEL: ADMIN_SOLO_CANCEL_LIMIT, USER_DEACTIVATE: ADMIN_USER_DEACTIVATE_LIMIT,
  // 023 (hallazgos trinity MEDIA-1 y B-1): las cuatro acciones mutantes de la gestion de usuarios comparten el cupo de la baja (10/15 min) con cubo propio por accion y administrador.
  USER_PASSWORD_RESET: ADMIN_USER_DEACTIVATE_LIMIT,
  USER_SESSIONS_REVOKE: ADMIN_USER_DEACTIVATE_LIMIT,
  USER_UNLOCK: ADMIN_USER_DEACTIVATE_LIMIT,
  USER_QUOTA_RESET: ADMIN_USER_DEACTIVATE_LIMIT,
  // 024 (trinity MEDIA-1, admin-users 0.2.0 `listUserQuotaResets` declara 429): lectura del historial de reinicios; limite holgado (120/min por administrador e IP), solo lectura.
  USER_QUOTA_RESETS_READ: { maxAttempts: 120, windowMinutes: 1 },
  USAGE_STATS_READ: { maxAttempts: 60, windowMinutes: 1 },
};

export class AdminGovernanceRateLimiter {
  private readonly events = new Map<string, number[]>();

  constructor(private readonly now: () => number, private readonly maxTracked: number = DEFAULT_MAX_TRACKED) {}

  /** Cuenta el intento del administrador desde la IP o lanza el 429 si agotó el cupo de la ventana. */
  consume(scope: GovernanceRateScope, adminId: string, rawIp: string): void {
    const { maxAttempts, windowMinutes } = LIMITS[scope];
    const windowMs = windowMinutes * 60_000;
    const now = this.now();
    if (this.events.size > this.maxTracked) this.sweep(now);
    const key = `${scope}:${adminId}:${ipLimitKey(rawIp)}`;
    const live = (this.events.get(key) ?? []).filter((at) => at > now - windowMs);
    if (live.length >= maxAttempts) {
      setBounded(this.events, key, live, this.maxTracked);
      throw new CareRateLimitedError(Math.max(1, Math.min(86_400, Math.ceil((live[0]! + windowMs - now) / 1000))));
    }
    live.push(now);
    setBounded(this.events, key, live, this.maxTracked);
  }

  private sweep(now: number): void {
    const horizon = Math.max(...Object.values(LIMITS).map((limit) => limit.windowMinutes)) * 60_000;
    for (const [key, times] of this.events) if (times.every((at) => at <= now - horizon)) this.events.delete(key);
  }
}
