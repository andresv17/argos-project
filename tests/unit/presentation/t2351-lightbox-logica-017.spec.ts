import { describe, expect, it } from 'vitest';

/**
 * T2351 (Feature 017, Bloque E, GH #122; PRUEBAS ROJAS hasta T2352; `/keymaker`): logica PURA del `ImageLightbox` unico (REQ-MED17-001, EDGE-017-006, SC-017-007). Diseno vinculante:
 * `claude/sati-017-T2350-2026-12-01.md` §2 (copy §2.7, maquina §2.4, funciones puras §2.6) y criterios L1, L8 y G6. H-17-E3: vitest corre en `node` sin DOM, asi que el foco, `Escape` y el clic en el fondo
 * NO se prueban aqui: se prueban sus DECISIONES puras (`decideBackdropClose`, `lightboxReturnTarget`) y el comportamiento de DOM queda para T2355 (e2e L2-L7, L10-L12).
 *
 * Contrato que fija esta prueba para T2352 (modulo `src/presentation/web/image-lightbox.ts`, inexistente hasta T2352; ver `LightboxModule`): `lightboxReducer` + `LIGHTBOX_CLOSED` (estado inicial), `decideBackdropClose`,
 * `lightboxReturnTarget`, `lightboxErrorKind`, `LIGHTBOX_COPY`, `LIGHTBOX_SURFACES`, `opensInLightbox`, `lightboxTriggerLabel` y `lightboxAlt`. Sin PII (nombres sinteticos).
 *
 * @implements REQ-MED17-001, EDGE-017-006, SC-017-007
 */
type Kind = 'LOAD' | 'GONE' | 'FORBIDDEN';
type Status = 'CLOSED' | 'LOADING' | 'READY' | 'ERROR';
interface State { readonly status: Status; readonly attempt: number; readonly autoRetried: 0 | 1; readonly error: Kind | null }
type Event =
  | { readonly type: 'OPEN' }
  | { readonly type: 'LOADED'; readonly attempt: number }
  | { readonly type: 'FAILED'; readonly attempt: number; readonly kind: Kind }
  | { readonly type: 'RETRY' }
  | { readonly type: 'CLOSE' };
type SurfaceId = 'PET_PROFILE' | 'ACCOUNT_PROFILE' | 'ALBUM' | 'HOUSEHOLD' | 'SCENE' | 'FILES';
interface Surface { readonly id: SurfaceId; readonly trigger: string; readonly source: string; readonly fallback: string }
interface LabelData { readonly name?: string; readonly petName?: string; readonly index?: number; readonly total?: number; readonly uploadedText?: string; readonly shown?: number; readonly originalName?: string }
interface LightboxModule {
  readonly LIGHTBOX_CLOSED: State;
  lightboxReducer(state: State, event: Event): State;
  decideBackdropClose(input: { readonly downOnStage: boolean; readonly clickOnStage: boolean }): boolean;
  lightboxReturnTarget(input: { readonly triggerConnected: boolean }): 'TRIGGER' | 'FALLBACK';
  lightboxErrorKind(input: { readonly status?: number; readonly code?: string }): Kind;
  readonly LIGHTBOX_COPY: Readonly<Record<string, string>>;
  readonly LIGHTBOX_SURFACES: readonly Surface[];
  opensInLightbox(surface: SurfaceId, mime?: string): boolean;
  lightboxTriggerLabel(surface: SurfaceId, data: LabelData): string;
  lightboxAlt(surface: SurfaceId, data: LabelData): string;
}

const MODULE_PATH = '../../../src/presentation/web/image-lightbox.ts';
async function load(): Promise<LightboxModule> {
  return (await import(/* @vite-ignore */ MODULE_PATH)) as LightboxModule;
}
const run = (m: LightboxModule, events: readonly Event[], from: State = m.LIGHTBOX_CLOSED): State => events.reduce((s, e) => m.lightboxReducer(s, e), from);
const opened = (m: LightboxModule): State => m.lightboxReducer(m.LIGHTBOX_CLOSED, { type: 'OPEN' });

