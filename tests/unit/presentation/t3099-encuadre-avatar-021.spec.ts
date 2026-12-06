/**
 * T3099 (021, Bloque N, [GH:#148]) cliente de la foto de perfil sin recorte: logica pura de `avatar-framing.ts` (reduccion a <= 2048 px sin ampliar ni recortar, escalera de calidad y de lado hasta 2 MiB,
 * foco desde arrastre y teclado acotado a 0..100, `object-position`), vista del encuadrador, clientes HTTP con foco y `PATCH`, y avatar con `object-position` en todas sus superficies.
 *
 * @implements REQ-PRF21-007, REQ-PRF21-008, REQ-PRF21-009, NFR-021-007
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  AVATAR_MAX_UPLOAD_BYTES,
  AvatarExportError,
  AvatarTooHeavyError,
  CENTER_FOCUS,
  coverSource,
  exportFullImage,
  focusFromDrag,
  focusFromKey,
  isLargeEnough,
  objectPositionOf,
  overflowAxes,
  parseAvatarFocus,
  reducedSize,
  type FullImageCanvasPort,
} from '../../../src/presentation/web/avatar-framing.ts';
import { AvatarFramerView, type AvatarFramerViewProps } from '../../../src/presentation/web/components/AvatarFramer.tsx';
import { PetAvatar } from '../../../src/presentation/web/components/PetAvatar.tsx';
import { UserAvatar } from '../../../src/presentation/web/components/UserAvatar.tsx';
import { createMediaApi } from '../../../src/presentation/web/media-api.ts';
import { avatarProblemMessage } from '../../../src/presentation/web/media-view.ts';
import { createUserAvatarApi } from '../../../src/presentation/web/user-avatar-api.ts';
import { avatarFocusOf } from '../../../src/presentation/web/view-model.ts';

describe('T3099 reduccion sin ampliar ni recortar', () => {
  it('[REQ-PRF21-008] el lado mayor queda <= 2048 conservando la proporcion; lo mas pequeno no se amplia', () => {
    expect(reducedSize({ width: 4000, height: 3000 })).toEqual({ width: 2048, height: 1536 });
    expect(reducedSize({ width: 3000, height: 4000 })).toEqual({ width: 1536, height: 2048 });
    expect(reducedSize({ width: 2048, height: 100 })).toEqual({ width: 2048, height: 100 });
    expect(reducedSize({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 });
    expect(reducedSize({ width: 10000, height: 64 })).toEqual({ width: 2048, height: 13 });
    expect(reducedSize({ width: 4000, height: 3000 }, 1280)).toEqual({ width: 1280, height: 960 });
  });
  it('[REQ-PRF21-008] el minimo de 64 px por lado se avisa antes de subir', () => {
    expect([isLargeEnough({ width: 64, height: 64 }), isLargeEnough({ width: 63, height: 500 }), isLargeEnough({ width: 500, height: 63 })]).toEqual([true, false, false]);
  });
});

/** Lienzo falso: el tamano del blob depende de la calidad y del lado (para probar la escalera). */
function fakeCanvas(sizeOf: (quality: number, width: number, height: number) => number, webp = true): FullImageCanvasPort & { readonly drawn: Array<[number, number]>; readonly qualities: number[] } {
  const drawn: Array<[number, number]> = [];
  const qualities: number[] = [];
  let last: [number, number] = [0, 0];
  return {
    drawn,
    qualities,
    drawScaled(width, height) {
      last = [width, height];
      drawn.push(last);
    },
    async toBlob(type, quality) {
      if (type === 'image/webp' && !webp) return new Blob(['x'], { type: 'image/png' }); // Safari: devuelve PNG
      qualities.push(quality ?? -1);
      return new Blob([new Uint8Array(sizeOf(quality ?? 0.92, last[0], last[1]))], { type });
    },
  };
}

