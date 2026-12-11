/**
 * Render del carné digital a PNG (Feature 023, Bloque H, `[GH:#103]`; T3672; REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010). Efecto en el navegador: pinta el `PetCardModel` (de `pet-card-view.ts`)
 * en un canvas 2D de 1080x1440 y lo entrega como `Blob` PNG por el mismo camino que el QR (`toDataURL` + `atob`; lección 2026-11-28: sin `new Image()` del SVG ni `canvas.toBlob`).
 * El QR se dibuja módulo a módulo con `fillRect`. La foto llega ya decodificada (`ImageBitmap`) y se recorta como `object-fit: cover` + `object-position`; sin foto o si falla, se pinta la inicial.
 * Descarga con `downloadBlobAs` y compartir con Web Share (con descarga de respaldo desde la UI).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010
 */
import { coverSource, type AvatarFocusValue } from './avatar-framing.ts';
import { PET_CARD_HEIGHT, PET_CARD_WIDTH, type PetCardModel } from './pet-card-view.ts';
import { avatarImagePath } from './view-model.ts';

const FOREST = '#1F3D36';
const CREAM = '#F6F1E4';
const SAND = '#EFE8D8';
const INK = '#14231F';
const SOFT = '#3b4a45';
const BAND = '#F4EFE8';
const DISPLAY = '"Tipi Display", Inter, sans-serif';
const BODY = 'Inter, ui-sans-serif, system-ui, sans-serif';
/** 1 % del ancho (equivale a 1 cqw del prototipo). */
const U = PET_CARD_WIDTH / 100;

/** Símbolo Tipi (viewBox 120): tipi con huella y dos varas; `Path2D` interpreta el trazado SVG. */
const SYMBOL_FILL =
  'M60 26 L102 104 L18 104 Z M47 90 a13 9.5 0 1 0 26 0 a13 9.5 0 1 0 -26 0 Z M41.8 77 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M49.8 67 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M61.8 67 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M69.8 77 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z';

export interface PetCardPhoto {
  readonly bitmap: CanvasImageSource;
  readonly width: number;
  readonly height: number;
  readonly focus: AvatarFocusValue | null;
}

export interface PetCardAssets {
  /** Foto ya decodificada; `null` = pintar la inicial. */
  readonly photo?: PetCardPhoto | null;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Parte `text` en líneas que caben en `maxWidth` (por palabras; una palabra más ancha se corta por letras): nunca descarta texto. */
export function wrapText(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = '';
  const push = (): void => {
    if (current !== '') lines.push(current);
    current = '';
  };
  for (const word of text.split(/\s+/).filter((w) => w !== '')) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    push();
    if (ctx.measureText(word).width <= maxWidth) {
      current = word;
      continue;
    }
    for (const char of [...word]) {
      if (current !== '' && ctx.measureText(current + char).width > maxWidth) push();
      current += char;
    }
  }
  push();
  return lines.length === 0 ? [''] : lines;
}

