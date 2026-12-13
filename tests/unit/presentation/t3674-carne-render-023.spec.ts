/**
 * T3674 (Feature 023, Bloque H, [GH:#103]): render del carne a PNG con contexto 2D FALSO (jsdom no tiene canvas): QR con `fillRect`, nombre sin truncar, foto/inicial,
 * PNG por `toDataURL` + `atob`, fallos sin lanzar, Web Share y descarga de respaldo (REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010; SC-023-008).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeQr, qrToSvg } from '../../../src/domain/emergency/qr-encoder.ts';
import { drawPetCard, canSharePng, loadPetCardPhoto, PET_CARD_FONT_TIMEOUT_MS, PET_CARD_PHOTO_TIMEOUT_MS, renderPetCardPng, sharePetCard, wrapText } from '../../../src/presentation/web/pet-card-render.ts';
import { buildPetCardModel, PET_CARD_HEIGHT, PET_CARD_WIDTH } from '../../../src/presentation/web/pet-card-view.ts';

const SVG = qrToSvg(encodeQr('https://argos.example/e/token-de-prueba'));
const input = { name: 'Luna', speciesLabel: 'Perro', breed: 'Criollo', sexLabel: 'Hembra', birthDate: '2023-08-12', age: { years: 3, months: 4 }, microchipId: '985112004558213', includeMicrochip: true, includeBirthDate: true } as const;

interface Call { readonly fn: string; readonly args: readonly unknown[]; readonly fill: unknown }
/** Medida sensible a la letra (0,62 em por caracter, como un titular ancho): el nombre baja de tamano de verdad. */
const fontAware = (text: string, font: string): number => [...text].length * Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0) * 0.62;
function fakeCtx(measure: (text: string, font: string) => number = (text) => text.length * 22): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const state: Record<string, unknown> = { fillStyle: '', font: '' };
  const record = (fn: string) => (...args: unknown[]): void => {
    calls.push({ fn, args, fill: state.fillStyle });
  };
  const target = {
    measureText: (text: string) => ({ width: measure(text, String(state.font)) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    ...Object.fromEntries(['fillRect', 'fillText', 'beginPath', 'moveTo', 'arcTo', 'closePath', 'fill', 'stroke', 'clip', 'save', 'restore', 'translate', 'scale', 'drawImage', 'arc'].map((n) => [n, record(n)])),
  };
  const ctx = new Proxy(target, { get: (t, k: string) => (k in t ? (t as Record<string, unknown>)[k] : state[k]), set: (_t, k: string, v) => { state[k] = v; return true; } }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}
const texts = (calls: Call[]): string[] => calls.filter((c) => c.fn === 'fillText').map((c) => String(c.args[0]));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('T3674 drawPetCard con contexto falso (REQ-CAR23-001, REQ-CAR23-003)', () => {
  it('REQ-CAR23-001, REQ-CAR23-003, SC-023-008: con QR dibuja cada modulo con fillRect (sin Image ni drawImage del SVG)', () => {
    vi.stubGlobal('Image', () => { throw new Error('new Image() prohibido (leccion 2026-11-28)'); });
    const model = buildPetCardModel({ ...input, qrSvg: SVG });
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, model);
    const dark = calls.filter((c) => c.fn === 'fillRect' && c.fill === '#121623');
    expect(dark.length).toBe(model.qr?.modules.length);
    expect(calls.some((c) => c.fn === 'drawImage')).toBe(false);
    expect(texts(calls)).toContain('Ficha de emergencia');
    expect(texts(calls).some((t) => t.startsWith('Si encuentras a Luna'))).toBe(true);
  });
  it('sin QR no hay modulos ni texto del QR; microchip y datos si se dibujan', () => {
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, buildPetCardModel(input));
    expect(calls.some((c) => c.fn === 'fillRect' && c.fill === '#121623')).toBe(false);
    const all = texts(calls);
    expect(all).not.toContain('Ficha de emergencia');
    expect(all).toEqual(expect.arrayContaining(['Luna', 'Perro · Criollo', 'EDAD', '3 años y 4 meses', 'MICROCHIP', '985 112 004 558 213', 'tipi.pet', 'Carné digital']));
  });
  it('fondo opaco 1080x1440 y banda con la marca', () => {
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, buildPetCardModel(input));
    expect(calls[0]).toMatchObject({ fn: 'fillRect', args: [0, 0, PET_CARD_WIDTH, PET_CARD_HEIGHT] });
    expect(texts(calls)).toContain('Tipi');
    expect(texts(calls)).toContain('CARNÉ DE MASCOTA');
  });
  it('[EDGE-023-010] nombre largo: varias lineas que reunen el nombre completo, sin puntos suspensivos', () => {
    const name = 'Sir Bartholomew Fernández de la Vega';
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, buildPetCardModel({ ...input, name }));
    const lines = texts(calls).filter((t) => name.includes(t) && t.length > 1); // la inicial «S» del avatar no es una linea del nombre
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(name);
    expect(texts(calls).join('')).not.toContain('…');
  });
  it('[M-03] nombre en el limite del contrato (50) y mucho mas largo (170): el heroe no pasa de la foto y las filas no tocan el QR', () => {
    const U = PET_CARD_WIDTH / 100;
    // Tema B: cabecera 4U + 14U, tarjeta a 3U, relleno 3U; la foto mide 27U. El QR (22U + 2 x 3U) se ancla sobre el pie (3.6U + 3.3U + 2.4U).
    const photoBottom = 4 * U + 14 * U + 3 * U + 3 * U + 27 * U;
    const qrTop = PET_CARD_HEIGHT - 3.6 * U - 3.3 * U - 2.4 * U - (22 * U + 6 * U);
    for (const name of ['W'.repeat(50), `${'Wolfgang '.repeat(6)}Wolfgang`.slice(0, 50), 'Wolfgang Amadeus '.repeat(10).trim().slice(0, 170), 'W'.repeat(170)]) {
      const model = buildPetCardModel({ ...input, name, breed: 'Perro de agua portugues de pelo largo y rizado muy muy largo', qrSvg: SVG });
      const { ctx, calls } = fakeCtx(fontAware);
      drawPetCard(ctx, model);
      const yOf = (text: string): number[] => calls.filter((c) => c.fn === 'fillText' && c.args[0] === text).map((c) => Number(c.args[2]));
      const nameLines = calls.filter((c) => c.fn === 'fillText' && c.args[1] === 4 * U + 3 * U + 27 * U + 3.5 * U && String(c.args[0]).trim() !== '' && name.includes(String(c.args[0])));
      expect(nameLines.map((c) => String(c.args[0])).join('').replace(/\s/g, '')).toBe(name.replace(/\s/g, ''));
      expect(Math.max(...nameLines.map((c) => Number(c.args[2])))).toBeLessThanOrEqual(photoBottom);
      const rowTexts = model.rows.flatMap((r) => [r.label.toUpperCase(), r.value]);
      const lowest = Math.max(...rowTexts.flatMap((t) => yOf(t)));
      expect(lowest).toBeLessThan(qrTop);
    }
  });
  it('[M-03] nombre corto conserva su tamano de tramo (sin encogerse de mas)', () => {
    const model = buildPetCardModel({ ...input, name: 'Luna' });
    const { ctx, calls } = fakeCtx(fontAware);
    const fonts: string[] = [];
    const spy = new Proxy(ctx, { set: (t, k, v) => { if (k === 'font') fonts.push(String(v)); return Reflect.set(t, k, v); } });
    drawPetCard(spy, model);
    expect(fonts).toContain(`800 ${model.nameFontPx}px "Tipi Display", Inter, sans-serif`);
    expect(texts(calls)).toContain('Luna');
  });
  it('palabra mas ancha que la caja se corta por letras sin perder ninguna', () => {
    const { ctx } = fakeCtx();
    const lines = wrapText(ctx, 'Supercalifragilistico', 100);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe('Supercalifragilistico');
  });
  it('sin foto pinta la inicial; con foto la recorta con drawImage de 9 argumentos', () => {
    const a = fakeCtx();
    drawPetCard(a.ctx, buildPetCardModel(input));
    expect(texts(a.calls)).toContain('L');
    const b = fakeCtx();
    drawPetCard(b.ctx, buildPetCardModel(input), { photo: { bitmap: {} as CanvasImageSource, width: 800, height: 600, focus: { x: 0, y: 50 } } });
    const draw = b.calls.find((c) => c.fn === 'drawImage');
    expect(draw?.args.length).toBe(9);
    expect(draw?.args.slice(1, 5)).toEqual([0, 0, 600, 600]);
    expect(texts(b.calls)).not.toContain('L');
  });
  it('fallecida: banda «EN MEMORIA» y ninguna fila fantasma', () => {
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, buildPetCardModel({ ...input, deceased: true, qrSvg: SVG }));
    expect(texts(calls)).toContain('EN MEMORIA');
    expect(calls.some((c) => c.fn === 'fillRect' && c.fill === '#121623')).toBe(false);
  });
});

