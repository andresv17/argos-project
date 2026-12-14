/**
 * Render del carné digital a PNG (Feature 023, Bloque H, `[GH:#103]`; T3672; REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010; rediseño Feature 024, Bloque L, `[GH:#183]`, T4122; REQ-CAR24-001, REQ-CAR24-002).
 * Efecto en el navegador: pinta el `PetCardModel` (de `pet-card-view.ts`) en un canvas 2D y lo entrega como `Blob` PNG por el mismo camino que el QR (`toDataURL` + `atob`; lección 2026-11-28: sin `new Image()` del SVG ni `canvas.toBlob`).
 * Diseño aprobado por Neo (prototipo `claude/prototipos-024-bloque-l/`; el QR va en el frente por orden de Neo): tarjeta CR80 horizontal (2022 x 1276 px por cara, 600 ppp), frente y reverso apilados; paleta Tipi (midnight, forest, mint y terracota solo en acentos y avisos); sin datos del dueño en el frente.
 * T4122 (orden de Neo, D24-17): el reverso sigue la referencia de `Carné/` (responsable y alertas médicas, siempre visibles; sin QR ni insignias); el QR se dibuja en el frente. La foto llega ya decodificada (`ImageBitmap`) y se recorta como `object-fit: cover` + `object-position`; sin foto o si falla, se pinta la inicial.
 * Descarga con `downloadBlobAs` y compartir con Web Share (con descarga de respaldo desde la UI).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-003, EDGE-023-010, REQ-CAR24-001, REQ-CAR24-002
 */
import { type AvatarFocusValue } from './avatar-framing.ts';
import { pngDataUrlToBlob } from './emergency-view.ts';
import { browserScheduler } from './browser-scheduler.ts';
import { browserFetch, fetchImageBlob } from './media-api.ts';
import { cardCaps, PET_CARD_FACE_HEIGHT, PET_CARD_FACE_WIDTH, PET_CARD_HEIGHT, PET_CARD_MARGIN, PET_CARD_WIDTH, type PetCardModel, type PetCardOwnerRow, type PetCardRow } from './pet-card-view.ts';
import { avatarImagePath } from './view-model.ts';

