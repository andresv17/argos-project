import { describe, expect, it } from 'vitest';
import { MediaApiError } from '../../../src/presentation/web/media-api.ts';
import { PhotoReexportError } from '../../../src/presentation/web/photo-reexport.ts';
import type { Scheduler } from '../../../src/presentation/web/access-renewer.ts';

/**
 * T2351 (Feature 017, Bloque E, GH #122; PRUEBAS ROJAS hasta T2353; `/keymaker`): COLA PURA del cargador multiple del album (REQ-MED17-002, EDGE-017-003; criterios U2-U6, U13 y G6 del acta
 * `claude/sati-017-T2350-2026-12-01.md` §3). Sin DOM ni temporizadores reales: el `send` es un doble controlado y el `Scheduler` (puerto de `access-renewer.ts`, H-17-E4) esta inyectado.
 *
 * Contrato que fija esta prueba para T2353 (modulo `src/presentation/web/upload-queue.ts`, inexistente hasta T2353; ver `QueueModule`): `UPLOAD_BATCH_MAX` (20), `UPLOAD_CONCURRENCY` (2),
 * `RATE_LIMIT_BACKOFF_MS` ([2000, 4000, 8000]), `classifyUploadError(error)` y `uploadButtonLabel(n)` y `createUploadQueue({ entries, remaining, send, scheduler, onFinish })` con `start`, `retry(id)`, `retryFailed`, `rows`,
 * `canRetryAll`, `summary` y `progress`. El `send` recibe la entrada y rechaza con `MediaApiError` / `PhotoReexportError` (el cliente real prepara por canvas y sube). Los textos son los de §3.6, literales.
 * Sin nombres de archivo en resumenes ni en textos de error de fila.
 *
 * @implements REQ-MED17-002, EDGE-017-003, SC-017-007, NFR-017-003
 */
type Status = 'QUEUED' | 'PREPARING' | 'UPLOADING' | 'DONE' | 'FAILED' | 'SKIPPED';
interface Entry { readonly id: string; readonly name: string; readonly sizeBytes: number; readonly mime: string }
interface Row { readonly id: string; readonly name: string; readonly status: Status; readonly detail: string | null; readonly retryable: boolean; readonly waiting: boolean }
interface Queue {
  start(): Promise<void>;
  retry(id: string): Promise<void>;
  retryFailed(): Promise<void>;
  rows(): readonly Row[];
  canRetryAll(): boolean;
  summary(): string;
  progress(): { readonly processed: number; readonly total: number };
}
interface Options { readonly entries: readonly Entry[]; readonly remaining: number | null; readonly send: (entry: Entry) => Promise<void>; readonly scheduler: Scheduler; readonly onFinish: () => void | Promise<void> }
interface Classified { readonly detail: string; readonly retryable: boolean; readonly stop: 'QUOTA' | 'LIMIT' | null; readonly rateLimited: boolean }
interface QueueModule {
  readonly UPLOAD_BATCH_MAX: number;
  readonly UPLOAD_CONCURRENCY: number;
  readonly RATE_LIMIT_BACKOFF_MS: readonly number[];
  uploadButtonLabel(selected: number): string;
  classifyUploadError(error: unknown): Classified;
  createUploadQueue(options: Options): Queue;
}

const MODULE_PATH = '../../../src/presentation/web/upload-queue.ts';
async function load(): Promise<QueueModule> {
  return (await import(/* @vite-ignore */ MODULE_PATH)) as QueueModule;
}

const entry = (n: number, extra: Partial<Entry> = {}): Entry => ({ id: `f${n}`, name: `foto-${n}.jpg`, sizeBytes: 1_000, mime: 'image/jpeg', ...extra });
const entries = (n: number): Entry[] => Array.from({ length: n }, (_, i) => entry(i + 1));
const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  await new Promise<void>((resolve) => setImmediate(resolve));
};
const api = (code: string, status: number): MediaApiError => new MediaApiError(code, status);
const RATE = (): MediaApiError => api('ERR-RATE-LIMITED', 429);