describe('T3674 renderPetCardPng, foto y compartir', () => {
  const PNG_B64 = 'iVBORw0KGgo=';
  const stubDocument = (canvas: unknown): void => {
    vi.stubGlobal('document', { createElement: () => canvas });
  };

  it('entrega Blob image/png y data URI por toDataURL + atob (sin toBlob)', async () => {
    const { ctx } = fakeCtx();
    const canvas = { width: 0, height: 0, getContext: () => ctx, toDataURL: () => `data:image/png;base64,${PNG_B64}`, toBlob: () => { throw new Error('toBlob prohibido'); } };
    stubDocument(canvas);
    const result = await renderPetCardPng(buildPetCardModel(input));
    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1440);
    expect(result?.blob.type).toBe('image/png');
    expect(result?.blob.size).toBe(8);
    expect(result?.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });
  it('sin canvas 2D, sin PNG valido o con error: devuelve null sin lanzar', async () => {
    stubDocument({ getContext: () => null });
    expect(await renderPetCardPng(buildPetCardModel(input))).toBeNull();
    stubDocument({ getContext: () => fakeCtx().ctx, toDataURL: () => 'data:text/plain,x' });
    expect(await renderPetCardPng(buildPetCardModel(input))).toBeNull();
    stubDocument({ getContext: () => { throw new Error('boom'); } });
    expect(await renderPetCardPng(buildPetCardModel(input))).toBeNull();
  });
  it('foto: «sin avatar» o 404 (none) se distingue de «fallo de red o descarga» (failed, M-01)', async () => {
    expect(await loadPetCardPhoto('p1', null, null)).toEqual({ kind: 'none' });
    vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 20 }));
    const notFound = vi.fn(async () => new Response(null, { status: 404 }));
    expect(await loadPetCardPhoto('p1', 3, null, notFound as unknown as typeof fetch)).toEqual({ kind: 'none' }); // 2026-12-13: 404 = sin foto, no fallo
    const serverError = vi.fn(async () => new Response(null, { status: 503 }));
    expect(await loadPetCardPhoto('p1', 3, null, serverError as unknown as typeof fetch)).toEqual({ kind: 'failed' });
    expect(notFound).toHaveBeenCalledWith('/api/pets/p1/avatar?v=3', expect.objectContaining({ credentials: 'same-origin', signal: expect.any(AbortSignal) }));
    const boom = vi.fn(async () => { throw new Error('red'); });
    expect(await loadPetCardPhoto('p1', 3, null, boom as unknown as typeof fetch)).toEqual({ kind: 'failed' });
    const ok = vi.fn(async () => new Response(new Blob(['x']), { status: 200 }));
    expect(await loadPetCardPhoto('p1', 3, { x: 1, y: 2 }, ok as unknown as typeof fetch)).toMatchObject({ kind: 'ok', photo: { width: 10, height: 20, focus: { x: 1, y: 2 } } });
  });
  it('foto: una red colgada se corta por tiempo limite y cada llamada vuelve a pedir la foto (M-01)', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 20 }));
      const hang = vi.fn((_path: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => { init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))); }));
      const pending = loadPetCardPhoto('p1', 3, null, hang as unknown as typeof fetch);
      await vi.advanceTimersByTimeAsync(PET_CARD_PHOTO_TIMEOUT_MS + 1);
      expect(await pending).toEqual({ kind: 'failed' });
      const again = loadPetCardPhoto('p1', 3, null, hang as unknown as typeof fetch);
      await vi.advanceTimersByTimeAsync(PET_CARD_PHOTO_TIMEOUT_MS + 1);
      expect(await again).toEqual({ kind: 'failed' });
      expect(hang).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
  it('fuentes: fonts.load que nunca resuelve no cuelga el PNG (B-02)', async () => {
    vi.useFakeTimers();
    try {
      const { ctx } = fakeCtx();
      const canvas = { width: 0, height: 0, getContext: () => ctx, toDataURL: () => `data:image/png;base64,${PNG_B64}` };
      vi.stubGlobal('document', { createElement: () => canvas, fonts: { load: () => new Promise(() => undefined) } });
      const pending = renderPetCardPng(buildPetCardModel(input));
      await vi.advanceTimersByTimeAsync(PET_CARD_FONT_TIMEOUT_MS + 1);
      expect((await pending)?.blob.type).toBe('image/png');
    } finally {
      vi.useRealTimers();
    }
  });
  it('Web Share: oculto sin share o canShare; compartir distingue exito, cancelacion y fallo', async () => {
    expect(canSharePng(undefined)).toBe(false);
    expect(canSharePng({ share: async () => undefined } as unknown as Navigator)).toBe(false);
    expect(canSharePng({ share: async () => undefined, canShare: () => true } as unknown as Navigator)).toBe(true);
    expect(canSharePng({ share: async () => undefined, canShare: () => false } as unknown as Navigator)).toBe(false);
    const blob = new Blob(['x'], { type: 'image/png' });
    const share = vi.fn(async () => undefined);
    expect(await sharePetCard(blob, 'carne-luna.png', 'Carné: Luna', { share })).toBe('shared');
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: 'Carné: Luna', files: [expect.objectContaining({ name: 'carne-luna.png' })] }));
    expect(await sharePetCard(blob, 'a.png', 't', { share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } })).toBe('cancelled');
    expect(await sharePetCard(blob, 'a.png', 't', { share: async () => { throw new Error('NotAllowedError'); } })).toBe('failed');
  });
});