/** Colores del carné: cada uno es un token de `tailwind.config.ts` (paleta Tipi; sin crema ni clay). */
const MIDNIGHT = '#121623'; // colors.midnight
const FOREST = '#1F3D36'; // colors.forest
const TERRACOTA = '#C4552D'; // colors.terracota (solo acentos de la línea de cabecera)
const MINT = '#DCE8DD';
const MINT_BORDER = '#9DB8A8';
const MEADOW = '#E9F1EF';
const HAIRLINE = '#E2E8F0'; // colors.hairline
const TEXT = '#14231F'; // colors['text-primary']
const MUTED = '#475569'; // colors['text-muted']
const SLATE_500 = '#64748B';
const WHITE = '#ffffff'; // colors['surface-solid']
const SLATE_50 = '#F8FAFC'; // ADN: fondo frío (slate-50)
/** Sombra de la tarjeta. */
const SHADOW_CARD = 'rgba(18, 22, 35, 0.18)';
const DISPLAY = '"Tipi Display", Inter, sans-serif';
const BODY = 'Inter, ui-sans-serif, system-ui, sans-serif';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';
/** 1 % del ancho de la cara (equivale a 1 cqw del prototipo). */
const U = PET_CARD_FACE_WIDTH / 100;
/** Letra mínima del nombre en el PNG (px). */
const NAME_MIN_PX = 32;
/** Geometría vertical de la cara (en U): cabecera, línea y pie del prototipo. */
const HEAD_H = 11;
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
  // QR de la ficha de emergencia en el FRENTE (orden de Neo 2026-12-14; el reverso no lleva QR): columna derecha con caja blanca; la columna de identidad cede su ancho.
  const qrBox = model.qr === null ? 0 : 22 * U;
  const textW = 96 * U - textX - (qrBox === 0 ? 0 : qrBox + 2.4 * U);
  if (model.qr !== null) {
    const bx = 96 * U - qrBox;
    roundedRect(ctx, bx, y0, qrBox, qrBox, 2.4 * U);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.strokeStyle = HAIRLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    // `dim` ya incluye la zona de silencio de 4 módulos del SVG: la matriz ocupa toda la caja (41/49 = 84 %); el módulo puede ser fraccionario y cada borde se redondea a píxel entero (sin huecos ni solapes).
    const scale = qrBox / model.qr.dim;
    const ox = bx;
    const oy = y0;
    ctx.fillStyle = '#000000'; // QR: negro sobre blanco
    for (const [mx, my] of model.qr.modules) {
      const rx = Math.round(ox + mx * scale);
      const ry = Math.round(oy + my * scale);
      ctx.fillRect(rx, ry, Math.round(ox + (mx + 1) * scale) - rx, Math.round(oy + (my + 1) * scale) - ry);
    }
  }
  // La píldora de especie y raza baja de letra (mínimo 1,4 U) hasta caber en 2 líneas: con el QR la columna es más angosta.
  let subPx = 2.5 * U;
  ctx.font = `700 ${subPx}px ${BODY}`;
  let subLines = model.subtitle === '' ? [] : wrapText(ctx, model.subtitle, textW - 4.8 * U);
  while (subLines.length > 2 && subPx > 1.4 * U) {
    subPx -= 0.2 * U;
    ctx.font = `700 ${subPx}px ${BODY}`;
    subLines = wrapText(ctx, model.subtitle, textW - 4.8 * U);
  }
  const subLead = subPx * 1.2;
  const pillH = subLines.length === 0 ? 0 : subLines.length * subLead + 1.4 * U;
  const colGap = 1.8 * U;
  const colW = (textW - colGap) / 2;
  // Celdas de datos: una celda cuyo valor no cabe en media columna ocupa el ancho completo (microchip, edad larga); todas comparten un único tamaño de letra y línea base.
  const CELL_PX = 2.7 * U;
  const CELL_MIN_PX = 1.8 * U;
  const SPAN_PX = 2.3 * U; // un valor que cabe en media columna a 2,3 U comparte línea con otra celda; si no, ocupa el ancho completo
  const cellFont = (mono: boolean): string => `700 ${SPAN_PX}px ${mono ? MONO : BODY}`;
  const cells: { row: PetCardRow; col: number; line: number; span: boolean }[] = [];
  {
    let col = 0;
    let line = 0;
    for (const row of model.rows) {
      ctx.font = cellFont(row.mono === true);
      const span = ctx.measureText(row.value).width > colW - 4 * U;
      if (span && col === 1) {
        line += 1;
        col = 0;
      }
      cells.push({ row, col: span ? 0 : col, line, span });
      if (span || col === 1) {
        line += 1;
        col = 0;
      } else col = 1;
    }
    if (col === 1) line += 1;
  }
  const rowCount = cells.length === 0 ? 0 : Math.max(...cells.map((c) => c.line)) + 1;
  const cellH = (rowCount > 2 ? 7 : 8.8) * U; // con 3+ líneas de celdas (columna angosta por el QR) se compactan para no quitarle la altura al nombre
  const cellGap = (rowCount > 2 ? 1 : 1.8) * U;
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
  let cellPx = CELL_PX;
  for (const c of cells) {
    const w = (c.span ? textW : colW) - 4 * U;
    cellPx = Math.min(cellPx, fitFont(ctx, c.row.value, 700, c.row.mono === true ? MONO : BODY, CELL_PX, CELL_MIN_PX, w));
  }
  cells.forEach(({ row, col, line, span }) => {
    const x = textX + col * (colW + colGap);
    const top = y + line * (cellH + cellGap);
    const cw = span ? textW : colW;
    roundedRect(ctx, x, top, cw, cellH, 2.2 * U);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.strokeStyle = HAIRLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = MUTED;
    ctx.font = `600 ${2.1 * U}px ${BODY}`;
    ctx.fillText(cardCaps(row.label), x + 2 * U, top + 1.2 * U + 2.1 * U * 0.95);
    ctx.fillStyle = TEXT;
    ctx.font = `700 ${cellPx}px ${row.mono === true ? MONO : BODY}`;
    ctx.fillText(row.value, x + 2 * U, top + cellH - (rowCount > 2 ? 1.2 : 1.5) * U);
  });
  drawFooter(ctx, model);
}

