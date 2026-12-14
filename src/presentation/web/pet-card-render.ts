/**
 * Render del carné digital a PNG (Feature 023, Bloque H, `[GH:#103]`; T3672; REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010; rediseño Feature 024, Bloque L, `[GH:#183]`, T4122; REQ-CAR24-001, REQ-CAR24-002).
 * Efecto en el navegador: pinta el `PetCardModel` (de `pet-card-view.ts`) en un canvas 2D y lo entrega como `Blob` PNG por el mismo camino que el QR (`toDataURL` + `atob`; lección 2026-11-28: sin `new Image()` del SVG ni `canvas.toBlob`).
 * Diseño aprobado por Neo (prototipo `claude/prototipos-024-bloque-l/`): tarjeta CR80 horizontal (2022 x 1276 px por cara, 600 ppp), frente y reverso apilados; paleta Tipi (midnight, forest, mint y terracota solo en acentos y avisos); sin datos del dueño.
 * El QR se dibuja módulo a módulo con `fillRect`, con zona de silencio de 4 módulos. La foto llega ya decodificada (`ImageBitmap`) y se recorta como `object-fit: cover` + `object-position`; sin foto o si falla, se pinta la inicial.
 * Descarga con `downloadBlobAs` y compartir con Web Share (con descarga de respaldo desde la UI).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010, REQ-CAR24-001, REQ-CAR24-002
 */
import { type AvatarFocusValue } from './avatar-framing.ts';
import { pngDataUrlToBlob } from './emergency-view.ts';
import { browserScheduler } from './browser-scheduler.ts';
import { browserFetch, fetchImageBlob } from './media-api.ts';
import { cardCaps, PET_CARD_FACE_HEIGHT, PET_CARD_FACE_WIDTH, PET_CARD_HEIGHT, PET_CARD_MARGIN, PET_CARD_WIDTH, type PetCardModel } from './pet-card-view.ts';
import { avatarImagePath } from './view-model.ts';

/** Colores del carné: cada uno es un token de `tailwind.config.ts` (paleta Tipi; sin crema ni clay). */
const MIDNIGHT = '#121623'; // colors.midnight
const FOREST = '#1F3D36'; // colors.forest
const TERRACOTA = '#C4552D'; // colors.terracota (solo acentos de la línea de cabecera)
const TERRACOTA_DARK = '#9A3E1E'; // terracota oscuro del aviso (6,0:1 sobre ALERT_BG)
const ALERT_BG = '#FBEDE6';
const ALERT_BORDER = '#E3A58C';
const MINT = '#DCE8DD';
const MINT_BORDER = '#9DB8A8';
const MEADOW = '#E9F1EF';
const HAIRLINE = '#E2E8F0'; // colors.hairline
const TEXT = '#14231F'; // colors['text-primary']
const MUTED = '#475569'; // colors['text-muted']
const SLATE_500 = '#64748B';
const WHITE = '#ffffff'; // colors['surface-solid']
const BLACK = '#000000'; // QR: negro sobre blanco
const SLATE_50 = '#F8FAFC'; // ADN: fondo frío (slate-50)
/** Sombra de la tarjeta. */
const SHADOW_CARD = 'rgba(18, 22, 35, 0.18)';
const DISPLAY = '"Tipi Display", Inter, sans-serif';
const BODY = 'Inter, ui-sans-serif, system-ui, sans-serif';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';
/** 1 % del ancho de la cara (equivale a 1 cqw del prototipo). */
const U = PET_CARD_FACE_WIDTH / 100;
/** Letra mínima del nombre en el PNG (px). */
const NAME_MIN_PX = 40;
/** Geometría vertical de la cara (en U): cabecera, línea y pie del prototipo. */
const HEAD_H = 11;
const BACK_HEAD_H = 9;
const LINE_H = 0.9;
const FOOT_BASELINE = PET_CARD_FACE_HEIGHT - 2.7 * U;
const BODY_BOTTOM = PET_CARD_FACE_HEIGHT - 4.64 * U;
/** Tiempos límite (ms): ninguna espera del carné puede quedar colgada. */
export const PET_CARD_FONT_TIMEOUT_MS = 3000;
export const PET_CARD_PHOTO_TIMEOUT_MS = 10000;

