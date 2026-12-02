/**
 * Límite de inicios de sesión FALLIDOS por IP efectiva (018, B9; H18-B-13 / H-018-B6-01 / H-S2-02; EDGE-018-014): ventana deslizante en memoria de la instancia con el reloj
 * inyectado (INV-ARCH-001), mismo patrón que `RegistrationRateLimiter`. `assertAllowed` solo CONSULTA y se invoca ANTES de verificar scrypt y de escribir `login_attempts`;
 * `recordFailure` anota únicamente un fallo de credenciales. NO sustituye el bloqueo por identificador (INV-AUTH-005) ni lo convierte en bloqueo de cuenta: el 429 por IP no
 * escribe nada. La IP es `request.ip`, que respeta `ARGOS_TRUST_PROXY_HOPS` (en producción, el origen exige además `ARGOS_ORIGIN_VERIFY_SECRET`, fail-closed). Los números salen de
 * `app-config.ts` (`LOGIN_IP_LIMIT`). Tope de abuso por instancia, no contador transaccional (TRI-03).
 *
 * @implements REQ-SEC18-006, EDGE-018-014, EDGE-018-009, ERR-RATE-LIMITED, INV-ARCH-001, INV-ARCH-006
 */

import { DomainError } from '../../generated/index.ts';
import { ipLimitKey } from '../../domain/sharing/ip-limit-key.ts';
import { LOGIN_IP_LIMIT } from '../config/app-config.ts';
import { DEFAULT_MAX_TRACKED, setBounded } from './bounded-map.ts';

/** 429 genérico del catálogo con los segundos de espera (`Retry-After`). */
export class LoginIpRateLimitedError extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super('ERR-RATE-LIMITED');
    this.name = 'LoginIpRateLimitedError';
  }
}

export class LoginIpRateLimiter {
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly now: () => number,
    private readonly limit: { readonly maxFailures: number; readonly windowMinutes: number } = LOGIN_IP_LIMIT,
    private readonly maxTracked: number = DEFAULT_MAX_TRACKED,
  ) {}

  /** Lanza `LoginIpRateLimitedError` si la IP ya acumuló el máximo de fallos dentro de la ventana. No registra nada. */
  assertAllowed(rawIp: string): void {
    const live = this.live(ipLimitKey(rawIp));
    if (live.length < this.limit.maxFailures) return;
    const windowMs = this.limit.windowMinutes * 60_000;
    throw new LoginIpRateLimitedError(Math.max(1, Math.ceil((live[0]! + windowMs - this.now()) / 1000)));
  }

  /** Anota un fallo de credenciales desde la IP. */
  recordFailure(rawIp: string): void {
    const ip = ipLimitKey(rawIp);
    setBounded(this.failures, ip, [...this.live(ip), this.now()], this.maxTracked);
  }

  private live(ip: string): number[] {
    const horizon = this.now() - this.limit.windowMinutes * 60_000;
    const live = (this.failures.get(ip) ?? []).filter((at) => at > horizon);
    if (live.length === 0) this.failures.delete(ip);
    else setBounded(this.failures, ip, live, this.maxTracked);
    return live;
  }
}
