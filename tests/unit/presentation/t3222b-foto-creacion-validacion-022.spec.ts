import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * T3222 [TEST] (022, Bloque B, [GH:#154]; REQ-FOT22-001, REQ-FOT22-002): `AvatarEditorCore` reutilizado con un `upload` que RETIENE el blob (nada se sube al elegir ni al recortar).
 * Contenedor real sin jsdom (mini-runtime de hooks como t3213). Nueva prop opt-in `validateBeforeCrop` (alta): rechaza tipo no admitido, > 2 MiB y < 64 px ANTES de recortar,
 * con los textos aprobados; el export 512x512 es el mismo (`exportAvatar`), asi que el saneo EXIF del servidor (`PUT /pets/{id}/avatar`) aplica por construccion. La ficha (sin la prop) no cambia.
 *
 * @implements REQ-FOT22-001, REQ-FOT22-002
 */
type Effect = { fn: () => void | (() => void); deps: unknown[] | undefined; cleanup?: void | (() => void); pending?: boolean };
const rt = vi.hoisted(() => ({ states: [] as unknown[], refs: [] as { current: unknown }[], memos: [] as { f: unknown; deps: unknown[] }[], effects: [] as Effect[], cursor: { s: 0, r: 0, e: 0, m: 0 }, dirty: false }));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: <T,>(init: T | (() => T)) => {
    const i = rt.cursor.s++;
    if (!(i in rt.states)) rt.states[i] = typeof init === 'function' ? (init as () => T)() : init;
    return [rt.states[i] as T, (v: T | ((c: T) => T)) => {
      const next = typeof v === 'function' ? (v as (c: T) => T)(rt.states[i] as T) : v;
      if (rt.states[i] !== next) { rt.states[i] = next; rt.dirty = true; }
    }] as const;
  },
  useRef: <T,>(init: T) => {
    const i = rt.cursor.r++;
    rt.refs[i] ??= { current: init };
    return rt.refs[i] as { current: T };
  },
  useCallback: <F,>(f: F, deps: unknown[]) => {
    const i = rt.cursor.m++;
    const prev = rt.memos[i];
    if (prev !== undefined && deps.every((d, k) => Object.is(d, prev.deps[k]))) return prev.f as F;
    rt.memos[i] = { f, deps };
    return f;
  },
  useEffect: (fn: Effect['fn'], deps?: unknown[]) => {
    const i = rt.cursor.e++;
    const prev = rt.effects[i];
    const changed = prev === undefined || deps === undefined || prev.deps === undefined || deps.some((d, k) => !Object.is(d, (prev.deps as unknown[])[k]));
    if (changed) rt.effects[i] = { fn, deps, cleanup: prev?.cleanup, pending: prev !== undefined };
    else (rt.effects[i] as Effect).fn = () => undefined;
  },
}));

const { AvatarEditorCore } = await import('../../../src/presentation/web/components/AvatarCropper.tsx');