describe('T2351 lightboxReducer: maquina de estados de §2.4 (L8, EDGE-017-006)', () => {
  it('[REQ-MED17-001][L8] OPEN lleva de CLOSED a LOADING sin error y con el contador de reintento automatico en 0', async () => {
    const m = await load();
    const s = opened(m);
    expect([s.status, s.autoRetried, s.error]).toEqual(['LOADING', 0, null]);
    expect(m.LIGHTBOX_CLOSED.status).toBe('CLOSED');
  });

  it('[REQ-MED17-001][L8] LOADED con el intento vigente lleva LOADING a READY', async () => {
    const m = await load();
    const s = opened(m);
    expect(m.lightboxReducer(s, { type: 'LOADED', attempt: s.attempt }).status).toBe('READY');
  });

  it('[EDGE-017-006][L8] el primer fallo de carga (LOAD) reintenta UNA vez en automatico: vuelve a LOADING con intento nuevo y autoRetried 1', async () => {
    const m = await load();
    const s = opened(m);
    const next = m.lightboxReducer(s, { type: 'FAILED', attempt: s.attempt, kind: 'LOAD' });
    expect([next.status, next.autoRetried, next.error]).toEqual(['LOADING', 1, null]);
    expect(next.attempt).toBeGreaterThan(s.attempt);
  });

  it('[EDGE-017-006][L8] el segundo fallo seguido (LOAD) pasa a ERROR de tipo LOAD: nunca un tercer intento silencioso', async () => {
    const m = await load();
    const first = opened(m);
    const second = m.lightboxReducer(first, { type: 'FAILED', attempt: first.attempt, kind: 'LOAD' });
    const last = m.lightboxReducer(second, { type: 'FAILED', attempt: second.attempt, kind: 'LOAD' });
    expect([last.status, last.error, last.autoRetried]).toEqual(['ERROR', 'LOAD', 1]);
  });

  it.each(['GONE', 'FORBIDDEN'] as const)('[EDGE-017-006][L8] un fallo %s va directo a ERROR de ese tipo, sin reintento automatico', async (kind) => {
    const m = await load();
    const s = opened(m);
    const next = m.lightboxReducer(s, { type: 'FAILED', attempt: s.attempt, kind });
    expect([next.status, next.error, next.autoRetried]).toEqual(['ERROR', kind, 0]);
  });

  it('[EDGE-017-006][L8] «Reintentar» solo actua en ERROR de tipo LOAD: vuelve a LOADING con intento nuevo y el contador automatico en 0; en GONE/FORBIDDEN no cambia nada', async () => {
    const m = await load();
    const first = opened(m);
    const second = m.lightboxReducer(first, { type: 'FAILED', attempt: first.attempt, kind: 'LOAD' });
    const failed = m.lightboxReducer(second, { type: 'FAILED', attempt: second.attempt, kind: 'LOAD' });
    const retried = m.lightboxReducer(failed, { type: 'RETRY' });
    expect([retried.status, retried.autoRetried, retried.error]).toEqual(['LOADING', 0, null]);
    expect(retried.attempt).toBeGreaterThan(failed.attempt);
    const gone = m.lightboxReducer(opened(m), { type: 'FAILED', attempt: opened(m).attempt, kind: 'GONE' });
    expect(m.lightboxReducer(gone, { type: 'RETRY' })).toEqual(gone);
  });

  it('[L8] un resultado de un intento obsoleto no cambia el estado (LOADED o FAILED tardios tras un reintento)', async () => {
    const m = await load();
    const first = opened(m);
    const second = m.lightboxReducer(first, { type: 'FAILED', attempt: first.attempt, kind: 'LOAD' });
    expect(m.lightboxReducer(second, { type: 'LOADED', attempt: first.attempt })).toEqual(second);
    expect(m.lightboxReducer(second, { type: 'FAILED', attempt: first.attempt, kind: 'GONE' })).toEqual(second);
  });

  it.each(['LOADING', 'READY', 'ERROR'] as const)('[L8] CLOSE desde %s vuelve a CLOSED y un resultado tardio del intento anterior no reabre nada', async (from) => {
    const m = await load();
    const base = opened(m);
    const s: State =
      from === 'LOADING' ? base
      : from === 'READY' ? m.lightboxReducer(base, { type: 'LOADED', attempt: base.attempt })
      : m.lightboxReducer(base, { type: 'FAILED', attempt: base.attempt, kind: 'GONE' });
    const closed = m.lightboxReducer(s, { type: 'CLOSE' });
    expect(closed.status).toBe('CLOSED');
    expect(m.lightboxReducer(closed, { type: 'LOADED', attempt: s.attempt }).status).toBe('CLOSED');
    const reopened = m.lightboxReducer(closed, { type: 'OPEN' });
    expect(reopened.attempt).toBeGreaterThan(s.attempt);
    expect(m.lightboxReducer(reopened, { type: 'LOADED', attempt: s.attempt }).status).toBe('LOADING');
  });

  it('[L8] la secuencia completa de la URL caducada: abre, falla, reintenta solo, carga -> READY con exactamente un reintento automatico', async () => {
    const m = await load();
    const first = opened(m);
    const second = run(m, [{ type: 'FAILED', attempt: first.attempt, kind: 'LOAD' }], first);
    const ready = m.lightboxReducer(second, { type: 'LOADED', attempt: second.attempt });
    expect([ready.status, ready.autoRetried, ready.error]).toEqual(['READY', 1, null]);
  });
});

