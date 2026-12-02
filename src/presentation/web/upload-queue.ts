/**
 * Cola pura del cargador múltiple del álbum (Feature 017, T2353; REQ-MED17-002, EDGE-017-003, NFR-017-003; diseño `claude/sati-017-T2350-2026-12-01.md` §3): hasta 20 fotos por tanda, 2 en vuelo, un
 * resultado y un texto por foto, el 429 como espera (no como fallo) con reintentos a 2, 4 y 8 s, parada por cuota o límite del álbum con «No se intentó…», y reintento individual o global.
 * Sin DOM, sin red y sin temporizadores propios: el envío (`send`, que prepara por `canvas` y sube) y el `Scheduler` (puerto de `access-renewer.ts`; el real vive en `browser-scheduler.ts`, H-17-E4)
 * entran por parámetro. Los textos son los de la tabla §3.6, sin código HTTP, sin jerga y sin nombres de archivo en los mensajes agregados.
 *
 * @implements REQ-MED17-002, EDGE-017-003, NFR-017-003
 */
import type { Scheduler } from './access-renewer.ts';
import { MediaApiError } from './media-api.ts';
import { PHOTO_ACCEPT } from './media-view.ts';
import { PhotoReexportError } from './photo-reexport.ts';

/** Tope de archivos por tanda (cliente; no es un límite de producto ni de contrato). */
export const UPLOAD_BATCH_MAX = 20;
/** Envíos simultáneos del cliente: el servidor limita por instancia y compartido, y la preparación por `canvas` es el cuello de botella de memoria en móviles. */
export const UPLOAD_CONCURRENCY = 2;
/** Esperas de un 429 (`ERR-RATE-LIMITED`) antes de cada reintento automático; agotadas, la foto queda `FAILED` y reintentable. */
export const RATE_LIMIT_BACKOFF_MS: readonly number[] = [2000, 4000, 8000];

/** Textos del cargador (§3.6 y botones). */
export const UPLOAD_COPY = {
  choose: 'Elegir fotos',
  help: 'Hasta 20 fotos por vez. JPEG, PNG o WebP, máximo 10 MB cada una.',
  uploading: 'Subiendo…',
  title: 'Subida de fotos',
  listLabel: 'Fotos por subir',
  retry: 'Reintentar',
  remove: 'Quitar',
  finish: 'Terminar',
  queued: 'En espera',
  waiting: 'En espera: servicio ocupado',
  preparing: 'Preparando…',
  running: 'Subiendo…',
  done: 'Subida',
} as const;

const ACCEPTED_MIMES: ReadonlySet<string> = new Set(PHOTO_ACCEPT.split(','));

export type UploadRowStatus = 'QUEUED' | 'PREPARING' | 'UPLOADING' | 'DONE' | 'FAILED' | 'SKIPPED';

export interface UploadEntry {
  readonly id: string;
  readonly name: string;
  readonly sizeBytes: number;
  readonly mime: string;
}

export interface UploadRow {
  readonly id: string;
  readonly name: string;
  readonly sizeBytes: number;
  readonly status: UploadRowStatus;
  /** Texto de fallo, omisión o espera; `null` si no hay nada que decir. */
  readonly detail: string | null;
  readonly retryable: boolean;
  /** En espera por un 429 (el `Scheduler` la reanuda). */
  readonly waiting: boolean;
}

export interface UploadClassification {
  readonly detail: string;
  readonly retryable: boolean;
  readonly stop: 'QUOTA' | 'LIMIT' | null;
  readonly rateLimited: boolean;
}

const FORMAT = 'No se subió: formato no admitido. Usa JPEG, PNG o WebP.';
const TOO_BIG = 'No se subió: pesa más de 10 MB. Prueba con una más pequeña.';
const LIMIT = 'No se subió: el álbum llegó a su límite de fotos.';
const QUOTA = 'No se subió: se agotó el espacio de tus archivos. Elimina fotos o archivos para liberar espacio.';