interface ViewProps { hasImage: boolean; error: string | null; busy: boolean; status?: string; onChoose: (f: File | null) => void; onConfirm: () => void; onCancel: () => void }
let view: ViewProps;
let uploads: Blob[];
let changed: number;
let closed: number;
let netCalls: number;
let bitmap: { width: number; height: number };
let decodeCalls: number;
const MiB = 1024 * 1024;
const flush = async (): Promise<void> => { for (let i = 0; i < 12; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const render = (validate: boolean): void => {
  do {
    rt.dirty = false;
    rt.cursor = { s: 0, r: 0, e: 0, m: 0 };
    const props = { avatarVersion: null, upload: async (blob: Blob) => { uploads.push(blob); }, remove: async () => undefined, onChanged: async () => { changed += 1; }, messageOf: () => 'FALLO', ...(validate ? { validateBeforeCrop: true, idPrefix: 'new-pet-photo' } : {}) };
    view = (AvatarEditorCore(props as never) as unknown as { props: ViewProps }).props;
    for (const e of rt.effects) {
      if (e.pending && typeof e.cleanup === 'function') e.cleanup();
      const run = e.fn;
      e.fn = () => undefined;
      e.pending = false;
      e.cleanup = run();
    }
  } while (rt.dirty);
};
const choose = async (file: { name: string; type: string; size: number }, validate = true): Promise<void> => {
  render(validate);
  view.onChoose({ name: file.name, type: file.type, size: file.size } as unknown as File); // `File.size` es de solo lectura: basta un objeto con la forma que lee el contenedor
  await flush();
  render(validate);
};

beforeEach(() => {
  rt.states = []; rt.refs = []; rt.memos = []; rt.effects = [];
  uploads = []; changed = 0; closed = 0; netCalls = 0; decodeCalls = 0; bitmap = { width: 800, height: 600 };
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('fetch', async () => { netCalls += 1; throw new Error('sin red: el alta solo retiene el blob'); });
  vi.stubGlobal('createImageBitmap', async () => { decodeCalls += 1; return { ...bitmap, close: () => { closed += 1; } }; });
  vi.stubGlobal('document', {
    getElementById: () => null,
    createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: () => undefined }), toBlob: (cb: (b: Blob | null) => void, type: string) => cb(new Blob([new Uint8Array(500)], { type })) }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('T3222 AvatarEditorCore (alta): validaciones antes de recortar', () => {
  it('[REQ-FOT22-002] tipo no admitido (GIF/PDF): «Ese formato no se admite. Usa JPEG, PNG o WebP.» y no se decodifica', async () => {
    await choose({ name: 'a.gif', type: 'image/gif', size: 1000 });
    expect(view.error).toBe('Ese formato no se admite. Usa JPEG, PNG o WebP.');
    expect(view.hasImage).toBe(false);
    expect(decodeCalls).toBe(0);
  });

  it('[REQ-FOT22-002] mas de 2 MiB: «La foto supera el máximo de 2 MB. Prueba con otra más ligera.»; exactamente 2 MiB se admite', async () => {
    await choose({ name: 'g.jpg', type: 'image/jpeg', size: 2 * MiB + 1 });
    expect(view.error).toBe('La foto supera el máximo de 2 MB. Prueba con otra más ligera.');
    expect(view.hasImage).toBe(false);
    rt.states = []; rt.refs = []; rt.memos = []; rt.effects = [];
    await choose({ name: 'ok.jpg', type: 'image/jpeg', size: 2 * MiB });
    expect(view.error).toBeNull();
    expect(view.hasImage).toBe(true);
  });

  it('[REQ-FOT22-002] menor de 64 px por lado: «La foto es demasiado pequeña: usa una de al menos 64 × 64 px.» y se libera el bitmap', async () => {
    bitmap = { width: 63, height: 400 };
    await choose({ name: 'p.png', type: 'image/png', size: 1000 });
    expect(view.error).toBe('La foto es demasiado pequeña: usa una de al menos 64 × 64 px.');
    expect(view.hasImage).toBe(false);
    expect(closed).toBe(1);
  });

  it('[REQ-FOT22-002] una imagen que no se puede decodificar conserva «No se pudo leer la imagen. Prueba con otra foto.»', async () => {
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('corrupta'); });
    await choose({ name: 'x.jpg', type: 'image/jpeg', size: 1000 });
    expect(view.error).toBe('No se pudo leer la imagen. Prueba con otra foto.');
  });

  it('[REQ-FOT22-003] sin la prop (ficha de edicion) no hay validacion previa: un GIF llega al decodificador como hoy', async () => {
    await choose({ name: 'a.gif', type: 'image/gif', size: 1000 }, false);
    expect(decodeCalls).toBe(1);
    expect(view.error).toBeNull();
  });
});

describe('T3222 AvatarEditorCore (alta): retiene el blob recortado y no sube nada por su cuenta', () => {
  it('[REQ-FOT22-001] «Usar esta foto» entrega UN blob 512x512 (webp o jpeg) al upload inyectado, sin tocar la red', async () => {
    await choose({ name: 'luna.jpg', type: 'image/jpeg', size: 186_778 });
    expect(view.hasImage).toBe(true);
    view.onConfirm();
    await flush();
    render(true);
    expect(uploads).toHaveLength(1);
    expect(['image/webp', 'image/jpeg']).toContain(uploads[0]!.type);
    expect(netCalls).toBe(0);
    expect(changed).toBe(1);
    expect(view.hasImage).toBe(false);
  });

  it('[REQ-FOT22-001] «Cancelar» descarta el recorte sin entregar nada', async () => {
    await choose({ name: 'luna.jpg', type: 'image/jpeg', size: 1000 });
    view.onCancel();
    render(true);
    expect(view.hasImage).toBe(false);
    expect(uploads).toHaveLength(0);
    expect(netCalls).toBe(0);
  });
});