/** Reverso (T4122, D24-17): medidas de la referencia de `Carné/` (base 535 px) convertidas a la cara: `Q` = 1 px de la referencia. */
const Q = PET_CARD_FACE_WIDTH / 535;
const BACK_BG = '#F9F9F7';
const BACK_ALERT_BG = '#F7EAE4';
const BACK_ALERT_BORDER = '#E0A18B';
const BACK_ALERT_TEXT = '#C0392B';
const BACK_ALERT_ICON = '#9E3620';
const BACK_INK = '#0F172A';
/** Pictogramas del reverso (viewBox 16): usuario, teléfono y correo; `Path2D` interpreta el trazado SVG. */
const BACK_ICON_PATHS: Readonly<Record<PetCardOwnerRow['icon'], string>> = {
  pin: 'M8 1.2C5.1 1.2 2.9 3.4 2.9 6.2C2.9 9.7 8 14.9 8 14.9C8 14.9 13.1 9.7 13.1 6.2C13.1 3.4 10.9 1.2 8 1.2ZM8 8.3C6.8 8.3 5.9 7.4 5.9 6.2C5.9 5 6.8 4.1 8 4.1C9.2 4.1 10.1 5 10.1 6.2C10.1 7.4 9.2 8.3 8 8.3Z',
  user: 'M8 2.2a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 1 0 0 -5.6Z M3 13.5C3 10.9 5.2 9.2 8 9.2C10.8 9.2 13 10.9 13 13.5C13 13.8 12.8 14 12.5 14H3.5C3.2 14 3 13.8 3 13.5Z',
  phone: 'M3.6 2.2C4.1 1.7 4.9 1.7 5.4 2.2L6.8 3.6C7.2 4 7.3 4.7 7 5.2L6.2 6.4C6.9 7.8 8.2 9.1 9.6 9.8L10.8 9C11.3 8.7 12 8.8 12.4 9.2L13.8 10.6C14.3 11.1 14.3 11.9 13.8 12.4L12.8 13.4C11.9 14.3 10.5 14.5 9.3 13.9C6.2 12.3 3.7 9.8 2.1 6.7C1.5 5.5 1.7 4.1 2.6 3.2L3.6 2.2Z',
  mail: 'M2.5 3.5C1.95 3.5 1.5 3.95 1.5 4.5V11.5C1.5 12.05 1.95 12.5 2.5 12.5H13.5C14.05 12.5 14.5 12.05 14.5 11.5V4.5C14.5 3.95 14.05 3.5 13.5 3.5H2.5ZM3 5L8 8.3L13 5V6.2L8 9.5L3 6.2V5Z',
};
const BACK_TRIANGLE_PATH = 'M8.85 3.1C9.36 2.2 10.64 2.2 11.15 3.1L18.1 15.4C18.6 16.3 17.95 17.4 16.95 17.4H3.05C2.05 17.4 1.4 16.3 1.9 15.4L8.85 3.1Z';

/** Dibuja un pictograma de `viewBox` cuadrado de lado `box` en (x, y) con `size` px; sin `Path2D` (entornos de prueba) no se dibuja. */
function drawPathIcon(ctx: CanvasRenderingContext2D, path: string, box: number, x: number, y: number, size: number, fill: string): void {
  if (typeof Path2D !== 'function') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / box, size / box);
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(path), 'evenodd');
  ctx.restore();
}