interface Call { readonly entry: Entry; resolve(): void; reject(error: unknown): void }
async function setup(items: readonly Entry[], opts: { remaining?: number | null } = {}) {
  const m = await load();
  const calls: Call[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const timers: { readonly run: () => void; readonly ms: number; cancelled: boolean }[] = [];
  const scheduler: Scheduler = {
    after(run, ms) {
      const timer = { run, ms, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  };
  let finishes = 0;
  const send = (e: Entry): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      calls.push({
        entry: e,
        resolve: () => {
          inFlight -= 1;
          resolve();
        },
        reject: (error) => {
          inFlight -= 1;
          reject(error);
        },
      });
    });
  const queue = m.createUploadQueue({ entries: items, remaining: opts.remaining ?? null, send, scheduler, onFinish: () => { finishes += 1; } });
  const row = (id: string): Row => queue.rows().find((r) => r.id === id)!;
  return { m, queue, calls, timers, row, finishes: () => finishes, maxInFlight: () => maxInFlight };
}

describe('T2351 constantes y clasificacion de errores (§3.3, §3.4, §3.6; U3, G6)', () => {
  it('[REQ-MED17-002] tope por tanda 20, concurrencia del cliente 2 y esperas del 429 a 2, 4 y 8 s', async () => {
    const m = await load();
    expect([m.UPLOAD_BATCH_MAX, m.UPLOAD_CONCURRENCY]).toEqual([20, 2]);
    expect(m.RATE_LIMIT_BACKOFF_MS).toEqual([2000, 4000, 8000]);
  });

  it('[REQ-MED17-002][U1] etiqueta de «Subir» con singular y plural (la mitad «con seleccion habilitado» de t725-t726)', async () => {
    const m = await load();
    expect([m.uploadButtonLabel(1), m.uploadButtonLabel(5), m.uploadButtonLabel(20)]).toEqual(['Subir 1 foto', 'Subir 5 fotos', 'Subir 20 fotos']);
  });

  it.each([
    ['formato (415)', api('ERR-MEDIA-TYPE-NOT-ALLOWED', 415), 'No se subió: formato no admitido. Usa JPEG, PNG o WebP.', false],
    ['ilegible (DECODE)', new PhotoReexportError('DECODE'), 'No se subió: no se pudo leer la imagen. Prueba con otra foto.', false],
    ['preparacion (ENCODE)', new PhotoReexportError('ENCODE'), 'No se subió: no se pudo preparar la foto. Prueba con otra imagen.', false],
    ['mas de 10 MB (TOO_LARGE)', new PhotoReexportError('TOO_LARGE'), 'No se subió: pesa más de 10 MB. Prueba con una más pequeña.', false],
    ['mas de 10 MB (413)', api('ERR-MEDIA-TOO-LARGE', 413), 'No se subió: pesa más de 10 MB. Prueba con una más pequeña.', false],
    ['limite del album (409)', api('ERR-MEDIA-ALBUM-LIMIT', 409), 'No se subió: el álbum llegó a su límite de fotos.', null],
    ['cuota (409)', api('ERR-MEDIA-QUOTA-EXCEEDED', 409), 'No se subió: se agotó el espacio de tus archivos. Elimina fotos o archivos para liberar espacio.', null],
    ['red caida (estado 0)', api('ERR-INTERNAL-UNEXPECTED', 0), 'No se subió: se perdió la conexión. Revisa tu red e inténtalo de nuevo.', true],
    ['almacenamiento (503)', api('ERR-MEDIA-STORAGE-UNAVAILABLE', 503), 'No se subió: el almacenamiento no responde. Inténtalo de nuevo en unos minutos.', true],
    ['sin permiso (403)', api('ERR-AUTH-FORBIDDEN', 403), 'No se subió: no tienes permiso para subir fotos a este álbum.', false],
    ['otro (500)', api('ERR-INTERNAL-UNEXPECTED', 500), 'No se subió: no pudimos completar la subida. Inténtalo de nuevo.', true],
  ] as const)('[EDGE-017-003][U3] %s', async (_label, error, detail, retryable) => {
    const m = await load();
    const c = m.classifyUploadError(error);
    expect(c.detail).toBe(detail);
    if (retryable !== null) expect(c.retryable).toBe(retryable);
    expect(c.detail).not.toMatch(/error|ERR-|\b40[0-9]\b|\b41[0-9]\b|\b429\b|\b50[0-9]\b|blob/i);
  });

  it('[EDGE-017-003][U4] el 409 de cuota y el de limite del album son paradas distintas; el 429 se marca como espera, no como fallo', async () => {
    const m = await load();
    expect(m.classifyUploadError(api('ERR-MEDIA-QUOTA-EXCEEDED', 409)).stop).toBe('QUOTA');
    expect(m.classifyUploadError(api('ERR-MEDIA-ALBUM-LIMIT', 409)).stop).toBe('LIMIT');
    expect(m.classifyUploadError(api('ERR-MEDIA-STORAGE-UNAVAILABLE', 503)).stop).toBeNull();
    expect(m.classifyUploadError(RATE()).rateLimited).toBe(true);
    expect(m.classifyUploadError(api('ERR-MEDIA-TOO-LARGE', 413)).rateLimited).toBe(false);
  });
});

describe('T2351 cola: concurrencia y orden (U2)', () => {
  it('[REQ-MED17-002][U2] con 6 fotos nunca hay mas de 2 en vuelo, se inicia en el orden de la lista y las filas DONE no se reenvian', async () => {
    const t = await setup(entries(6));
    const done = t.queue.start();
    await flush();
    expect(t.calls.map((c) => c.entry.id)).toEqual(['f1', 'f2']);
    for (let i = 0; i < 6; i += 1) {
      t.calls[i]!.resolve();
      await flush();
    }
    await done;
    expect(t.calls.map((c) => c.entry.id)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5', 'f6']);
    expect(t.maxInFlight()).toBe(2);
    expect(t.queue.rows().map((r) => r.status)).toEqual(['DONE', 'DONE', 'DONE', 'DONE', 'DONE', 'DONE']);
    expect(t.finishes()).toBe(1);
  });

  it('[REQ-MED17-002][U2] la fila en curso se marca UPLOADING (o PREPARING) y las demas siguen QUEUED', async () => {
    const t = await setup(entries(3));
    void t.queue.start();
    await flush();
    expect(t.queue.rows().map((r) => r.status === 'PREPARING' || r.status === 'UPLOADING' ? 'RUN' : r.status)).toEqual(['RUN', 'RUN', 'QUEUED']);
  });
});

describe('T2351 cola: resultado por archivo y errores parciales (U3, EDGE-017-003)', () => {
  it('[EDGE-017-003][U3] [valida, >10 MB, .gif, valida, 415, 5xx]: un estado final por fila, el texto exacto de §3.6 y el resumen «Terminó: 2 subidas y 4 sin subir…»', async () => {
    const items = [entry(1), entry(2), entry(3, { name: 'animacion.gif', mime: 'image/gif' }), entry(4), entry(5), entry(6)];
    const t = await setup(items);
    const done = t.queue.start();
    await flush();
    const failWith: Record<string, unknown> = { f2: new PhotoReexportError('TOO_LARGE'), f5: api('ERR-MEDIA-TYPE-NOT-ALLOWED', 415), f6: api('ERR-INTERNAL-UNEXPECTED', 500) };
    for (let i = 0; i < t.calls.length; i += 1) {
      const call = t.calls[i]!;
      if (call.entry.id in failWith) call.reject(failWith[call.entry.id]);
      else call.resolve();
      await flush();
    }
    await done;
    expect(t.calls.map((c) => c.entry.id)).toEqual(['f1', 'f2', 'f4', 'f5', 'f6']);
    expect(t.queue.rows().map((r) => [r.id, r.status, r.detail])).toEqual([
      ['f1', 'DONE', null],
      ['f2', 'FAILED', 'No se subió: pesa más de 10 MB. Prueba con una más pequeña.'],
      ['f3', 'SKIPPED', 'No se subió: formato no admitido. Usa JPEG, PNG o WebP.'],
      ['f4', 'DONE', null],
      ['f5', 'FAILED', 'No se subió: formato no admitido. Usa JPEG, PNG o WebP.'],
      ['f6', 'FAILED', 'No se subió: no pudimos completar la subida. Inténtalo de nuevo.'],
    ]);
    expect(t.queue.summary()).toBe('Terminó: 2 subidas y 4 sin subir. Revisa el detalle de cada foto.');
    expect(t.finishes()).toBe(1);
  });

  it('[EDGE-017-003][U3] resumenes: en curso, todas bien (plural y singular) y ninguna; sin nombres de archivo', async () => {
    const running = await setup(entries(3));
    void running.queue.start();
    await flush();
    running.calls[0]!.resolve();
    await flush();
    expect(running.queue.summary()).toBe('Subiendo fotos: 1 de 3 procesadas.');
    expect(running.queue.progress()).toEqual({ processed: 1, total: 3 });

    for (const [n, text] of [[3, 'Listo: 3 fotos subidas.'], [1, 'Listo: 1 foto subida.']] as const) {
      const t = await setup(entries(n));
      const done = t.queue.start();
      await flush();
      for (let i = 0; i < n; i += 1) {
        t.calls[i]!.resolve();
        await flush();
      }
      await done;
      expect(t.queue.summary()).toBe(text);
    }

    const none = await setup(entries(2));
    const done = none.queue.start();
    await flush();
    none.calls[0]!.reject(api('ERR-INTERNAL-UNEXPECTED', 500));
    none.calls[1]!.reject(api('ERR-INTERNAL-UNEXPECTED', 500));
    await flush();
    await done;
    expect(none.queue.summary()).toBe('No se subió ninguna foto. Revisa el detalle de cada una.');
    expect(none.queue.summary()).not.toContain('foto-');
  });
});

describe('T2351 cola: cuota o limite a mitad de la tanda (U4, EDGE-017-003)', () => {
  it('[EDGE-017-003][U4] un 409 de cuota en la fila 3 con 2 en vuelo: se conservan las DONE, las QUEUED pasan a «No se intentó…», no hay envios posteriores y onFinish se llama una sola vez', async () => {
    const t = await setup(entries(6));
    const done = t.queue.start();
    await flush();
    t.calls[0]!.resolve();
    await flush();
    expect(t.calls.map((c) => c.entry.id)).toEqual(['f1', 'f2', 'f3']);
    t.calls[2]!.reject(api('ERR-MEDIA-QUOTA-EXCEEDED', 409));
    await flush();
    t.calls[1]!.resolve();
    await flush();
    await done;
    expect(t.calls).toHaveLength(3);
    expect(t.queue.rows().map((r) => r.status)).toEqual(['DONE', 'DONE', 'FAILED', 'SKIPPED', 'SKIPPED', 'SKIPPED']);
    expect(t.row('f4').detail).toBe('No se intentó: se agotó el espacio de tus archivos.');
    expect(t.row('f3').detail).toBe('No se subió: se agotó el espacio de tus archivos. Elimina fotos o archivos para liberar espacio.');
    expect(t.finishes()).toBe(1);
  });

  it('[EDGE-017-003][U4] un 409 de limite del album omite con «No se intentó: el álbum llegó a su límite de fotos.» y las omitidas por parada son reintentables', async () => {
    const t = await setup(entries(4));
    const done = t.queue.start();
    await flush();
    t.calls[0]!.reject(api('ERR-MEDIA-ALBUM-LIMIT', 409));
    t.calls[1]!.resolve();
    await flush();
    await done;
    expect(t.row('f3').detail).toBe('No se intentó: el álbum llegó a su límite de fotos.');
    expect(t.row('f3').retryable).toBe(true);
    expect(t.row('f2').status).toBe('DONE');
  });
});

describe('T2351 cola: 429 es espera, no fallo (U5)', () => {
  it('[EDGE-017-003][U5] una fila con 429 vuelve a QUEUED en espera y el Scheduler recibe 2000, 4000 y 8000 ms; al cuarto 429 queda FAILED reintentable', async () => {
    const t = await setup(entries(1));
    const done = t.queue.start();
    await flush();
    const waits: number[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      t.calls[attempt]!.reject(RATE());
      await flush();
      expect(t.row('f1').status).toBe('QUEUED');
      expect(t.row('f1').waiting).toBe(true);
      expect(t.row('f1').detail).toBe('En espera: servicio ocupado');
      const timer = t.timers[t.timers.length - 1]!;
      waits.push(timer.ms);
      timer.run();
      await flush();
    }
    expect(waits).toEqual([2000, 4000, 8000]);
    expect(t.calls).toHaveLength(4);
    t.calls[3]!.reject(RATE());
    await flush();
    await done;
    expect(t.row('f1').status).toBe('FAILED');
    expect(t.row('f1').detail).toBe('No se subió: el servicio está ocupado. Inténtalo de nuevo en un momento.');
    expect(t.row('f1').retryable).toBe(true);
    expect(t.timers).toHaveLength(3);
  });

  it('[EDGE-017-003][U5] mientras una fila espera por 429 la concurrencia efectiva baja a 1: el segundo hueco no se usa con otra en vuelo', async () => {
    const t = await setup(entries(3));
    void t.queue.start();
    await flush();
    expect(t.calls.map((c) => c.entry.id)).toEqual(['f1', 'f2']);
    t.calls[0]!.reject(RATE());
    await flush();
    expect(t.calls).toHaveLength(2);
    t.calls[1]!.resolve();
    await flush();
    expect(t.calls.map((c) => c.entry.id)).toContain('f3');
  });
});

describe('T2351 cola: seleccion, tope y cupo previo (U6, §3.3)', () => {
  it('[REQ-MED17-002][U6] con 25 fotos elegidas entran solo 20 y el resumen informa «primeras 20»', async () => {
    const t = await setup(entries(25));
    expect(t.queue.rows()).toHaveLength(20);
    expect(t.queue.rows().map((r) => r.id)).toEqual(entries(20).map((e) => e.id));
    expect(t.queue.summary()).toBe('Elegiste 25 fotos; se agregaron las primeras 20. Sube las demás después.');
  });

  it('[REQ-MED17-002][U6] con cupo restante 3 y 5 validas, las filas 4 y 5 salen SKIPPED «No cabe…» y nunca llegan a send; con 1, singular «1 foto más»', async () => {
    const t = await setup(entries(5), { remaining: 3 });
    expect(t.queue.rows().map((r) => r.status)).toEqual(['QUEUED', 'QUEUED', 'QUEUED', 'SKIPPED', 'SKIPPED']);
    expect(t.row('f4').detail).toBe('No cabe: el álbum solo admite 3 fotos más.');
    expect(t.row('f4').retryable).toBe(false);
    const done = t.queue.start();
    await flush();
    for (let i = 0; i < 3; i += 1) {
      t.calls[i]!.resolve();
      await flush();
    }
    await done;
    expect(t.calls.map((c) => c.entry.id)).toEqual(['f1', 'f2', 'f3']);
    const one = await setup(entries(2), { remaining: 1 });
    expect(one.row('f2').detail).toBe('No cabe: el álbum solo admite 1 foto más.');
    expect(one.row('f2').retryable).toBe(false);
  });

  it('[REQ-MED17-002][U3] un archivo fuera de JPEG/PNG/WebP entra como SKIPPED sin enviarse; no se compara el tamano original con 10 MB (manda la reexportacion y el 413)', async () => {
    const t = await setup([entry(1, { mime: 'application/pdf' }), entry(2, { sizeBytes: 50 * 1024 * 1024 })]);
    expect(t.row('f1').status).toBe('SKIPPED');
    expect(t.row('f1').retryable).toBe(false);
    expect(t.row('f2').status).toBe('QUEUED');
  });
});

describe('T2351 cola: reintento individual y global (U7, EDGE-017-003)', () => {
  it('[EDGE-017-003][U7] «Reintentar» por fila reenvia SOLO esa fila (1 envio mas) y onFinish vuelve a llamarse al terminar con exito', async () => {
    const t = await setup(entries(3));
    const done = t.queue.start();
    await flush();
    t.calls[0]!.resolve();
    t.calls[1]!.reject(api('ERR-MEDIA-STORAGE-UNAVAILABLE', 503));
    await flush();
    t.calls[2]!.resolve();
    await flush();
    await done;
    expect(t.queue.canRetryAll()).toBe(false);
    expect(t.finishes()).toBe(1);
    const retried = t.queue.retry('f2');
    await flush();
    expect(t.calls.map((c) => c.entry.id)).toEqual(['f1', 'f2', 'f3', 'f2']);
    t.calls[3]!.resolve();
    await flush();
    await retried;
    expect(t.row('f2').status).toBe('DONE');
    expect(t.finishes()).toBe(2);
  });

  it('[EDGE-017-003][U7] «Reintentar las que fallaron» solo existe con 2 o mas reintentables y reenvia solo esas, en orden, sin tocar las DONE', async () => {
    const t = await setup(entries(4));
    const done = t.queue.start();
    await flush();
    t.calls[0]!.resolve();
    t.calls[1]!.reject(api('ERR-INTERNAL-UNEXPECTED', 0));
    await flush();
    t.calls[2]!.reject(api('ERR-INTERNAL-UNEXPECTED', 500));
    await flush();
    t.calls[3]!.resolve();
    await flush();
    await done;
    expect(t.queue.canRetryAll()).toBe(true);
    const again = t.queue.retryFailed();
    await flush();
    expect(t.calls.slice(4).map((c) => c.entry.id)).toEqual(['f2', 'f3']);
    t.calls[4]!.resolve();
    await flush();
    t.calls[5]!.resolve();
    await flush();
    await again;
    expect(t.queue.rows().map((r) => r.status)).toEqual(['DONE', 'DONE', 'DONE', 'DONE']);
    expect(t.queue.canRetryAll()).toBe(false);
  });

  it('[EDGE-017-003][U7] las filas no reintentables (formato, ilegible, >10 MB, sin permiso) no reenvian nada ni cuentan para «Reintentar las que fallaron»', async () => {
    const t = await setup(entries(3));
    const done = t.queue.start();
    await flush();
    t.calls[0]!.reject(new PhotoReexportError('DECODE'));
    t.calls[1]!.reject(api('ERR-AUTH-FORBIDDEN', 403));
    await flush();
    t.calls[2]!.reject(new PhotoReexportError('TOO_LARGE'));
    await flush();
    await done;
    expect(t.queue.rows().map((r) => r.retryable)).toEqual([false, false, false]);
    expect(t.queue.canRetryAll()).toBe(false);
    await t.queue.retry('f1');
    await flush();
    expect(t.calls).toHaveLength(3);
  });

  it('[EDGE-017-003][U7] las omitidas por parada de cuota se pueden reintentar solo cuando la persona libero espacio (1 envio por fila)', async () => {
    const t = await setup(entries(3));
    const done = t.queue.start();
    await flush();
    t.calls[0]!.reject(api('ERR-MEDIA-QUOTA-EXCEEDED', 409));
    t.calls[1]!.reject(api('ERR-MEDIA-QUOTA-EXCEEDED', 409));
    await flush();
    await done;
    expect(t.row('f3').status).toBe('SKIPPED');
    const retried = t.queue.retry('f3');
    await flush();
    expect(t.calls.map((c) => c.entry.id)).toEqual(['f1', 'f2', 'f3']);
    t.calls[2]!.resolve();
    await flush();
    await retried;
    expect(t.row('f3').status).toBe('DONE');
  });
});

describe('T2351 cola: sin temporizadores propios ni DOM (U13, H-17-E4, G3)', () => {
  it('[U13] el modulo de la cola no usa setTimeout/setInterval, ni blob:, ni fetch, ni importa nada fuera de react y modulos propios', async () => {
    const { existsSync, readFileSync } = await import('node:fs');
    const path = 'src/presentation/web/upload-queue.ts';
    expect(existsSync(path)).toBe(true);
    const source = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(source).not.toMatch(/\bsetTimeout\b|\bsetInterval\b|\bblob:|createObjectURL|\bfetch\s*\(|https?:\/\//);
    for (const spec of [...source.matchAll(/from\s+'([^']+)'/g)].map((x) => x[1]!)) expect(spec.startsWith('.') || spec === 'react', spec).toBe(true);
  });
});