/** Texto de una foto según el error del envío (§3.6) y cómo afecta a la tanda. */
export function classifyUploadError(error: unknown): UploadClassification {
  const none = { stop: null, rateLimited: false } as const;
  if (error instanceof PhotoReexportError) {
    if (error.reason === 'DECODE') return { ...none, detail: 'No se subió: no se pudo leer la imagen. Prueba con otra foto.', retryable: false };
    if (error.reason === 'ENCODE') return { ...none, detail: 'No se subió: no se pudo preparar la foto. Prueba con otra imagen.', retryable: false };
    return { ...none, detail: TOO_BIG, retryable: false };
  }
  if (error instanceof MediaApiError) {
    const { code, status } = error;
    if (status === 429 || code === 'ERR-RATE-LIMITED') return { detail: 'No se subió: el servicio está ocupado. Inténtalo de nuevo en un momento.', retryable: true, stop: null, rateLimited: true };
    if (code === 'ERR-MEDIA-QUOTA-EXCEEDED') return { detail: QUOTA, retryable: true, stop: 'QUOTA', rateLimited: false };
    if (code === 'ERR-MEDIA-ALBUM-LIMIT') return { detail: LIMIT, retryable: true, stop: 'LIMIT', rateLimited: false };
    if (code === 'ERR-MEDIA-TYPE-NOT-ALLOWED' || status === 415) return { ...none, detail: FORMAT, retryable: false };
    if (code === 'ERR-MEDIA-TOO-LARGE' || status === 413) return { ...none, detail: TOO_BIG, retryable: false };
    if (status === 0) return { ...none, detail: 'No se subió: se perdió la conexión. Revisa tu red e inténtalo de nuevo.', retryable: true };
    if (code === 'ERR-MEDIA-STORAGE-UNAVAILABLE') return { ...none, detail: 'No se subió: el almacenamiento no responde. Inténtalo de nuevo en unos minutos.', retryable: true };
    if (status === 401 || status === 403) return { ...none, detail: 'No se subió: no tienes permiso para subir fotos a este álbum.', retryable: false };
  }
  return { ...none, detail: 'No se subió: no pudimos completar la subida. Inténtalo de nuevo.', retryable: true };
}

/** Etiqueta del botón «Subir» según la selección (singular y plural); sin selección, «Subir» (deshabilitado). */
export function uploadButtonLabel(selected: number): string {
  if (selected <= 0) return 'Subir';
  return selected === 1 ? 'Subir 1 foto' : `Subir ${selected} fotos`;
}

const SKIPPED_BY_STOP: Readonly<Record<'QUOTA' | 'LIMIT', string>> = {
  QUOTA: 'No se intentó: se agotó el espacio de tus archivos.',
  LIMIT: 'No se intentó: el álbum llegó a su límite de fotos.',
};

export type UploadPhase = 'PREPARING' | 'UPLOADING';

export interface UploadQueueOptions {
  readonly entries: readonly UploadEntry[];
  /** Fotos que aún caben en el álbum (`maxPhotosPerPet - photoCount`); `null` si no se conoce (el servidor sigue siendo la autoridad, REQ-ALB5-005). */
  readonly remaining: number | null;
  /** Prepara y sube una foto; rechaza con `MediaApiError` o `PhotoReexportError`. `report` avisa del paso (preparando o subiendo). */
  readonly send: (entry: UploadEntry, report: (phase: UploadPhase) => void) => Promise<void>;
  readonly scheduler: Scheduler;
  /** Al terminar cada corrida (tanda, reintento individual o global): recarga la página y el contador. */
  readonly onFinish: () => void | Promise<void>;
  /** Cada cambio de estado (para volver a pintar). */
  readonly onChange?: () => void;
}

export interface UploadQueue {
  start(): Promise<void>;
  retry(id: string): Promise<void>;
  retryFailed(): Promise<void>;
  /** Quita una foto aún no enviada o ya fallida/omitida; las que van en vuelo o ya subieron no se quitan. */
  remove(id: string): void;
  rows(): readonly UploadRow[];
  canRetryAll(): boolean;
  retryableCount(): number;
  summary(): string;
  progress(): { readonly processed: number; readonly total: number };
  /** `true` mientras hay envíos, esperas o fotos por enviar. */
  isRunning(): boolean;
  /** `true` desde el primer «Subir» y mientras no corre ninguna corrida. */
  isFinished(): boolean;
  /** Deja de lanzar envíos y de avisar (el usuario salió del álbum). */
  dispose(): void;
}

