/**
 * Limitador de ventana deslizante de 1 hora por CLAVE opaca (feature 023, Bloque F, R1, T3738; REQ-INV23-012, INV-023-012): lo usa el restablecimiento de contrasena para contar solicitudes por correo. La clave llega ya
 * como HMAC del correo normalizado (nunca el correo en claro) y el contador sube IGUAL exista o no la cuenta. En memoria de la instancia con el reloj inyectado; el tope por hora lo entrega el llamador en cada consumo.
 * Por instancia (S-3): con `max_instance_count = 2` el tope efectivo es x2.
 *
 * @implements REQ-INV23-012, INV-023-012, INV-ARCH-001, INV-ARCH-006
 */
import { DEFAULT_MAX_TRACKED, setBounded } from './bounded-map.ts';
import { EmailInvitationRateLimitedError } from './email-invitation-rate-limit.ts';

const WINDOW_MS = 3_600_000;

export class KeyedHourLimiter {
  private readonly events = new Map<string, number[]>();

  constructor(private readonly now: () => number, private readonly maxTracked: number = DEFAULT_MAX_TRACKED) {}

  /** Registra un evento de la clave si hay cupo (`maxPerHour`) o lanza `EmailInvitationRateLimitedError` (429 con `Retry-After`) sin registrar. */
  consume(key: string, maxPerHour: number): void {
    const at = this.now();
    const live = (this.events.get(key) ?? []).filter((t) => t > at - WINDOW_MS);
    if (live.length >= maxPerHour) {
      setBounded(this.events, key, live, this.maxTracked);
      throw new EmailInvitationRateLimitedError(Math.max(1, Math.ceil((live[0]! + WINDOW_MS - at) / 1000)));
    }
    setBounded(this.events, key, [...live, at], this.maxTracked);
  }
}
