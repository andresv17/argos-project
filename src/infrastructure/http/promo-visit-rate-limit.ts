/**
 * Limitador de `POST /api/public/visits` (feature 015, Bloque G, GH #111, T2094; REQ-PUB15-003, INV-PUB15-001, SC-015-051, ADR-015-11): tope de `PROMO_VISITS_PER_IP_PER_DAY` = 600 POST por IP y día, ventana de
 * `PROMO_VISITS_WINDOW_HOURS` = 24 h por clave, contador EN MEMORIA de la instancia (nada en disco ni en la base).
 * - Clave: HMAC-SHA-256 de la IP efectiva normalizada con una clave aleatoria EFÍMERA propia del proceso (en memoria, sin persistir), obtenida del `SecureTokenPort` inyectado (INV-ARCH-002) la primera vez que
 *   se usa; NUNCA derivada del secreto de auditoría ni de otra clave de la composición. Ni la clave, ni el hash, ni la IP se escriben en registros ni en la respuesta.
 * - El POST 601 se rechaza SIN sumar al contador ni prolongar la ventana; `Retry-After` = segundos hasta el fin de la ventana de esa clave (1..86 400).
 * - Mapa acotado (`PROMO_VISITS_MAX_TRACKED_IPS`): lleno, se descartan primero las ventanas vencidas y luego la clave menos reciente. IP no resuelta: falla ABIERTA (sin bucket global compartido).
 *
 * @implements REQ-PUB15-003, INV-PUB15-001, SC-015-051, ERR-RATE-LIMITED
 */
import { createHmac } from 'node:crypto';
import type { SecureTokenPort } from '../../application/ports/secure-token.port.ts';
import { PROMO_VISITS_MAX_TRACKED_IPS, PROMO_VISITS_PER_IP_PER_DAY, PROMO_VISITS_WINDOW_HOURS } from '../../domain/platform/feature-015-limits.ts';
import { normalizeClientIp } from '../../domain/sharing/client-ip.ts';

interface Window {
  readonly start: number;
  count: number;
}

export interface PromoVisitVerdict {
  readonly limited: boolean;
  /** Segundos hasta el fin de la ventana (solo con `limited`). */
  readonly retryAfterSeconds: number;
}

export interface PromoVisitRateLimiterOptions {
  /** Entropía inyectada (adaptador): de aquí sale la clave efímera; nunca el secreto de auditoría. */
  readonly secureTokens: SecureTokenPort;
  /** Reloj en milisegundos desde la época (reloj inyectado de la aplicación). */
  readonly nowMs: () => number;
  readonly maxPerWindow?: number;
  readonly windowMs?: number;
  readonly maxTracked?: number;
}

export class PromoVisitRateLimiter {
  private readonly windows = new Map<string, Window>();
  private readonly maxPerWindow: number;
  private readonly windowMs: number;
  private readonly maxTracked: number;
  private ephemeralKey: string | null = null;

  constructor(private readonly options: PromoVisitRateLimiterOptions) {
    this.maxPerWindow = options.maxPerWindow ?? PROMO_VISITS_PER_IP_PER_DAY;
    this.windowMs = options.windowMs ?? PROMO_VISITS_WINDOW_HOURS * 3_600_000;
    this.maxTracked = options.maxTracked ?? PROMO_VISITS_MAX_TRACKED_IPS;
  }

  /** Cuenta un POST y dice si supera el tope; el rechazado no suma ni prolonga la ventana. */
  hit(ip: string | undefined): PromoVisitVerdict {
    const normalized = ip === undefined ? 'unknown' : normalizeClientIp(ip);
    if (normalized === 'unknown') return { limited: false, retryAfterSeconds: 0 };
    const now = this.options.nowMs();
    this.ephemeralKey ??= this.options.secureTokens.nextConfirmationToken();
    const key = createHmac('sha256', this.ephemeralKey).update(normalized, 'utf8').digest('hex');
    let window = this.windows.get(key);
    if (window === undefined || now - window.start >= this.windowMs || now < window.start) window = { start: now, count: 0 };
    if (window.count >= this.maxPerWindow) {
      this.touch(key, window);
      return { limited: true, retryAfterSeconds: Math.min(86_400, Math.max(1, Math.ceil((window.start + this.windowMs - now) / 1000))) };
    }
    window.count += 1;
    this.touch(key, window);
    this.shrink(now);
    return { limited: false, retryAfterSeconds: 0 };
  }

  private touch(key: string, window: Window): void {
    this.windows.delete(key); // reinserta al final: orden de recencia
    this.windows.set(key, window);
  }

  private shrink(now: number): void {
    if (this.windows.size <= this.maxTracked) return;
    for (const [key, window] of this.windows) if (now - window.start >= this.windowMs) this.windows.delete(key);
    while (this.windows.size > this.maxTracked) {
      const oldest = this.windows.keys().next();
      if (oldest.done === true) break;
      this.windows.delete(oldest.value);
    }
  }
}