describe('T3099 exportFullImage: escalera de calidad y de lado hasta 2 MiB', () => {
  it('[REQ-PRF21-008] cabe a la primera: WebP a 0,85 sobre la imagen reducida completa', async () => {
    const canvas = fakeCanvas(() => 500_000);
    const out = await exportFullImage(canvas, { width: 4000, height: 3000 });
    expect([out.mime, out.size, canvas.drawn, canvas.qualities]).toEqual(['image/webp', { width: 2048, height: 1536 }, [[2048, 1536]], [0.85]]);
  });
  it('[REQ-PRF21-008] si supera 2 MiB baja la calidad 0,85 -> 0,75 -> 0,65 -> 0,55 y se queda en el primero que cabe', async () => {
    const canvas = fakeCanvas((q) => (q > 0.7 ? 3_000_000 : 1_000_000));
    const out = await exportFullImage(canvas, { width: 4000, height: 3000 });
    expect([out.blob.size, canvas.qualities]).toEqual([1_000_000, [0.85, 0.75, 0.65]]);
    expect(canvas.drawn).toEqual([[2048, 1536]]); // sin tocar el lado
  });
  it('[REQ-PRF21-008] si ni a 0,55 cabe, baja el lado mayor a 1600 y luego 1280 a calidad 0,55', async () => {
    const canvas = fakeCanvas((_q, width) => (width > 1300 ? 3_000_000 : 900_000));
    const out = await exportFullImage(canvas, { width: 4000, height: 3000 });
    expect([out.size, canvas.drawn]).toEqual([{ width: 1280, height: 960 }, [[2048, 1536], [1600, 1200], [1280, 960]]]);
    expect(canvas.qualities).toEqual([0.85, 0.75, 0.65, 0.55, 0.55, 0.55]);
  });
  it('[REQ-PRF21-008] si nada cabe, AvatarTooHeavyError y no se entrega ningun blob; no se prueban lados mayores que la imagen', async () => {
    await expect(exportFullImage(fakeCanvas(() => AVATAR_MAX_UPLOAD_BYTES + 1), { width: 4000, height: 3000 })).rejects.toBeInstanceOf(AvatarTooHeavyError);
    const small = fakeCanvas(() => AVATAR_MAX_UPLOAD_BYTES + 1);
    await expect(exportFullImage(small, { width: 1000, height: 800 })).rejects.toBeInstanceOf(AvatarTooHeavyError);
    expect(small.drawn).toEqual([[1000, 800]]); // 1600 y 1280 no son menores que el lado mayor 1000: no se prueban
  });
  it('[REQ-PRF21-008] Safari sin WebP en toBlob: usa JPEG con la misma escalera; sin ninguno, AvatarExportError', async () => {
    const jpeg = await exportFullImage(fakeCanvas(() => 400_000, false), { width: 1200, height: 900 });
    expect(jpeg.mime).toBe('image/jpeg');
    const none: FullImageCanvasPort = { drawScaled: () => undefined, toBlob: async () => null };
    await expect(exportFullImage(none, { width: 1200, height: 900 })).rejects.toBeInstanceOf(AvatarExportError);
  });
});

