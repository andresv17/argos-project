/**
 * Límite de tasa del autocompletado de colaboradores (feature 008, REQ-INV8-003, EDGE-008-044): ventana deslizante en memoria de la instancia, con el reloj
 * inyectado (INV-ARCH-001), contada por separado por usuario y por IP efectiva normalizada; si cualquiera agota su cupo responde `ERR-RATE-LIMITED` (429) y el
 * intento rechazado no prolonga la ventana. Es un tope de abuso por instancia (como el de la escena, REQ-ESC6-034), no un contador transaccional.
 *
 * @implements REQ-EDG10-001, REQ-EDG10-003, SC-010-016, REQ-INV8-003, ERR-RATE-LIMITED, INV-ARCH-001
 */

import { ipLimitKey } from '../../domain/sharing/ip-limit-key.ts';
import type { InviteeSearchLimiterPort } from '../../application/ports/invitee-search-limiter.port.ts';
import { InviteeSearchRateLimitedError } from '../../application/use-cases/invitee-search-errors.ts';
import type { InviteeSearchLimits } from '../config/invitee-search-config.ts';
import { DEFAULT_MAX_TRACKED, setBounded } from './bounded-map.ts';


export class InviteeSearchRateLimiter implements InviteeSearchLimiterPort {
  private readonly events = new Map<string, number[]>();
  private readonly windowMs: number;

  constructor(private readonly now: () => number, private readonly limits: InviteeSearchLimits, private readonly maxTracked: number = DEFAULT_MAX_TRACKED) {
    this.windowMs = limits.windowMinutes * 60_000;
  }

  consume(userId: string, normalizedClientIp: string): void {
    const now = this.now();
    if (this.events.size > this.maxTracked) this.sweep(now);
    const keys = [`U:${userId}`, `I:${ipLimitKey(normalizedClientIp)}`];
    const lives = keys.map((key) => (this.events.get(key) ?? []).filter((at) => at > now - this.windowMs));
    const full = lives.filter((live) => live.length >= this.limits.maxPerWindow);
    // `Retry-After` (015, EDGE-015-055): hasta que el evento más antiguo de la ventana más llena salga de ella; mismo cuerpo 429 para cualquier contador.
    if (full.length > 0) throw new InviteeSearchRateLimitedError(Math.max(1, Math.ceil((Math.max(...full.map((live) => live[0]! + this.windowMs)) - now) / 1000)));
    keys.forEach((key, i) => setBounded(this.events, key, [...lives[i]!, now], this.maxTracked));
  }

  private sweep(now: number): void {
    for (const [key, times] of this.events) if (times.every((at) => at <= now - this.windowMs)) this.events.delete(key);
  }
}
