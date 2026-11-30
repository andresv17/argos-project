/**
 * Límites de escritura del enlace temporal de cuidador (Feature 015, Bloque E, REQ-ENL15-007), ventana móvil de 1 hora con el reloj inyectado (INV-ARCH-001):
 * `CREATE` por titular (10/h, crear enlaces), `OWNER` por titular (60/h, revocar y opt-in) y `TOKEN` por HASH de token (60/h, marcar y deshacer; solo tras resolver un token válido).
 * Superado el cupo: `429 ERR-RATE-LIMITED` con los segundos de espera (`Retry-After`); el intento rechazado no prolonga la ventana. La clave del cubo `TOKEN` es el hash, nunca el token.
 *
 * @implements REQ-ENL15-007, ERR-RATE-LIMITED, INV-ARCH-001
 */
import { CARE_LINK_CREATES_PER_USER_PER_HOUR, CARE_LINK_WRITES_PER_TOKEN_PER_HOUR } from '../../domain/platform/feature-015-limits.ts';
import { CARE_ROUTINE_WRITES_PER_USER_PER_HOUR } from '../../domain/platform/feature-012-limits.ts';
import { DEFAULT_MAX_TRACKED, setBounded } from './bounded-map.ts';
import { CareRateLimitedError } from './care-rate-limit.ts';

export type CareLinkRateScope = 'CREATE' | 'OWNER' | 'TOKEN';

const HOUR_MS = 3_600_000;
const LIMITS: Readonly<Record<CareLinkRateScope, number>> = { CREATE: CARE_LINK_CREATES_PER_USER_PER_HOUR, OWNER: CARE_ROUTINE_WRITES_PER_USER_PER_HOUR, TOKEN: CARE_LINK_WRITES_PER_TOKEN_PER_HOUR };

export class CareLinkRateLimiter {
  private readonly events = new Map<string, number[]>();

  constructor(private readonly now: () => number, private readonly maxTracked: number = DEFAULT_MAX_TRACKED) {}

  /** Registra el evento de `subject` (id de usuario o hash de token) o lanza el 429 si agotó el cupo. */
  consume(scope: CareLinkRateScope, subject: string): void {
    const now = this.now();
    if (this.events.size > this.maxTracked) this.sweep(now);
    const key = `${scope}:${subject}`;
    const live = (this.events.get(key) ?? []).filter((at) => at > now - HOUR_MS);
    if (live.length >= LIMITS[scope]) {
      setBounded(this.events, key, live, this.maxTracked);
      throw new CareRateLimitedError(Math.max(1, Math.min(3600, Math.ceil((live[0]! + HOUR_MS - now) / 1000))));
    }
    live.push(now);
    setBounded(this.events, key, live, this.maxTracked);
  }

  private sweep(now: number): void {
    for (const [key, times] of this.events) if (times.every((at) => at <= now - HOUR_MS)) this.events.delete(key);
  }
}