describe('T3099 foco: arrastre, teclado y object-position', () => {
  it('[REQ-PRF21-007] teclado: flechas 5 % acotadas a 0..100; otra tecla devuelve el mismo objeto', () => {
    expect(focusFromKey({ x: 50, y: 50 }, 'ArrowRight')).toEqual({ x: 55, y: 50 });
    expect(focusFromKey({ x: 50, y: 50 }, 'ArrowUp')).toEqual({ x: 50, y: 45 });
    expect(focusFromKey({ x: 2, y: 98 }, 'ArrowLeft')).toEqual({ x: 0, y: 98 });
    expect(focusFromKey({ x: 2, y: 98 }, 'ArrowDown')).toEqual({ x: 2, y: 100 });
    const same = { x: 10, y: 10 };
    expect(focusFromKey(same, 'a')).toBe(same);
  });
  it('[REQ-PRF21-007] arrastre: la foto sigue al gesto (foco en sentido contrario), solo en el eje con desbordamiento, acotado a 0..100', () => {
    // 1000x500 en una vista de 200: escala 0,4 -> ancho 400, desborda 200 px en x y nada en y.
    const wide = { width: 1000, height: 500 };
    expect(focusFromDrag(wide, { x: 50, y: 50 }, -100, 40, 200)).toEqual({ x: 100, y: 50 });
    expect(focusFromDrag(wide, { x: 50, y: 50 }, 50, 0, 200)).toEqual({ x: 25, y: 50 });
    expect(focusFromDrag(wide, { x: 10, y: 50 }, 500, 0, 200)).toEqual({ x: 0, y: 50 });
    expect(focusFromDrag({ width: 500, height: 1000 }, { x: 50, y: 50 }, 30, -100, 200)).toEqual({ x: 50, y: 100 });
    expect(focusFromDrag({ width: 500, height: 500 }, { x: 50, y: 50 }, 80, 80, 200)).toEqual({ x: 50, y: 50 });
  });
  it('[REQ-PRF21-009] object-position: foco o 50% 50% sin foco; la parte visible coincide con object-fit cover', () => {
    expect([objectPositionOf(null), objectPositionOf(undefined), objectPositionOf({ x: 30, y: 70 }), objectPositionOf({ x: 130, y: -5 })]).toEqual(['50% 50%', '50% 50%', '30% 70%', '100% 0%']);
    expect(coverSource({ width: 1000, height: 500 }, { x: 0, y: 50 })).toEqual({ sx: 0, sy: 0, side: 500 });
    expect(coverSource({ width: 1000, height: 500 }, { x: 100, y: 50 })).toEqual({ sx: 500, sy: 0, side: 500 });
    expect(coverSource({ width: 500, height: 1000 }, null)).toEqual({ sx: 0, sy: 250, side: 500 });
    expect(overflowAxes({ width: 1000, height: 500 })).toEqual({ x: true, y: false });
    expect(overflowAxes({ width: 500, height: 500 })).toEqual({ x: false, y: false });
  });
  it('[REQ-PRF21-007] parseAvatarFocus y avatarFocusOf: solo {x, y} enteros 0..100; cualquier otra cosa es sin foco', () => {
    expect([parseAvatarFocus({ x: 3, y: 99 }), parseAvatarFocus(null), parseAvatarFocus({ x: 3 }), parseAvatarFocus({ x: 1.5, y: 2 }), parseAvatarFocus({ x: 101, y: 0 }), parseAvatarFocus('x')]).toEqual([{ x: 3, y: 99 }, null, null, null, null, null]);
    expect([avatarFocusOf({ avatarFocus: { x: 1, y: 2 } }), avatarFocusOf({}), avatarFocusOf({ avatarFocus: null })]).toEqual([{ x: 1, y: 2 }, null, null]);
    expect(CENTER_FOCUS).toEqual({ x: 50, y: 50 });
  });
});

const noop = (): void => undefined;
const baseView: AvatarFramerViewProps = {
  hasAvatar: true, hasImage: false, mode: 'upload', busy: false, error: null, focus: { x: 50, y: 50 }, imageSize: null, canReframe: true,
  onChoose: noop, onFocusChange: noop, onKeyDown: noop, onPointerDown: noop, onPointerMove: noop, onPointerUp: noop, onPointerCancel: noop, onLostPointerCapture: noop, onReframe: noop, onConfirm: noop, onCancel: noop, onRemove: noop, previewCanvasRef: noop, fullCanvasRef: noop,
};
const view = (o: Partial<AvatarFramerViewProps> = {}): string => renderToStaticMarkup(h(AvatarFramerView, { ...baseView, ...o }));

