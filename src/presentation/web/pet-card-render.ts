/**
 * Render del carné digital a PNG (Feature 023, Bloque H, `[GH:#103]`; T3672; REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010). Efecto en el navegador: pinta el `PetCardModel` (de `pet-card-view.ts`)
 * en un canvas 2D de 1080x1440 y lo entrega como `Blob` PNG por el mismo camino que el QR (`toDataURL` + `atob`; lección 2026-11-28: sin `new Image()` del SVG ni `canvas.toBlob`).
 * El QR se dibuja módulo a módulo con `fillRect`. La foto llega ya decodificada (`ImageBitmap`) y se recorta como `object-fit: cover` + `object-position`; sin foto o si falla, se pinta la inicial.
 * Descarga con `downloadBlobAs` y compartir con Web Share (con descarga de respaldo desde la UI).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010
 */
import { coverSource, type AvatarFocusValue } from './avatar-framing.ts';
import { pngDataUrlToBlob } from './emergency-view.ts';
import { cardCaps, PET_CARD_HEIGHT, PET_CARD_WIDTH, type PetCardModel } from './pet-card-view.ts';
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
/** Letra mínima del nombre en el PNG (px). */
const NAME_MIN_PX = 20;
/** Tiempos límite (ms): ninguna espera del carné puede quedar colgada. */
export const PET_CARD_FONT_TIMEOUT_MS = 3000;
export const PET_CARD_PHOTO_TIMEOUT_MS = 10000;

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
  ctx.fillText(cardCaps(model.kindLabel), W - 5.5 * U, bandH / 2 + 1.3 * U);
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
  // Subtítulo (especie · raza) primero: su altura se descuenta del bloque del nombre para que el héroe nunca crezca más que la foto.
  const subLead = 4.2 * U * 1.3;
  ctx.font = `600 ${4.2 * U}px ${BODY}`;
  const subtitleLines = model.subtitle === '' ? [] : wrapText(ctx, model.subtitle, textW);
  // El nombre baja de letra (paso de 2 px, mínimo NAME_MIN_PX) hasta caber entre el borde superior de la foto y su borde inferior; así las filas y el QR no se solapan (M-03; el contrato limita el nombre a 50).
  const nameBudget = photoSize - 1.5 * U - subtitleLines.length * subLead;
  let namePx = model.nameFontPx;
  let nameLines: string[];
  for (;;) {
    ctx.font = `800 ${namePx}px ${DISPLAY}`;
    nameLines = wrapText(ctx, model.name, textW);
    if (nameLines.length * namePx * 1.1 <= nameBudget || namePx - 2 < NAME_MIN_PX) break;
    namePx -= 2;
  }
  let y = photoY;
  ctx.fillStyle = FOREST;
  const nameLead = namePx * 1.1;
  for (const line of nameLines) {
    y += nameLead;
    ctx.fillText(line, textX, y - namePx * 0.15);
  }
  y += 1.5 * U;
  if (subtitleLines.length > 0) {
    ctx.fillStyle = INK;
    ctx.font = `600 ${4.2 * U}px ${BODY}`;
    for (const line of subtitleLines) {
      y += subLead;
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
    ctx.fillText(cardCaps(row.label), x, top + 1.5 * U + 3.2 * U + 5);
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

/** Espera las tipografías de la marca antes de pintar (sin esto la primera descarga sale con la fuente de reserva). Un fallo o una espera más larga que `timeoutMs` no impide el carné: se pinta con la de reserva. */
async function loadBrandFonts(timeoutMs = PET_CARD_FONT_TIMEOUT_MS): Promise<void> {
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  if (fonts === undefined || typeof fonts.load !== 'function') return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const loading = Promise.all([fonts.load('800 48px "Tipi Display"'), fonts.load('400 24px Inter'), fonts.load('600 24px Inter')]);
    await Promise.race([loading, new Promise<void>((resolve) => { timer = setTimeout(resolve, timeoutMs); })]);
  } catch {
    /* se pinta con la fuente de reserva */
  } finally {
    if (timer !== undefined) clearTimeout(timer);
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
    const blob = pngDataUrlToBlob(dataUrl);
    return blob === null ? null : { blob, dataUrl };
  } catch {
    return null;
  }
}

/** Resultado de pedir la foto: sin avatar (se pinta la inicial a propósito), cargada, o fallo de red/descarga/decodificación (la UI avisa y deja reintentar). */
export type PetCardPhotoResult = { readonly kind: 'none' } | { readonly kind: 'ok'; readonly photo: PetCardPhoto } | { readonly kind: 'failed' };

/** Carga la foto por el proxy autenticado de la misma origen, con tiempo límite. Sin avatar (o sin `createImageBitmap`) = `none`; cualquier fallo de red, estado no 2xx, tiempo agotado o imagen ilegible = `failed`. Nunca lanza. */
export async function loadPetCardPhoto(
  petId: string,
  avatarVersion: number | null,
  focus: AvatarFocusValue | null,
  fetcher: typeof fetch = fetch,
  timeoutMs = PET_CARD_PHOTO_TIMEOUT_MS,
): Promise<PetCardPhotoResult> {
  const path = avatarImagePath(petId, avatarVersion);
  if (path === null || typeof createImageBitmap !== 'function') return { kind: 'none' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(path, { credentials: 'same-origin', signal: controller.signal });
    if (!response.ok) return { kind: 'failed' };
    const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'from-image' });
    return { kind: 'ok', photo: { bitmap, width: bitmap.width, height: bitmap.height, focus } };
  } catch {
    return { kind: 'failed' };
  } finally {
    clearTimeout(timer);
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
