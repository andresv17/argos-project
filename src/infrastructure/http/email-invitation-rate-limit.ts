/**
 * Limitador por IP efectiva de los envíos y validaciones de invitaciones por correo (feature 023, Bloque F, T3627/T3630; REQ-INV23-009). Ventana deslizante de 1 hora en memoria de la instancia con el reloj
 * inyectado; el tope por hora lo entrega el llamador en cada consumo (parámetro editable de `/admin`, leído en caliente). Por instancia (S-3): con `max_instance_count = 2` el tope efectivo es ×2.
 *
 * @implements REQ-INV23-009, INV-ARCH-001, INV-ARCH-006
 */
import { DomainError } from '../../generated/index.ts';
import { ipLimitKey } from '../../domain/sharing/ip-limit-key.ts';
import { DEFAULT_MAX_TRACKED, setBounded } from './bounded-map.ts';

const WINDOW_MS = 3_600_000;

/** 429 `ERR-RATE-LIMITED` con los segundos de espera para `Retry-After`. */
export class EmailInvitationRateLimitedError extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super('ERR-RATE-LIMITED');
    this.name = 'EmailInvitationRateLimitedError';
  }
}

export interface EmailInvitationIpLimiterPort {
  /** Registra un evento de la IP si hay cupo (`maxPerHour`) o lanza `EmailInvitationRateLimitedError` sin registrar. */
  consume(rawIp: string, maxPerHour: number): void;
}

export class EmailInvitationIpLimiter implements EmailInvitationIpLimiterPort {
  private readonly events = new Map<string, number[]>();

  constructor(private readonly now: () => number, private readonly maxTracked: number = DEFAULT_MAX_TRACKED) {}

  consume(rawIp: string, maxPerHour: number): void {
    const key = ipLimitKey(rawIp);
    const at = this.now();
    const live = (this.events.get(key) ?? []).filter((t) => t > at - WINDOW_MS);
    if (live.length >= maxPerHour) {
      setBounded(this.events, key, live, this.maxTracked);
      throw new EmailInvitationRateLimitedError(Math.max(1, Math.ceil((live[0]! + WINDOW_MS - at) / 1000)));
    }
    setBounded(this.events, key, [...live, at], this.maxTracked);
  }
}
