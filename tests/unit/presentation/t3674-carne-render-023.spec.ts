/**
 * T3674 (Feature 023, Bloque H, [GH:#103]): render del carne a PNG con contexto 2D FALSO (jsdom no tiene canvas): QR con `fillRect`, nombre sin truncar, foto/inicial,
 * PNG por `toDataURL` + `atob`, fallos sin lanzar, Web Share y descarga de respaldo (REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010; SC-023-008).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010, REQ-CAR24-003, REQ-CAR24-004, REQ-CAR24-005
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeQr, qrToSvg } from '../../../src/domain/emergency/qr-encoder.ts';
import { drawPetCard, canSharePng, loadPetCardPhoto, PET_CARD_FONT_TIMEOUT_MS, PET_CARD_PHOTO_TIMEOUT_MS, renderPetCardPng, sharePetCard, wrapText } from '../../../src/presentation/web/pet-card-render.ts';
import { buildPetCardModel, PET_CARD_FACE_HEIGHT, PET_CARD_FACE_WIDTH, PET_CARD_HEIGHT, PET_CARD_WIDTH } from '../../../src/presentation/web/pet-card-view.ts';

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
  it('orden de Neo: el QR va en el FRENTE (fillRect por modulo, sin Image ni drawImage); el reverso no lleva QR ni insignias [REQ-CAR23-003]', () => {
    vi.stubGlobal('Image', () => { throw new Error('new Image() prohibido (leccion 2026-11-28)'); });
    const model = buildPetCardModel({ ...input, qrSvg: SVG });
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, model);
    expect(calls.filter((c) => c.fn === 'fillRect' && c.fill === '#000000')).toHaveLength(model.qr?.modules.length ?? -1);
    expect(model.qr?.modules.length).toBeGreaterThan(100);
    // BAJA-1: el QR vive solo en el FRENTE (primera cara), dentro de su caja de la columna derecha, con margen de silencio y llenando >= 75 % de la caja.
    const blacks = calls.filter((c) => c.fn === 'fillRect' && c.fill === '#000000').map((c) => c.args as number[]);
    const faceTop = Math.min(...calls.filter((c) => c.fn === 'fillRect').map((c) => Number(c.args[1])));
    const frontBottom = faceTop + PET_CARD_FACE_HEIGHT;
    expect(blacks.every(([, y, , h]) => y! >= faceTop && y! + h! <= frontBottom)).toBe(true);
    const U = PET_CARD_FACE_WIDTH / 100;
    const minX = Math.min(...blacks.map(([x]) => x!));
    const maxX = Math.max(...blacks.map(([x, , w]) => x! + w!));
    expect(maxX).toBeLessThanOrEqual(96 * U - 4 * ((22 * U) / (model.qr?.dim ?? 1)) + 1); // margen de silencio a la derecha
    expect(maxX - minX).toBeGreaterThanOrEqual(0.75 * 22 * U);
    expect(maxX - minX).toBeLessThanOrEqual(22 * U);
    expect(calls.some((c) => c.fn === 'drawImage')).toBe(false);
    const all = texts(calls).join(' ');
    expect(all).toContain('INFORMACIÓN DE CONTACTO & SALUD');
    expect(all).not.toMatch(/FICHA DE EMERGENCIA|Si encuentras|Vacunas al día|Microchip registrado/);
    // sin QR no se dibuja ningun modulo
    const none = fakeCtx();
    drawPetCard(none.ctx, buildPetCardModel(input));
    expect(none.calls.some((c) => c.fn === 'fillRect' && c.fill === '#000000')).toBe(false);
  });
  it('REQ-CAR24-003: reverso con datos ausentes: secciones y todas las filas visibles con valor vacio; sin texto neutro', () => {
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, buildPetCardModel(input));
    const all = texts(calls);
    expect(all).toContain('INFORMACIÓN DE CONTACTO & SALUD');
    expect(all).toContain('RESPONSABLE');
    expect(all).toContain('ALERTAS MÉDICAS & ALERGIAS');
    expect(all).toEqual(expect.arrayContaining(['Propietaria: ', 'Teléfono: ', 'Email: ', 'Dirección: ', 'Alergias:', 'Dieta:', 'Condición:']));
    expect(all.join(' ')).not.toContain('Sin datos de contacto');
    expect(all).toEqual(expect.arrayContaining(['Luna', 'Perro · Criollo', 'EDAD', '3 años y 4 meses', 'MICROCHIP', '985 112 004 558 213']));
  });
  it('REQ-CAR24-003..005, INV-024-010: reverso completo con datos: valores y vinetas; sin insignias', () => {
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, buildPetCardModel({
      ...input,
      owner: { name: 'Clara Méndez Torres', phone: '+34 612 849 301', email: 'clara@petcare.es' },
      medicalAlerts: { allergies: ['Alergia a pulgas'], diet: 'Sin pollo' },
      includeOwner: true,
      includeMedicalAlerts: true,
    }));
    const all = texts(calls);
    expect(all).toEqual(expect.arrayContaining(['RESPONSABLE', 'Propietaria: ', 'Clara Méndez Torres', 'Teléfono: ', '+34 612 849 301', 'Email: ', 'clara@petcare.es', 'Dirección: ', 'ALERTAS MÉDICAS & ALERGIAS', 'Alergias: Alergia a pulgas', 'Dieta: Sin pollo', 'Condición:']));
    expect(all.filter((t) => t === '•')).toHaveLength(3);
    expect(all.join(' ')).not.toMatch(/Vacunas|Microchip registrado|FICHA DE EMERGENCIA/i);
  });
  it('[REQ-CAR24-001] fondo opaco, dos caras CR80 horizontales de 2022x1276 apiladas y cabecera con la marca', () => {
    expect(PET_CARD_FACE_WIDTH / PET_CARD_FACE_HEIGHT).toBeCloseTo(85.6 / 54, 2);
    expect(PET_CARD_HEIGHT).toBe(2 * PET_CARD_FACE_HEIGHT + 3 * (PET_CARD_WIDTH - PET_CARD_FACE_WIDTH) / 2);
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, buildPetCardModel(input));
    expect(calls[0]).toMatchObject({ fn: 'fillRect', args: [0, 0, PET_CARD_WIDTH, PET_CARD_HEIGHT] });
    expect(calls.filter((c) => c.fn === 'translate').map((c) => c.args)).toEqual([[61, 61], [61, 61 + 61 + PET_CARD_FACE_HEIGHT]]);
    expect(texts(calls)).toEqual(expect.arrayContaining(['CARNÉ DE MASCOTA', 'REGISTRO EN TIPI']));
    // Sin insignias; el reverso lleva sus secciones siempre (orden de Neo) pero ningún valor sin interruptor ni dato.
    expect(texts(calls).join(' ')).not.toMatch(/propietario|vacun|esteriliz/i);
  });
  it('[EDGE-023-010] nombre largo: varias lineas que reunen el nombre completo, sin puntos suspensivos', () => {
    const name = 'Sir Bartholomew Maximilian Fernández de la Vega y Montenegro';
    const { ctx, calls } = fakeCtx(fontAware);
    drawPetCard(ctx, buildPetCardModel({ ...input, name }));
    const lines = texts(calls).filter((t) => name.includes(t) && t.length > 1); // la inicial «S» del avatar no es una linea del nombre
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(name);
    expect(texts(calls).join('')).not.toContain('…');
  });
  it('[M-03] nombre en el limite del contrato (50) y mucho mas largo (170): el nombre no pasa del marco de la foto y las celdas no se salen de la cara', () => {
    const U = PET_CARD_FACE_WIDTH / 100;
    // Coordenadas locales de la cara frontal: el cuerpo termina en 4,64U sobre el pie y el marco 2U antes.
    const frameBottom = PET_CARD_FACE_HEIGHT - 4.64 * U - 2 * U;
    const textX = 4 * U + 27 * U + 3.6 * U;
    for (const name of ['W'.repeat(50), `${'Wolfgang '.repeat(6)}Wolfgang`.slice(0, 50), 'Wolfgang Amadeus '.repeat(10).trim().slice(0, 170), 'W'.repeat(170)]) {
      const model = buildPetCardModel({ ...input, name, breed: 'Perro de agua portugues de pelo largo y rizado muy muy largo', includeMicrochip: true, qrSvg: SVG });
      const { ctx, calls } = fakeCtx((text, font) => fontAware(text, font) * (font.includes('Display') ? 1 : 0.84)); // celdas en cuerpo/mono (0,52 em), nombre en display ancho
      drawPetCard(ctx, model);
      const nameLines = calls.filter((c) => c.fn === 'fillText' && c.args[1] === textX && String(c.args[0]).trim() !== '' && name.includes(String(c.args[0])));
      expect(nameLines.map((c) => String(c.args[0])).join('').replace(/\s/g, '')).toBe(name.replace(/\s/g, ''));
      expect(Math.max(...nameLines.map((c) => Number(c.args[2])))).toBeLessThanOrEqual(frameBottom);
      const rowTexts = model.rows.flatMap((r) => [r.label.toUpperCase(), r.value]);
      for (const text of rowTexts) for (const c of calls.filter((k) => k.fn === 'fillText' && k.args[0] === text)) expect(Number(c.args[2])).toBeLessThanOrEqual(frameBottom);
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
    // Marco vertical (cover): se recorta el ancho y se respeta el foco horizontal 0 (x = 0) y el alto completo.
    expect(draw?.args.slice(1, 5)).toEqual([0, 0, expect.any(Number), 600]);
    expect(Number(draw?.args[3])).toBeLessThan(600);
    expect(texts(b.calls)).not.toContain('L');
  });
  it('fallecida: cabecera «EN MEMORIA», reverso sin QR y ninguna fila fantasma', () => {
    const { ctx, calls } = fakeCtx();
    drawPetCard(ctx, buildPetCardModel({ ...input, deceased: true, qrSvg: SVG }));
    expect(texts(calls)).toContain('EN MEMORIA');
    expect(calls.some((c) => c.fn === 'fillRect' && c.fill === '#000000')).toBe(false);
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
    expect(canvas.width).toBe(PET_CARD_WIDTH);
    expect(canvas.height).toBe(PET_CARD_HEIGHT);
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

describe('T4122 sati: celdas del frente con QR (microchip dentro de su celda, letra y linea base comunes)', () => {
  it('con QR y microchip el valor cabe en su celda (ancho completo) y edad y microchip comparten tamano de letra', () => {
    const model = buildPetCardModel({ ...input, qrSvg: SVG });
    const { ctx } = fakeCtx((text, font) => [...text].length * Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0) * (font.includes('monospace') ? 0.6 : 0.52));
    const seen: { text: string; font: string; x: number }[] = [];
    const spy = new Proxy(ctx, {
      get: (t, k) => (k === 'fillText' ? (text: string, x: number, y: number): void => { seen.push({ text, font: String(t.font), x }); t.fillText(text, x, y); } : Reflect.get(t, k)),
    });
    drawPetCard(spy, model);
    const U = PET_CARD_FACE_WIDTH / 100;
    const chipText = '985 112 004 558 213';
    const chip = seen.find((c) => c.text === chipText)!;
    const px = (t: string): number => Number(/(\d+(?:\.\d+)?)px/.exec(seen.find((c) => c.text === t)!.font)![1]);
    expect(chip.x + chipText.length * px(chipText) * 0.6).toBeLessThanOrEqual(96 * U - 22 * U - 2.4 * U); // no invade la columna del QR
    expect(px(chipText)).toBe(px('3 años y 4 meses'));
    expect(px(chipText)).toBeGreaterThanOrEqual(1.8 * U);
  });
});