describe('T2351 decisiones puras de cierre y foco (L3, L4; H-17-E3)', () => {
  it('[L3] decideBackdropClose cierra SOLO si pointerdown y click ocurrieron sobre el fondo (las cuatro combinaciones)', async () => {
    const m = await load();
    expect(m.decideBackdropClose({ downOnStage: true, clickOnStage: true })).toBe(true);
    expect(m.decideBackdropClose({ downOnStage: true, clickOnStage: false })).toBe(false);
    expect(m.decideBackdropClose({ downOnStage: false, clickOnStage: true })).toBe(false);
    expect(m.decideBackdropClose({ downOnStage: false, clickOnStage: false })).toBe(false);
  });

  it('[L4] lightboxReturnTarget devuelve el foco al disparador si sigue conectado y, si no, al encabezado de la superficie (nunca body)', async () => {
    const m = await load();
    expect(m.lightboxReturnTarget({ triggerConnected: true })).toBe('TRIGGER');
    expect(m.lightboxReturnTarget({ triggerConnected: false })).toBe('FALLBACK');
  });
});

describe('T2351 lightboxErrorKind: tipo de error por estado HTTP o codigo (§2.4, EDGE-017-006)', () => {
  it.each([
    [{ status: 404 }, 'GONE'],
    [{ code: 'ERR-MEDIA-NOT-FOUND' }, 'GONE'],
    [{ status: 401 }, 'FORBIDDEN'],
    [{ status: 403 }, 'FORBIDDEN'],
    [{ status: 0 }, 'LOAD'],
    [{ status: 500 }, 'LOAD'],
    [{ status: 503, code: 'ERR-MEDIA-STORAGE-UNAVAILABLE' }, 'LOAD'],
    [{}, 'LOAD'],
  ] as const)('[EDGE-017-006] %j -> %s', async (input, expected) => {
    const m = await load();
    expect(m.lightboxErrorKind(input)).toBe(expected);
  });
});

describe('T2351 LIGHTBOX_COPY: copy final de §2.7 (G6, sin eco de datos)', () => {
  it('[G6] los textos fijos son los del acta, literalmente', async () => {
    const m = await load();
    expect(m.LIGHTBOX_COPY).toMatchObject({
      close: 'Cerrar',
      loading: 'Cargando imagen…',
      refreshing: 'Actualizando el acceso a la imagen…',
      errorLoad: 'No pudimos cargar la imagen. Puede que el acceso haya caducado o que no haya conexión.',
      errorGone: 'Esta imagen ya no está disponible.',
      errorForbidden: 'No tienes permiso para ver esta imagen.',
      retry: 'Reintentar',
    });
  });

  it('[G6] ningun texto del lightbox contiene jerga tecnica ni codigos («Error», «ERR-», «409», «429», «blob»)', async () => {
    const m = await load();
    for (const text of Object.values(m.LIGHTBOX_COPY)) expect(text).not.toMatch(/error|ERR-|\b40[0-9]\b|\b429\b|blob/i);
  });
});