/** Huella del emblema (viewBox 40): almohadilla y cuatro dedos; `Path2D` interpreta el trazado SVG. */
const PAW_PATH =
  'M14 25 a6 5 0 1 0 12 0 a6 5 0 1 0 -12 0 Z M8.9 19 a2.6 3.4 0 1 0 5.2 0 a2.6 3.4 0 1 0 -5.2 0 Z M14.4 13.5 a2.6 3.4 0 1 0 5.2 0 a2.6 3.4 0 1 0 -5.2 0 Z M20.4 13.5 a2.6 3.4 0 1 0 5.2 0 a2.6 3.4 0 1 0 -5.2 0 Z M25.9 19 a2.6 3.4 0 1 0 5.2 0 a2.6 3.4 0 1 0 -5.2 0 Z';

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

/** Recorte de la foto como `object-fit: cover` + `object-position` para una caja de proporción `aspect` (ancho / alto). */
function coverRect(size: { readonly width: number; readonly height: number }, focus: AvatarFocusValue | null, aspect: number): { sx: number; sy: number; sw: number; sh: number } {
  const clampPct = (v: number): number => Math.min(100, Math.max(0, v));
  const fx = clampPct(focus?.x ?? 50);
  const fy = clampPct(focus?.y ?? 50);
  const sourceAspect = size.width / size.height;
  const sw = sourceAspect > aspect ? size.height * aspect : size.width;
  const sh = sourceAspect > aspect ? size.height : size.width / aspect;
  return { sx: ((size.width - sw) * fx) / 100, sy: ((size.height - sh) * fy) / 100, sw, sh };
}

/** Pie común de ambas caras. */
function drawFooter(ctx: CanvasRenderingContext2D, model: PetCardModel): void {
  ctx.fillStyle = MUTED;
  ctx.font = `600 ${2.2 * U}px ${BODY}`;
  ctx.textAlign = 'left';
  ctx.fillText(model.footLeft, 4 * U, FOOT_BASELINE);
  ctx.textAlign = 'right';
  ctx.fillText(model.footRight, 96 * U, FOOT_BASELINE);
  ctx.textAlign = 'left';
}