interface Slot {
  id: string;
  name: string;
  sizeBytes: number;
  /** Entró como válida (formato admitido y con cupo): cuenta para el avance. */
  valid: boolean;
  status: UploadRowStatus;
  detail: string | null;
  retryable: boolean;
  waiting: boolean;
  rateAttempts: number;
  cancelWait: (() => void) | null;
  entry: UploadEntry;
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export function createUploadQueue({ entries, remaining, send, scheduler, onFinish, onChange }: UploadQueueOptions): UploadQueue {
  const chosen = entries.slice(0, UPLOAD_BATCH_MAX);
  const overflow = entries.length > UPLOAD_BATCH_MAX ? entries.length : 0;
  let capacityUsed = 0;
  const slots: Slot[] = chosen.map((entry) => {
    const base = { id: entry.id, name: entry.name, sizeBytes: entry.sizeBytes, rateAttempts: 0, cancelWait: null, waiting: false, entry };
    if (!ACCEPTED_MIMES.has(entry.mime)) return { ...base, valid: false, status: 'SKIPPED', detail: FORMAT, retryable: false };
    if (remaining !== null && capacityUsed >= remaining) {
      return { ...base, valid: false, status: 'SKIPPED', detail: `No cabe: el álbum solo admite ${remaining} ${plural(remaining, 'foto', 'fotos')} más.`, retryable: false };
    }
    capacityUsed += 1;
    return { ...base, valid: true, status: 'QUEUED', detail: null, retryable: false };
  });

  let started = false;
  let active = false;
  let disposed = false;
  let stopped: 'QUOTA' | 'LIMIT' | null = null;
  let inFlight = 0;
  let waiting = 0;
  let finishRun: (() => void) | null = null;
  let current: Promise<void> | null = null;

  const changed = (): void => {
    if (!disposed) onChange?.();
  };
  const find = (id: string): Slot | undefined => slots.find((s) => s.id === id);
  const limit = (): number => (waiting > 0 ? 1 : UPLOAD_CONCURRENCY);
  const nextQueued = (): Slot | undefined => slots.find((s) => s.status === 'QUEUED' && !s.waiting);

  function stopBatch(reason: 'QUOTA' | 'LIMIT'): void {
    stopped = reason;
    for (const slot of slots) {
      if (slot.status !== 'QUEUED') continue;
      if (slot.waiting) {
        slot.cancelWait?.();
        slot.cancelWait = null;
        slot.waiting = false;
        waiting -= 1;
      }
      slot.status = 'SKIPPED';
      slot.detail = SKIPPED_BY_STOP[reason];
      slot.retryable = true;
    }
  }

  function fail(slot: Slot, error: unknown): void {
    const c = classifyUploadError(error);
    if (c.rateLimited && stopped === null) {
      if (slot.rateAttempts < RATE_LIMIT_BACKOFF_MS.length) {
        const wait = RATE_LIMIT_BACKOFF_MS[slot.rateAttempts]!;
        slot.rateAttempts += 1;
        slot.status = 'QUEUED';
        slot.waiting = true;
        slot.detail = UPLOAD_COPY.waiting;
        slot.retryable = false;
        waiting += 1;
        slot.cancelWait = scheduler.after(() => {
          if (disposed || !slot.waiting) return;
          slot.cancelWait = null;
          slot.waiting = false;
          slot.detail = null;
          waiting -= 1;
          changed();
          pump();
        }, wait);
        return;
      }
    }
    if (c.rateLimited && stopped !== null) {
      slot.status = 'SKIPPED';
      slot.detail = SKIPPED_BY_STOP[stopped];
      slot.retryable = true;
      return;
    }
    slot.status = 'FAILED';
    slot.detail = c.detail;
    slot.retryable = c.retryable;
    if (c.stop !== null && stopped === null) stopBatch(c.stop);
  }

  function launch(slot: Slot): void {
    slot.status = 'PREPARING';
    slot.detail = null;
    inFlight += 1;
    changed();
    send(slot.entry, (phase) => {
      if (disposed || slot.status === 'DONE' || slot.status === 'FAILED') return;
      slot.status = phase;
      changed();
    }).then(
      () => {
        slot.status = 'DONE';
        slot.detail = null;
        slot.retryable = false;
      },
      (error: unknown) => fail(slot, error),
    ).finally(() => {
      inFlight -= 1;
      changed();
      pump();
    });
  }

  function pump(): void {
    if (disposed || !active) return;
    if (stopped === null) {
      for (let next = nextQueued(); next !== undefined && inFlight < limit(); next = nextQueued()) launch(next);
    }
    if (inFlight === 0 && waiting === 0 && (stopped !== null || nextQueued() === undefined)) {
      active = false;
      const done = finishRun;
      finishRun = null;
      current = null;
      void Promise.resolve(onFinish()).finally(() => {
        changed();
        done?.();
      });
    }
  }

  function run(): Promise<void> {
    if (disposed) return Promise.resolve();
    if (!active) {
      active = true;
      started = true;
      stopped = null;
      current = new Promise<void>((resolve) => {
        finishRun = resolve;
      });
    }
    const promise = current ?? Promise.resolve();
    changed();
    pump();
    return promise;
  }

  function requeue(slot: Slot): void {
    slot.status = 'QUEUED';
    slot.detail = null;
    slot.retryable = false;
    slot.waiting = false;
    slot.rateAttempts = 0;
    slot.valid = true;
  }
  const isRetryable = (slot: Slot): boolean => slot.retryable && (slot.status === 'FAILED' || slot.status === 'SKIPPED');

  function progress(): { readonly processed: number; readonly total: number } {
    const counted = slots.filter((s) => s.valid);
    return { processed: counted.filter((s) => s.status === 'DONE' || s.status === 'FAILED' || s.status === 'SKIPPED').length, total: counted.length };
  }

  return {
    start: () => run(),
    retry(id) {
      const slot = find(id);
      if (slot === undefined || !isRetryable(slot)) return Promise.resolve();
      requeue(slot);
      return run();
    },
    retryFailed() {
      const targets = slots.filter(isRetryable);
      if (targets.length === 0) return Promise.resolve();
      for (const slot of targets) requeue(slot);
      return run();
    },
    remove(id) {
      const slot = find(id);
      if (slot === undefined) return;
      const removable = slot.status === 'FAILED' || slot.status === 'SKIPPED' || (slot.status === 'QUEUED' && !active);
      if (!removable) return;
      slots.splice(slots.indexOf(slot), 1);
      changed();
    },
    rows: () => slots.map(({ id, name, sizeBytes, status, detail, retryable, waiting: isWaiting }) => ({ id, name, sizeBytes, status, detail, retryable, waiting: isWaiting })),
    canRetryAll: () => !active && slots.filter(isRetryable).length >= 2,
    retryableCount: () => slots.filter(isRetryable).length,
    progress,
    summary() {
      if (!started) return overflow > 0 ? `Elegiste ${overflow} fotos; se agregaron las primeras ${UPLOAD_BATCH_MAX}. Sube las demás después.` : '';
      const { processed, total } = progress();
      if (active) return `Subiendo fotos: ${processed} de ${total} procesadas.`;
      const done = slots.filter((s) => s.status === 'DONE').length;
      if (done === slots.length && done > 0) return `Listo: ${done} ${plural(done, 'foto subida', 'fotos subidas')}.`;
      if (done === 0) return 'No se subió ninguna foto. Revisa el detalle de cada una.';
      return `Terminó: ${done} ${plural(done, 'subida', 'subidas')} y ${slots.length - done} sin subir. Revisa el detalle de cada foto.`;
    },
    isRunning: () => active,
    isFinished: () => started && !active,
    dispose() {
      disposed = true;
      for (const slot of slots) slot.cancelWait?.();
    },
  };
}