/** Reverso como la referencia de Neo: cabecera «Información de contacto & salud», bloque RESPONSABLE y caja roja de alertas médicas. Sin QR, sin insignias, sin dirección ni condición. */
function drawBack(ctx: CanvasRenderingContext2D, model: PetCardModel): void {
  ctx.fillStyle = BACK_BG;
  ctx.fillRect(0, 0, PET_CARD_FACE_WIDTH, PET_CARD_FACE_HEIGHT);
  const headH = 33 * Q;
  const head = ctx.createLinearGradient(0, 0, PET_CARD_FACE_WIDTH, 0);
  head.addColorStop(0, '#25274D');
  head.addColorStop(0.52, '#1B5472');
  head.addColorStop(1, '#138B94');
  ctx.fillStyle = head;
  ctx.fillRect(0, 0, PET_CARD_FACE_WIDTH, headH);
  // Sirena de la cabecera (blanca).
  const sirenX = 20 * Q;
  const sirenY = (headH - 18 * Q) / 2;
  if (typeof Path2D === 'function') {
    ctx.save();
    ctx.translate(sirenX, sirenY);
    ctx.scale((18 * Q) / 24, (18 * Q) / 24);
    ctx.strokeStyle = WHITE;
    ctx.fillStyle = WHITE;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D('M12 2.5V4.5M5.3 5.3L6.7 6.7M18.7 5.3L17.3 6.7M3 12H5M19 12H21'));
    ctx.stroke(new Path2D('M8 17V12.5C8 10.3 9.8 8.5 12 8.5C14.2 8.5 16 10.3 16 12.5V17'));
    ctx.fill(new Path2D('M6 17H18V20H6Z'));
    ctx.restore();
  }
  ctx.fillStyle = WHITE;
  ctx.font = `600 ${12.5 * Q}px ${BODY}`;
  ctx.fillText(cardCaps(model.backTitle), sirenX + 26 * Q, headH / 2 + 12.5 * Q * 0.35);

  const back = model.back;
  const x0 = 22 * Q;
  const width = PET_CARD_FACE_WIDTH - 2 * x0;
  let y = headH + 14 * Q;
  {
    ctx.fillStyle = BACK_INK;
    ctx.font = `600 ${13.5 * Q}px ${BODY}`;
    y += 13.5 * Q * 1.2;
    ctx.fillText(cardCaps(back.ownerHeading), x0, y - 13.5 * Q * 0.2);
    const rowPx = 13 * Q;
    for (const row of back.ownerRows) {
      ctx.font = `600 ${rowPx}px ${BODY}`;
      const prefix = `${row.label}: `;
      const prefixW = ctx.measureText(prefix).width;
      ctx.font = `400 ${rowPx}px ${BODY}`;
      const textX = x0 + 20 * Q;
      const lines = wrapText(ctx, row.value, width - 20 * Q - prefixW); // valor vacío: una sola línea con la etiqueta
      lines.forEach((line, i) => {
        y += Math.max(rowPx * 1.2, 15.7 * Q);
        if (i === 0) {
          drawPathIcon(ctx, BACK_ICON_PATHS[row.icon], 16, x0, y - 13 * Q * 0.95, 13 * Q, SLATE_500);
          ctx.fillStyle = BACK_INK;
          ctx.font = `600 ${rowPx}px ${BODY}`;
          ctx.fillText(prefix, textX, y - rowPx * 0.25);
          ctx.font = `400 ${rowPx}px ${BODY}`;
          ctx.fillText(line, textX + prefixW, y - rowPx * 0.25);
        } else {
          ctx.fillStyle = BACK_INK;
          ctx.fillText(line, textX + prefixW, y - rowPx * 0.25);
        }
      });
    }
    y += 20 * Q;
  }
  {
    const padX = 11 * Q;
    const itemPx = 12.8 * Q;
    const lead = Math.max(itemPx * 1.2, 15.4 * Q);
    ctx.font = `400 ${itemPx}px ${BODY}`;
    const itemLines = back.alertRows.map((r) => wrapText(ctx, r.value === '' ? `${r.label}:` : `${r.label}: ${r.value}`, width - 2 * padX - 8 * Q));
    const count = itemLines.reduce((n, l) => n + l.length, 0);
    const titlePx = 13.5 * Q;
    const boxH = 8 * Q + titlePx * 1.2 + 2 * Q + count * lead + 9 * Q;
    roundedRect(ctx, x0, y, width, boxH, 12 * Q);
    ctx.fillStyle = BACK_ALERT_BG;
    ctx.fill();
    ctx.strokeStyle = BACK_ALERT_BORDER;
    ctx.lineWidth = 2;
    ctx.stroke();
    let by = y + 8 * Q + titlePx * 1.2;
    drawPathIcon(ctx, BACK_TRIANGLE_PATH, 20, x0 + padX, by - 15 * Q * 0.9, 15 * Q, BACK_ALERT_ICON);
    ctx.fillStyle = BACK_ALERT_TEXT;
    ctx.font = `600 ${titlePx}px ${BODY}`;
    ctx.fillText(cardCaps(back.alertsHeading), x0 + padX + 21 * Q, by - titlePx * 0.2);
    by += 2 * Q;
    ctx.font = `400 ${itemPx}px ${BODY}`;
    for (const lines of itemLines) {
      lines.forEach((line, i) => {
        by += lead;
        ctx.fillStyle = BACK_INK;
        if (i === 0) ctx.fillText('•', x0 + padX, by - itemPx * 0.25);
        ctx.fillText(line, x0 + padX + 8 * Q, by - itemPx * 0.25);
      });
    }
  }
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