/** Frente (coordenadas locales de la cara, origen arriba a la izquierda). */
function drawFront(ctx: CanvasRenderingContext2D, model: PetCardModel, assets: PetCardAssets): void {
  // Cabecera blanca con emblema y marca, y línea con degradado midnight -> forest -> terracota.
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, PET_CARD_FACE_WIDTH, HEAD_H * U);
  const emblem = 6.6 * U;
  const ex = 4 * U;
  const ey = (HEAD_H * U - emblem) / 2;
  ctx.fillStyle = FOREST;
  ctx.beginPath();
  ctx.arc(ex + emblem / 2, ey + emblem / 2, emblem / 2, 0, Math.PI * 2);
  ctx.fill();
  if (typeof Path2D === 'function') {
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(emblem / 40, emblem / 40);
    ctx.fillStyle = WHITE;
    ctx.fill(new Path2D(PAW_PATH));
    ctx.restore();
  }
  const tx = ex + emblem + 2.2 * U;
  ctx.fillStyle = MIDNIGHT;
  ctx.font = `800 ${2.7 * U}px ${DISPLAY}`;
  ctx.fillText(cardCaps(model.kindLabel), tx, 5.1 * U);
  ctx.fillStyle = MUTED;
  ctx.font = `600 ${2.1 * U}px ${BODY}`;
  ctx.fillText(cardCaps(model.brandLine), tx, 7.9 * U);
  const line = ctx.createLinearGradient(0, 0, PET_CARD_FACE_WIDTH, 0);
  line.addColorStop(0, MIDNIGHT);
  line.addColorStop(0.55, FOREST);
  line.addColorStop(1, TERRACOTA);
  ctx.fillStyle = line;
  ctx.fillRect(0, HEAD_H * U, PET_CARD_FACE_WIDTH, LINE_H * U);

  const y0 = (HEAD_H + LINE_H + 3.4) * U;
  const y1 = BODY_BOTTOM - 2 * U;

  // Marco de la foto (blanco, borde hairline) con foto recortada o inicial.
  const frameX = 4 * U;
  const frameW = 27 * U;
  const frameH = y1 - y0;
  roundedRect(ctx, frameX, y0, frameW, frameH, 3 * U);
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.strokeStyle = HAIRLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  const px = frameX + 1.2 * U;
  const py = y0 + 1.2 * U;
  const pw = frameW - 2.4 * U;
  const ph = frameH - 2.4 * U;
  ctx.save();
  roundedRect(ctx, px, py, pw, ph, 2.2 * U);
  ctx.clip();
  const photo = assets.photo ?? null;
  ctx.fillStyle = MEADOW;
  ctx.fillRect(px, py, pw, ph);
  if (photo !== null) {
    const { sx, sy, sw, sh } = coverRect({ width: photo.width, height: photo.height }, photo.focus, pw / ph);
    ctx.drawImage(photo.bitmap, sx, sy, sw, sh, px, py, pw, ph);
  } else {
    ctx.fillStyle = FOREST;
    ctx.font = `800 ${14 * U}px ${DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText(model.initial, px + pw / 2, py + ph / 2 + 4.8 * U);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Columna de identidad: nombre por tramos, píldora de especie y raza, celdas de datos.
  const textX = frameX + frameW + 3.6 * U;
  const textW = 96 * U - textX;
  const subPx = 2.5 * U;
  ctx.font = `700 ${subPx}px ${BODY}`;
  const subLines = model.subtitle === '' ? [] : wrapText(ctx, model.subtitle, textW - 4.8 * U);
  const subLead = subPx * 1.2;
  const pillH = subLines.length === 0 ? 0 : subLines.length * subLead + 1.4 * U;
  const rowCount = Math.ceil(model.rows.length / 2);
  const cellH = 8.8 * U;
  const cellGap = 1.8 * U;
  const rowsH = rowCount === 0 ? 0 : 2.4 * U + rowCount * cellH + (rowCount - 1) * cellGap;
  // El nombre baja de letra (paso de 2 px, mínimo NAME_MIN_PX) hasta caber sobre la píldora y las celdas; nunca se trunca (M-03; el contrato limita el nombre a 50).
  const nameBudget = y1 - y0 - (pillH === 0 ? 0 : 1.6 * U + pillH) - rowsH;
  let namePx = model.nameFontPx;
  let nameLines: string[];
  for (;;) {
    ctx.font = `800 ${namePx}px ${DISPLAY}`;
    nameLines = wrapText(ctx, model.name, textW);
    if (nameLines.length * namePx * 1.05 <= nameBudget || namePx - 2 < NAME_MIN_PX) break;
    namePx -= 2;
  }
  let y = y0;
  ctx.fillStyle = MIDNIGHT;
  const nameLead = namePx * 1.05;
  for (const text of nameLines) {
    y += nameLead;
    ctx.fillText(text, textX, y - namePx * 0.2);
  }
  if (subLines.length > 0) {
    y += 1.6 * U;
    roundedRect(ctx, textX, y, textW, pillH, Math.min(pillH / 2, 2.2 * U));
    ctx.fillStyle = MINT;
    ctx.fill();
    ctx.strokeStyle = MINT_BORDER;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = FOREST;
    ctx.font = `700 ${subPx}px ${BODY}`;
    subLines.forEach((text, i) => ctx.fillText(text, textX + 2.4 * U, y + 0.7 * U + (i + 1) * subLead - subPx * 0.22));
    y += pillH;
  }
  y += 2.4 * U;
  const colGap = 1.8 * U;
  const colW = (textW - colGap) / 2;
  model.rows.forEach((row, index) => {
    const x = textX + (index % 2) * (colW + colGap);
    const top = y + Math.floor(index / 2) * (cellH + cellGap);
    roundedRect(ctx, x, top, colW, cellH, 2.2 * U);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.strokeStyle = HAIRLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = MUTED;
    ctx.font = `600 ${2.1 * U}px ${BODY}`;
    ctx.fillText(cardCaps(row.label), x + 2 * U, top + 1.2 * U + 2.1 * U * 0.95);
    ctx.fillStyle = TEXT;
    const family = row.mono === true ? MONO : BODY;
    fitFont(ctx, row.value, 700, family, (row.mono === true ? 2.7 : 3) * U, 1.8 * U, colW - 4 * U);
    ctx.fillText(row.value, x + 2 * U, top + cellH - 1.5 * U);
  });
  drawFooter(ctx, model);
}

/** Reverso: cabecera «Ficha de emergencia», QR (o caja explicativa) a la izquierda y texto a la derecha. */
function drawBack(ctx: CanvasRenderingContext2D, model: PetCardModel): void {
  const head = ctx.createLinearGradient(0, 0, PET_CARD_FACE_WIDTH, 0);
  head.addColorStop(0, MIDNIGHT);
  head.addColorStop(1, FOREST);
  ctx.fillStyle = head;
  ctx.fillRect(0, 0, PET_CARD_FACE_WIDTH, BACK_HEAD_H * U);
  ctx.fillStyle = WHITE;
  ctx.font = `800 ${2.6 * U}px ${DISPLAY}`;
  ctx.fillText(cardCaps(model.backTitle), 4 * U, 5.4 * U);

  const y0 = (BACK_HEAD_H + 3.4) * U;
  const box = 36 * U;
  const bx = 4 * U;
  if (model.qr !== null) {
    roundedRect(ctx, bx, y0, box, box, 2.4 * U);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.strokeStyle = HAIRLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Zona de silencio de 4 módulos a cada lado; módulos enteros (nítidos).
    const inner = box - 2 * U;
    const scale = Math.max(1, Math.floor(inner / (model.qr.dim + 8)));
    const drawn = scale * model.qr.dim;
    const qx = bx + (box - drawn) / 2;
    const qy = y0 + (box - drawn) / 2;
    ctx.fillStyle = BLACK;
    for (const [mx, my] of model.qr.modules) ctx.fillRect(qx + mx * scale, qy + my * scale, scale, scale);
  } else {
    roundedRect(ctx, bx, y0, box, box, 2.4 * U);
    ctx.fillStyle = SLATE_50;
    ctx.fill();
    ctx.strokeStyle = SLATE_500;
    ctx.lineWidth = 0.5 * U;
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([1.2 * U, 0.8 * U]);
    ctx.stroke();
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
    ctx.fillStyle = MUTED;
    ctx.font = `600 ${2.3 * U}px ${BODY}`;
    ctx.textAlign = 'center';
    const lines = wrapText(ctx, model.back.boxText ?? '', box - 4 * U);
    const lead = 2.3 * U * 1.35;
    lines.forEach((text, i) => ctx.fillText(text, bx + box / 2, y0 + box / 2 - ((lines.length - 1) * lead) / 2 + i * lead + 0.8 * U));
    ctx.textAlign = 'left';
  }

  const tx = bx + box + 3.6 * U;
  const tw = 96 * U - tx;
  let y = y0;
  ctx.fillStyle = MIDNIGHT;
  ctx.font = `800 ${4.3 * U}px ${DISPLAY}`;
  for (const text of wrapText(ctx, model.back.heading, tw)) {
    y += 4.3 * U * 1.2;
    ctx.fillText(text, tx, y - 4.3 * U * 0.22);
  }
  if (model.back.text !== '') {
    ctx.fillStyle = TEXT;
    ctx.font = `500 ${2.9 * U}px ${BODY}`;
    y += 1.4 * U;
    for (const text of wrapText(ctx, model.back.text, tw)) {
      y += 2.9 * U * 1.4;
      ctx.fillText(text, tx, y - 2.9 * U * 0.28);
    }
  }
  if (model.back.alert !== null) {
    y += 2.4 * U;
    ctx.font = `600 ${2.6 * U}px ${BODY}`;
    const lines = wrapText(ctx, model.back.alert, tw - 4.8 * U);
    const lead = 2.6 * U * 1.35;
    const h = lines.length * lead + 3.2 * U;
    roundedRect(ctx, tx, y, tw, h, 2.4 * U);
    ctx.fillStyle = ALERT_BG;
    ctx.fill();
    ctx.strokeStyle = ALERT_BORDER;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = TERRACOTA_DARK;
    lines.forEach((text, i) => ctx.fillText(text, tx + 2.4 * U, y + 1.6 * U + (i + 1) * lead - 2.6 * U * 0.3));
  }
  drawFooter(ctx, model);
}

/** Pinta una cara (blanca, borde hairline, sombra) en el origen `oy` y llama a `paint` con coordenadas locales de la cara. */
function drawFace(ctx: CanvasRenderingContext2D, oy: number, paint: () => void): void {
  const r = 3.4 * U;
  ctx.save();
  ctx.translate(PET_CARD_MARGIN, oy);
  ctx.save();
  ctx.shadowColor = SHADOW_CARD;
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  roundedRect(ctx, 0, 0, PET_CARD_FACE_WIDTH, PET_CARD_FACE_HEIGHT, r);
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundedRect(ctx, 0, 0, PET_CARD_FACE_WIDTH, PET_CARD_FACE_HEIGHT, r);
  ctx.clip();
  paint();
  ctx.restore();
  roundedRect(ctx, 0, 0, PET_CARD_FACE_WIDTH, PET_CARD_FACE_HEIGHT, r);
  ctx.strokeStyle = HAIRLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/** Pinta el carné completo en `ctx` (lienzo `PET_CARD_WIDTH` x `PET_CARD_HEIGHT`): frente arriba y reverso abajo, cada cara CR80 horizontal. Pura respecto a su entrada: sin DOM salvo `Path2D` (opcional). */
export function drawPetCard(ctx: CanvasRenderingContext2D, model: PetCardModel, assets: PetCardAssets = {}): void {
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  // Fondo frío opaco.
  ctx.fillStyle = SLATE_50;
  ctx.fillRect(0, 0, PET_CARD_WIDTH, PET_CARD_HEIGHT);
  drawFace(ctx, PET_CARD_MARGIN, () => drawFront(ctx, model, assets));
  drawFace(ctx, 2 * PET_CARD_MARGIN + PET_CARD_FACE_HEIGHT, () => drawBack(ctx, model));
}

/** Espera las tipografías de la marca antes de pintar (sin esto la primera descarga sale con la fuente de reserva). Un fallo o una espera más larga que `timeoutMs` no impide el carné: se pinta con la de reserva. */
async function loadBrandFonts(timeoutMs = PET_CARD_FONT_TIMEOUT_MS): Promise<void> {
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  if (fonts === undefined || typeof fonts.load !== 'function') return;
  let cancelTimer: (() => void) | undefined;
  try {
    const loading = Promise.all([fonts.load('800 48px "Tipi Display"'), fonts.load('400 24px Inter'), fonts.load('600 24px Inter')]);
    await Promise.race([loading, new Promise<void>((resolve) => { cancelTimer = browserScheduler.after(resolve, timeoutMs); })]);
  } catch {
    /* se pinta con la fuente de reserva */
  } finally {
    cancelTimer?.();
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

/** Carga la foto por el proxy autenticado de la misma origen, con tiempo límite. Sin avatar (o sin `createImageBitmap`) = `none`; cualquier fallo de red, estado no 2xx (salvo 404 = sin foto), tiempo agotado o imagen ilegible = `failed`. Nunca lanza. */
export async function loadPetCardPhoto(
  petId: string,
  avatarVersion: number | null,
  focus: AvatarFocusValue | null,
  fetcher?: Parameters<typeof fetchImageBlob>[1],
  timeoutMs = PET_CARD_PHOTO_TIMEOUT_MS,
): Promise<PetCardPhotoResult> {
  const path = avatarImagePath(petId, avatarVersion);
  if (path === null || typeof createImageBitmap !== 'function') return { kind: 'none' };
  const controller = new AbortController();
  const cancelTimer = browserScheduler.after(() => controller.abort(), timeoutMs);
  try {
    // La E/S pasa por el cliente de medios (`media-api.ts`, lista blanca de red); aquí solo se decodifica.
    // 404 (`ERR-MEDIA-NOT-FOUND`) = el servidor dice que la mascota NO tiene foto (version obsoleta o borrada): es «sin foto», no un fallo; el aviso y «Reintentar foto» quedan para fallos reales de red o descarga.
    let notFound = false;
    const base: typeof browserFetch = fetcher ?? browserFetch;
    const blob = await fetchImageBlob(
      path,
      async (...args) => {
        const response = await base(...args);
        if (response.status === 404) notFound = true;
        return response;
      },
      controller.signal,
    );
    if (blob === null) return notFound ? { kind: 'none' } : { kind: 'failed' };
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    return { kind: 'ok', photo: { bitmap, width: bitmap.width, height: bitmap.height, focus } };
  } catch {
    return { kind: 'failed' };
  } finally {
    cancelTimer();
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