describe('T3099 vista del encuadrador', () => {
  it('[NFR-021-007] la region role=status esta siempre montada; sin sesion de encuadre solo hay selector, «Cambiar encuadre» y retirada (con foto)', () => {
    const idle = view();
    expect(idle).toContain('role="status"');
    expect(idle).toContain('Elegir una foto (JPEG, PNG o WebP)');
    expect(idle).toContain('>Cambiar encuadre</button>');
    expect(idle).toContain('>Quitar foto</button>');
    expect(idle).not.toContain('avatar-framing-preview');
    expect(view({ hasAvatar: false })).not.toContain('Cambiar encuadre');
  });
  it('[REQ-PRF21-007] foto apaisada: vista previa circular enfocable con descripcion, foto completa, dos deslizadores 0..100 (solo el eje con desbordamiento habilitado) y confirmar/cancelar', () => {
    const html = view({ hasImage: true, imageSize: { width: 1600, height: 900 }, focus: { x: 30, y: 50 } });
    expect(html).toContain('aria-label="Vista previa circular de la foto de perfil con el encuadre elegido"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('role="group"'); // H1 (T3104): no es una imagen estatica, es un control
    expect(html).toContain('aria-roledescription="selector de encuadre"');
    expect(html).not.toContain('role="img"');
    expect(html).toContain('La foto no se desplaza en vertical.'); // H3: motivo del deslizador deshabilitado
    expect(html).toContain('Arrastra el círculo'); // H5
    expect(html).not.toContain('Arrastra la foto');
    expect(html).toContain('aria-describedby="avatar-framing-help"');
    expect(html).toContain('data-testid="avatar-framing-full"');
    expect(html).toContain('Mover a la izquierda o a la derecha');
    expect(html).toContain('Mover hacia arriba o hacia abajo');
    expect(html.match(/type="range"/g)).toHaveLength(2);
    expect(html.match(/<input type="range"[^>]* disabled=""/g)).toHaveLength(1); // el eje vertical no desborda
    expect(html).toContain('value="30"');
    expect(html).toContain('>Usar esta foto</button>');
    expect(html).toContain('>Cancelar</button>');
    expect(html).not.toContain('Acercar'); // sin zoom
    expect(html).not.toContain('>Cambiar encuadre</button>'); // ya se esta encuadrando
  });
  it('[REQ-PRF21-007] foto cuadrada: ambos deslizadores deshabilitados y el texto lo explica; en reencuadre el boton dice «Guardar encuadre»', () => {
    const html = view({ hasImage: true, imageSize: { width: 800, height: 800 }, mode: 'reframe' });
    expect(html.match(/<input type="range"[^>]* disabled=""/g)).toHaveLength(2);
    expect(html).toContain('La foto es cuadrada');
    expect(html).toContain('>Guardar encuadre</button>');
  });
  it('[NFR-021-007] los errores van en una burbuja del catalogo y los controles se deshabilitan mientras guarda', () => {
    const html = view({ hasImage: true, imageSize: { width: 1600, height: 900 }, busy: true, error: 'La foto sigue pesando más de 2 MB aun reducida. Prueba con otra foto.' });
    expect(html).toContain('La foto sigue pesando más de 2 MB');
    expect(html).toContain('Guardando…');
    expect(html).toMatch(/<input id="avatar-file"[^>]*disabled/);
  });
});

describe('T3099 avatar con object-position en todas las superficies', () => {
  it('[REQ-PRF21-009] PetAvatar y UserAvatar aplican object-position del foco (50% 50% si no hay) con object-cover', () => {
    const pet = (focus: { x: number; y: number } | null) => renderToStaticMarkup(h(PetAvatar, { name: 'Argos', petId: 'p1', avatarVersion: 3, avatarFocus: focus, colorToken: null, size: 64 }));
    expect(pet({ x: 20, y: 80 })).toContain('object-position:20% 80%');
    expect(pet(null)).toContain('object-position:50% 50%');
    expect(pet({ x: 20, y: 80 })).toContain('object-cover');
    const user = (focus: { x: number; y: number } | null) => renderToStaticMarkup(h(UserAvatar, { displayName: 'Ana', avatarVersion: 2, avatarFocus: focus, size: 128 }));
    expect(user({ x: 0, y: 100 })).toContain('object-position:0% 100%');
    expect(user(null)).toContain('object-position:50% 50%');
  });
  it('[REQ-PRF21-009] cada superficie pasa el foco del perfil: tarjetas, ficha, cabecera, cuenta y editores', () => {
    const read = (f: string): string => readFileSync(`src/presentation/web/${f}`, 'utf8');
    expect(read('components/PetCards.tsx')).toContain('avatarFocus={avatarFocusOf(card.profile)}');
    expect(read('components/PetDashboard.tsx')).toContain('avatarFocus={avatarFocusOf(profile)}');
    expect(read('pages/AppShell.tsx')).toContain('avatarFocus={avatarFocus}');
    expect(read('pages/AccountPage.tsx')).toContain('avatarFocus={avatarFocus}');
    expect(read('pages/PetsPage.tsx')).toContain('avatarFocus={avatarFocusOf(dashboard.profile)}');
    // La ficha y la cuenta conservan el visor de la imagen COMPLETA (ImageLightbox con `src` = ruta del avatar, sin recorte).
    expect(read('components/PetDashboard.tsx')).toContain("lightboxAlt('PET_PROFILE'");
    expect(read('pages/AccountPage.tsx')).toContain("lightboxAlt('ACCOUNT_PROFILE'");
  });
});

describe('T3099 clientes HTTP con foco', () => {
  function recorder(body: unknown): { readonly calls: Array<{ url: string; method: string; headers: Record<string, string>; body: unknown }>; fetchImpl: typeof fetch } {
    const calls: Array<{ url: string; method: string; headers: Record<string, string>; body: unknown }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, method: String(init.method), headers: init.headers as Record<string, string>, body: init.body });
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    return { calls, fetchImpl };
  }
  it('[REQ-PRF21-007] mascota: PUT con ?focusX=&focusY= (o sin query) y PATCH .../focus con JSON {x, y}', async () => {
    const r = recorder({ avatarVersion: 2, avatarFocus: { x: 30, y: 70 } });
    const api = createMediaApi(r.fetchImpl);
    const blob = new Blob(['x'], { type: 'image/webp' });
    expect(await api.putAvatar('p1', blob, { x: 30, y: 70 })).toEqual({ avatarVersion: 2, avatarFocus: { x: 30, y: 70 } });
    await api.putAvatar('p1', blob);
    await api.patchAvatarFocus('p1', { x: 5, y: 95 });
    expect(r.calls.map((c) => [c.method, c.url, c.headers['Content-Type']])).toEqual([
      ['PUT', '/api/pets/p1/avatar?focusX=30&focusY=70', 'image/webp'],
      ['PUT', '/api/pets/p1/avatar', 'image/webp'],
      ['PATCH', '/api/pets/p1/avatar/focus', 'application/json'],
    ]);
    expect(await (r.calls[2]!.body as Blob).text()).toBe('{"x":5,"y":95}');
    expect(r.calls.every((c) => c.headers['X-Argos-Request'] === '1')).toBe(true);
  });
  it('[REQ-PRF21-007] cuenta: PUT con foco, PATCH sin id de usuario y meta con avatarFocus', async () => {
    const r = recorder({ avatarVersion: 1, avatarFocus: { x: 1, y: 2 } });
    const api = createUserAvatarApi(r.fetchImpl);
    await api.put(new Blob(['x'], { type: 'image/jpeg' }), { x: 1, y: 2 });
    await api.patchFocus({ x: 9, y: 8 });
    expect(await api.meta()).toEqual({ avatarVersion: 1, avatarFocus: { x: 1, y: 2 } });
    expect(r.calls.map((c) => [c.method, c.url])).toEqual([['PUT', '/api/account/avatar?focusX=1&focusY=2'], ['PATCH', '/api/account/avatar/focus'], ['GET', '/api/account/avatar/meta']]);
    expect(r.calls.some((c) => /userId|users\//.test(c.url))).toBe(false);
  });
  it('[REQ-PRF21-008] textos de error de la foto de la mascota: 2 MB, imagen no usable y foco no valido', () => {
    expect(avatarProblemMessage('ERR-MEDIA-TOO-LARGE')).toContain('2 MB');
    expect(avatarProblemMessage('ERR-PRF21-AVATAR-IMAGE-INVALID')).toContain('dañada o es demasiado grande en píxeles');
    expect(avatarProblemMessage('ERR-PRF21-AVATAR-FOCUS-INVALID')).toContain('encuadre');
    expect(avatarProblemMessage('ERR-MEDIA-STORAGE-UNAVAILABLE')).toContain('almacenamiento');
  });
});
