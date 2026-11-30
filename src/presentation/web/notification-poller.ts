/**
 * Sondeo del resumen de notificaciones (Feature 016, Bloque F, T2274, GH #87; Q16-07 = A, INV-AUTH2-002, EDGE-016-031). Temporizador FIJO de 60 s con jitter de ±10 % (cada respuesta programa el siguiente; no se
 * encadena a la actividad del usuario). Cada tick pide `summary({renewal: true})` (cabecera `X-Argos-Renewal: 1`: no renueva la sesión), salvo con la pestaña oculta, donde solo LEE `document.hidden`
 * (inyectado como `isHidden`) y reprograma: este módulo no registra ningún listener de ventana ni de documento. `401` detiene el sondeo para siempre; `429` pausa según `Retry-After`; otros errores avisan por
 * `onError` y siguen. `refresh()` (carga inicial, apertura y acciones) pide el resumen SIN la cabecera. Solo se aplica la respuesta de la ÚLTIMA petición emitida.
 *
 * @implements REQ-NOT16-004, REQ-NOT16-007, INV-AUTH2-002, EDGE-016-031
 */
import type { Scheduler } from './access-renewer.ts';
import type { NotificationSummary, NotificationsApi } from './notifications-api.ts';

export const SUMMARY_POLL_INTERVAL_MS = 60_000;
const JITTER_RATIO = 0.1;

export interface SummaryPoller {
  /** Solo PROGRAMA el primer sondeo; no pide nada. */
  start(): void;
  /** Pide el resumen sin la cabecera de renovación (cuenta como actividad) y aplica la respuesta si sigue siendo la última. */
  refresh(): Promise<void>;
  /** Una mutación de lectura invalida las respuestas en vuelo anteriores. */
  discardInFlight(): void;
  stop(): void;
}

export interface SummaryPollerOptions {
  readonly api: Pick<NotificationsApi, 'summary'>;
  readonly scheduler: Scheduler;
  /** Azar en [0, 1] para el jitter; inyectado. */
  readonly random: () => number;
  /** Lectura de `document.hidden`; con `true` el tick no pide nada. */
  readonly isHidden: () => boolean;
  readonly onSummary: (summary: NotificationSummary) => void;
  /** Se llama una vez cuando la sesión terminó (`401`) y el sondeo se detiene. */
  readonly onStop: () => void;
  readonly onError?: (error: unknown) => void;
  readonly intervalMs?: number;
}

const statusOf = (error: unknown): number | null => {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : null;
};
const retryAfterMsOf = (error: unknown): number => {
  const seconds = (error as { retryAfterSeconds?: unknown } | null)?.retryAfterSeconds;
  return typeof seconds === 'number' && seconds > 0 ? seconds * 1000 : 0;
};

/** @implements REQ-NOT16-004, INV-AUTH2-002, EDGE-016-031 */
export function createSummaryPoller(options: SummaryPollerOptions): SummaryPoller {
  const interval = options.intervalMs ?? SUMMARY_POLL_INTERVAL_MS;
  let cancelTimer: (() => void) | null = null;
  let stopped = false;
  let sequence = 0;

  const delay = (): number => Math.round(interval * (1 - JITTER_RATIO + 2 * JITTER_RATIO * options.random()));
  const schedule = (minimumMs = 0): void => {
    cancelTimer?.();
    cancelTimer = stopped ? null : options.scheduler.after(() => void tick(), Math.max(delay(), minimumMs));
  };
  const halt = (): void => {
    if (stopped) return;
    stopped = true;
    cancelTimer?.();
    cancelTimer = null;
    options.onStop();
  };

  /** Una petición; devuelve los milisegundos mínimos hasta el siguiente sondeo (`Retry-After` en un `429`). */
  async function request(renewal: boolean): Promise<number> {
    sequence += 1;
    const mine = sequence;
    try {
      const summary = await options.api.summary({ renewal });
      if (!stopped && mine === sequence) options.onSummary(summary);
    } catch (error) {
      if (statusOf(error) === 401) {
        halt();
        return 0;
      }
      if (!stopped && mine === sequence) options.onError?.(error);
      return statusOf(error) === 429 ? retryAfterMsOf(error) : 0;
    }
    return 0;
  }

  async function tick(): Promise<void> {
    cancelTimer = null;
    if (stopped) return;
    if (options.isHidden()) {
      schedule();
      return;
    }
    const minimum = await request(true);
    if (!stopped) schedule(minimum);
  }

  return {
    start() {
      if (!stopped) schedule();
    },
    async refresh() {
      if (stopped) return;
      await request(false);
    },
    discardInFlight() {
      sequence += 1;
    },
    stop() {
      stopped = true;
      cancelTimer?.();
      cancelTimer = null;
    },
  };
}