/** Reduce la letra (paso de 2 px, mínimo `minPx`) hasta que `text` quepa en una línea de `maxWidth`. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, family: string, startPx: number, minPx: number, maxWidth: number): number {
  let px = startPx;
  ctx.font = `${weight} ${px}px ${family}`;
  while (px > minPx && ctx.measureText(text).width > maxWidth) {
    px -= 2;
    ctx.font = `${weight} ${px}px ${family}`;
  }
  return px;
}

/** Pinta el carné completo en `ctx` (canvas 1080x1440). Pura respecto a su entrada: sin DOM salvo `Path2D` (opcional). */
export function drawPetCard(ctx: CanvasRenderingContext2D, model: PetCardModel, assets: PetCardAssets = {}): void {
  const W = PET_CARD_WIDTH;
  const H = PET_CARD_HEIGHT;
  const pad = 5 * U;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Fondo opaco y marco.
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = FOREST;
  ctx.fillRect(0, 0, W, 4);
  ctx.fillRect(0, H - 4, W, 4);
  ctx.fillRect(0, 0, 4, H);
  ctx.fillRect(W - 4, 0, 4, H);

  // Banda superior con símbolo Tipi, marca y tipo de carné.
  const bandH = 15 * U;
  ctx.fillStyle = FOREST;
  ctx.fillRect(0, 0, W, bandH);
  const symbolSize = 9 * U;
  const symbolX = 5.5 * U;
  const symbolY = (bandH - symbolSize) / 2;
  if (typeof Path2D === 'function') {
    ctx.save();
    ctx.translate(symbolX, symbolY);
    ctx.scale(symbolSize / 120, symbolSize / 120);
    ctx.fillStyle = SAND;
    ctx.fill(new Path2D(SYMBOL_FILL), 'evenodd');
    ctx.strokeStyle = SAND;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke(new Path2D('M50 6 L61 30 M70 6 L59 30'));
    ctx.restore();
  }
  ctx.fillStyle = BAND;
  ctx.font = `800 ${6.5 * U}px ${DISPLAY}`;
  ctx.fillText('Tipi', symbolX + symbolSize + 2.5 * U, bandH / 2 + 2.3 * U);
  ctx.font = `600 ${3.6 * U}px ${BODY}`;
  ctx.textAlign = 'right';
  ctx.fillText(model.kindLabel.toUpperCase(), W - 5.5 * U, bandH / 2 + 1.3 * U);
  ctx.textAlign = 'left';

  // Héroe: foto o inicial, nombre por tramos y especie · raza.
  const photoSize = 30 * U;
  const photoX = pad;
  const photoY = bandH + pad;
  roundedRect(ctx, photoX, photoY, photoSize, photoSize, 5 * U);
  ctx.fillStyle = SAND;
  ctx.fill();
  const photo = assets.photo ?? null;
  if (photo !== null) {
    ctx.save();
    roundedRect(ctx, photoX, photoY, photoSize, photoSize, 5 * U);
    ctx.clip();
    const { sx, sy, side } = coverSource({ width: photo.width, height: photo.height }, photo.focus);
    ctx.drawImage(photo.bitmap, sx, sy, side, side, photoX, photoY, photoSize, photoSize);
    ctx.restore();
  } else {
    ctx.fillStyle = FOREST;
    ctx.font = `800 ${17 * U}px ${DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText(model.initial, photoX + photoSize / 2, photoY + photoSize / 2 + 6 * U);
    ctx.textAlign = 'left';
  }
  roundedRect(ctx, photoX, photoY, photoSize, photoSize, 5 * U);
  ctx.strokeStyle = FOREST;
  ctx.lineWidth = 5;
  ctx.stroke();

  const textX = photoX + photoSize + 4.5 * U;
  const textW = W - pad - textX;
  let y = photoY;
  ctx.fillStyle = FOREST;
  ctx.font = `800 ${model.nameFontPx}px ${DISPLAY}`;
  const nameLines = wrapText(ctx, model.name, textW);
  const nameLead = model.nameFontPx * 1.1;
  for (const line of nameLines) {
    y += nameLead;
    ctx.fillText(line, textX, y - model.nameFontPx * 0.15);
  }
  y += 1.5 * U;
  if (model.subtitle !== '') {
    ctx.fillStyle = INK;
    ctx.font = `600 ${4.2 * U}px ${BODY}`;
    for (const line of wrapText(ctx, model.subtitle, textW)) {
      y += 4.2 * U * 1.3;
      ctx.fillText(line, textX, y - 4.2 * U * 0.2);
    }
  }
  let cursor = Math.max(photoY + photoSize, y) + 4 * U;

  // Filas de datos en dos columnas; solo existen las que tienen dato.
  const gapX = 4 * U;
  const colW = (W - 2 * pad - gapX) / 2;
  const rowH = 12 * U;
  model.rows.forEach((row, index) => {
    const col = index % 2;
    const x = pad + col * (colW + gapX);
    const top = cursor + Math.floor(index / 2) * (rowH + 3 * U);
    ctx.fillStyle = FOREST;
    ctx.fillRect(x, top, colW, 5);
    ctx.fillStyle = SOFT;
    ctx.font = `600 ${3.2 * U}px ${BODY}`;
    ctx.fillText(row.label.toUpperCase(), x, top + 1.5 * U + 3.2 * U + 5);
    ctx.fillStyle = INK;
    const px = fitFont(ctx, row.value, 600, BODY, 4.4 * U, 2.6 * U, colW);
    ctx.fillText(row.value, x, top + 1.5 * U + 3.2 * U + 5 + 0.5 * U + px * 1.05);
  });
  if (model.rows.length > 0) cursor += Math.ceil(model.rows.length / 2) * (rowH + 3 * U);

  // Pie.
  const footY = H - pad;
  ctx.fillStyle = SOFT;
  ctx.font = `600 ${3.4 * U}px ${BODY}`;
  ctx.fillText(model.footLeft, pad, footY);
  ctx.textAlign = 'right';
  ctx.fillText(model.footRight, W - pad, footY);
  ctx.textAlign = 'left';

  // QR de emergencia (solo con módulos reales): caja blanca anclada sobre el pie.
  if (model.qr !== null) {
    const qrSize = 24 * U;
    const boxPad = 3 * U;
    const boxH = qrSize + 2 * boxPad;
    const boxY = footY - 3.4 * U - 3 * U - boxH;
    roundedRect(ctx, pad, boxY, W - 2 * pad, boxH, 4 * U);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = FOREST;
    ctx.lineWidth = 5;
    ctx.stroke();
    const scale = Math.max(1, Math.floor(qrSize / model.qr.dim));
    const drawn = scale * model.qr.dim;
    const qx = pad + boxPad + (qrSize - drawn) / 2;
    const qy = boxY + boxPad + (qrSize - drawn) / 2;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qx, qy, drawn, drawn);
    ctx.fillStyle = '#000000';
    for (const [mx, my] of model.qr.modules) ctx.fillRect(qx + mx * scale, qy + my * scale, scale, scale);
    const tx = pad + boxPad + qrSize + 4.5 * U;
    const tw = W - pad - boxPad - tx;
    let ty = boxY + boxPad + 2 * U;
    ctx.fillStyle = FOREST;
    ctx.font = `600 ${4.6 * U}px ${BODY}`;
    ty += 4.6 * U;
    ctx.fillText(model.qr.title, tx, ty);
    ctx.fillStyle = INK;
    ctx.font = `400 ${3.9 * U}px ${BODY}`;
    for (const line of wrapText(ctx, model.qr.text, tw)) {
      ty += 3.9 * U * 1.35;
      ctx.fillText(line, tx, ty);
    }
  }
}

/** Espera las tipografías de la marca antes de pintar (sin esto la primera descarga sale con la fuente de reserva). Un fallo no impide el carné. */
async function loadBrandFonts(): Promise<void> {
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  if (fonts === undefined || typeof fonts.load !== 'function') return;
  try {
    await Promise.all([fonts.load('800 48px "Tipi Display"'), fonts.load('400 24px Inter'), fonts.load('600 24px Inter')]);
  } catch {
    /* se pinta con la fuente de reserva */
  }
}

/** Decodifica `dataUrl` PNG a bytes (síncrono; mismo camino que el QR). */
function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) return null;
  try {
    const bin = atob(dataUrl.slice(prefix.length));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export interface PetCardPng {
  readonly blob: Blob;
  /** `data:` URI para la vista previa (la CSP no admite `blob:` en `img-src`). */
  readonly dataUrl: string;
}

/** Genera el PNG del carné; `null` si el navegador no ofrece canvas 2D o no devuelve un PNG. Nunca lanza. */
export async function renderPetCardPng(model: PetCardModel, assets: PetCardAssets = {}): Promise<PetCardPng | null> {
  try {
    await loadBrandFonts();
    const canvas = document.createElement('canvas');
    canvas.width = PET_CARD_WIDTH;
    canvas.height = PET_CARD_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (ctx === null) return null;
    drawPetCard(ctx, model, assets);
    const dataUrl = canvas.toDataURL('image/png');
    const bytes = dataUrlToBytes(dataUrl);
    return bytes === null ? null : { blob: new Blob([bytes as BlobPart], { type: 'image/png' }), dataUrl };
  } catch {
    return null;
  }
}

/** Carga la foto de la mascota por el proxy autenticado de la misma origen; cualquier fallo devuelve `null` (se pinta la inicial). */
export async function loadPetCardPhoto(petId: string, avatarVersion: number | null, focus: AvatarFocusValue | null, fetcher: typeof fetch = fetch): Promise<PetCardPhoto | null> {
  const path = avatarImagePath(petId, avatarVersion);
  if (path === null || typeof createImageBitmap !== 'function') return null;
  try {
    const response = await fetcher(path, { credentials: 'same-origin' });
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'from-image' });
    return { bitmap, width: bitmap.width, height: bitmap.height, focus };
  } catch {
    return null;
  }
}

/** ¿Este navegador puede compartir un archivo PNG? (Web Share nivel 2; oculta «Compartir» si no.) */
export function canSharePng(nav: Pick<Navigator, 'share' | 'canShare'> | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  if (nav === undefined || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try {
    return nav.canShare({ files: [new File([new Uint8Array(1)], 'carne.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

export type ShareOutcome = 'shared' | 'cancelled' | 'failed';

/** Comparte el PNG con Web Share; `AbortError` (el usuario cierra la hoja) es «cancelado», no un fallo. */
export async function sharePetCard(blob: Blob, fileName: string, title: string, nav: Pick<Navigator, 'share'> = navigator): Promise<ShareOutcome> {
  try {
    await nav.share({ files: [new File([blob], fileName, { type: 'image/png' })], title });
    return 'shared';
  } catch (e) {
    return (e as { name?: unknown } | null)?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