describe('T2351 LIGHTBOX_SURFACES: mapa de superficies (L1, SC-017-007, H-17-E5 D-E1 = A, H-17-E6 D-E2)', () => {
  it('[L1][SC-017-007] declara exactamente las seis superficies del acta, cada una con disparador, origen y destino de foco de respaldo', async () => {
    const m = await load();
    expect(m.LIGHTBOX_SURFACES.map((s) => s.id).sort()).toEqual(['ACCOUNT_PROFILE', 'ALBUM', 'FILES', 'HOUSEHOLD', 'PET_PROFILE', 'SCENE']);
    for (const s of m.LIGHTBOX_SURFACES) {
      expect(typeof s.trigger).toBe('string');
      expect(s.trigger.length).toBeGreaterThan(0);
      expect(s.source.length).toBeGreaterThan(0);
      expect(s.fallback.length).toBeGreaterThan(0);
    }
  });

  it('[H-17-E6][D-E2] «Archivos»: las imagenes abren en el lightbox y el PDF conserva su visor; el resto de superficies siempre abre', async () => {
    const m = await load();
    expect(m.opensInLightbox('FILES', 'image/jpeg')).toBe(true);
    expect(m.opensInLightbox('FILES', 'image/png')).toBe(true);
    expect(m.opensInLightbox('FILES', 'image/webp')).toBe(true);
    expect(m.opensInLightbox('FILES', 'application/pdf')).toBe(false);
    for (const id of ['PET_PROFILE', 'ACCOUNT_PROFILE', 'ALBUM', 'HOUSEHOLD', 'SCENE'] as const) expect(m.opensInLightbox(id)).toBe(true);
  });
});

describe('T2351 nombre del disparador y alt de la imagen ampliada (§2.7, L9)', () => {
  it('[REQ-MED17-001] nombres accesibles de los disparadores, con el nombre de la mascota solo donde el acta lo pide', async () => {
    const m = await load();
    expect(m.lightboxTriggerLabel('PET_PROFILE', { name: 'Luna' })).toBe('Ampliar foto de perfil de Luna');
    expect(m.lightboxTriggerLabel('ACCOUNT_PROFILE', {})).toBe('Ampliar tu foto de perfil');
    expect(m.lightboxTriggerLabel('ALBUM', { index: 3, total: 7, petName: 'Luna' })).toBe('Ampliar foto 3 de 7 de Luna');
    expect(m.lightboxTriggerLabel('HOUSEHOLD', {})).toBe('Ampliar');
    expect(m.lightboxTriggerLabel('SCENE', {})).toBe('Ampliar la imagen de Mi Manada');
  });

  it('[L9] el alt heredado nunca es vacio: perfil compuesto, album con fecha, hogar, escena y archivo', async () => {
    const m = await load();
    expect(m.lightboxAlt('PET_PROFILE', { name: 'Luna' })).toBe('Foto de perfil de Luna');
    expect(m.lightboxAlt('ACCOUNT_PROFILE', {})).toBe('Tu foto de perfil');
    expect(m.lightboxAlt('ALBUM', { index: 3, total: 7, petName: 'Luna', uploadedText: '17 nov 2026' })).toBe('Foto 3 de 7 de Luna, subida el 17 nov 2026');
    expect(m.lightboxAlt('HOUSEHOLD', {})).toBe('Foto de referencia de tu hogar');
    expect(m.lightboxAlt('SCENE', { shown: 0 })).toBe('Escena de la Manada en pixel art sin mascotas');
    expect(m.lightboxAlt('FILES', { originalName: 'radiografia.png' })).toBe('radiografia.png');
  });
});
