/**
 * Limitador por usuario de la bandeja de notificaciones (feature 016, Bloque B, T2224; NFR-016-005; cifras FIRMADAS por Neo el 2026-11-30): 120 lecturas por minuto (`list`, `summary` y, en T2252, `GET preferences`),
 * 60 mutaciones por minuto (`read`, `read-all` y, en T2252, `PUT preferences`) y 30 respuestas `404` por minuto. Ventana móvil de 60 s con el reloj inyectado (INV-ARCH-001). Vive EN MEMORIA y POR INSTANCIA
 * (`max_instance_count = 2`, lección S-3: el tope efectivo llega a ×2); sin clave HMAC compartida. Al superar un cupo: `429 ERR-RATE-LIMITED` con `Retry-After` en segundos; el intento rechazado no prolonga la ventana.
 * La cuota de lectura o de mutación se consume ANTES de resolver el id y los `404` cuentan en su propio cubo (orden `403 -> 401 -> 429 -> 404 -> 422`). Los casos de uso NO llevan límite.
 *
 * @implements NFR-016-005, REQ-NOT16-011, ERR-RATE-LIMITED, INV-ARCH-001, EDGE-016-037
 */
import { DomainError } from '../../generated/v40/index.ts';
import { NOTIFICATION_RATE_MUTATE_PER_MIN, NOTIFICATION_RATE_NOTFOUND_PER_MIN, NOTIFICATION_RATE_READ_PER_MIN, NOTIFICATION_RATE_WINDOW_MS } from '../../domain/platform/feature-016-limits.ts';
import { DEFAULT_MAX_TRACKED, setBounded } from './bounded-map.ts';

export type NotificationRateScope = 'READ' | 'MUTATE' | 'NOTFOUND';

const LIMITS: Readonly<Record<NotificationRateScope, number>> = {
  READ: NOTIFICATION_RATE_READ_PER_MIN,
  MUTATE: NOTIFICATION_RATE_MUTATE_PER_MIN,
  NOTFOUND: NOTIFICATION_RATE_NOTFOUND_PER_MIN,
};

/** 429 con los segundos de espera; el manejador de errores los traduce a `Retry-After`. */
export class NotificationRateLimitedError extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super('ERR-RATE-LIMITED');
    this.name = 'NotificationRateLimitedError';
  }
}

export class NotificationRateLimiter {
  /** Operaciones que comparten cada cubo (documentación ejecutable; `preferences` llega con T2252). */
  static readonly SCOPES = {
    READ: ['list', 'summary', 'preferences'],
    MUTATE: ['read', 'read-all', 'put-preferences'],
    NOTFOUND: ['404'],
  } as const;

  private readonly events = new Map<string, number[]>();

  constructor(private readonly now: () => number, private readonly maxTracked: number = DEFAULT_MAX_TRACKED) {}

  /** Registra una lectura o una mutación del usuario, o lanza el 429 si ya agotó su cupo de la ventana. */
  consume(scope: 'READ' | 'MUTATE', userId: string): void {
    const live = this.live(scope, userId);
    if (live.length >= LIMITS[scope]) throw this.limited(scope, userId, live);
    live.push(this.now());
    setBounded(this.events, `${scope}:${userId}`, live, this.maxTracked);
  }

  /** Falla con 429 si el usuario ya recibió el máximo de `404` del minuto (se llama ANTES de resolver el id). */
  assertNotFoundBudget(userId: string): void {
    const live = this.live('NOTFOUND', userId);
    if (live.length >= LIMITS.NOTFOUND) throw this.limited('NOTFOUND', userId, live);
  }

  /** Anota un `404` ya respondido. */
  recordNotFound(userId: string): void {
    const live = this.live('NOTFOUND', userId);
    live.push(this.now());
    setBounded(this.events, `NOTFOUND:${userId}`, live, this.maxTracked);
  }

  private live(scope: NotificationRateScope, userId: string): number[] {
    const now = this.now();
    if (this.events.size > this.maxTracked) this.sweep(now);
    const live = (this.events.get(`${scope}:${userId}`) ?? []).filter((at) => at > now - NOTIFICATION_RATE_WINDOW_MS);
    setBounded(this.events, `${scope}:${userId}`, live, this.maxTracked);
    return live;
  }

  private limited(_scope: NotificationRateScope, _userId: string, live: number[]): NotificationRateLimitedError {
    const oldest = live[0] ?? this.now();
    return new NotificationRateLimitedError(Math.max(1, Math.min(60, Math.ceil((oldest + NOTIFICATION_RATE_WINDOW_MS - this.now()) / 1000))));
  }

  private sweep(now: number): void {
    for (const [key, times] of this.events) {
      if (times.every((at) => at <= now - NOTIFICATION_RATE_WINDOW_MS)) this.events.delete(key);
    }
  }
}
