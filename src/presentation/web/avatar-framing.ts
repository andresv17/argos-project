/**
 * Encuadrador de la foto de perfil SIN recorte (feature 021, Bloque N, `[GH:#148]`; anexo `avatar-focus-annex.md` §3 y §5; REQ-PRF21-007, REQ-PRF21-008, DD-21-15, DD-21-16): lógica pura del punto de
 * encuadre (foco) y de la exportación. La foto NO se recorta: el cliente la reduce SIN ampliar a un lado mayor <= 2048 px, la reencoda (WebP, o JPEG si el navegador no codifica WebP; calidad 0,85) y la sube
 * COMPLETA; el avatar la muestra con `object-fit: cover` y `object-position: x% y%`. El foco son dos enteros 0..100 (porcentaje CSS); `null` = centrado 50/50 (fotos anteriores a 021).
 *
 * El cliente no importa de `domain/`: las constantes espejan `avatar-full-limits.ts` (el servidor es la autoridad y re-valida todo).
 *
 * @implements REQ-PRF21-007, REQ-PRF21-008
 */

export const AVATAR_EXPORT_MAX_SIDE = 2048;
/** 2 MiB: tope de la subida (el servidor responde 413 por encima). */
export const AVATAR_MAX_UPLOAD_BYTES = 2_097_152;
/** Lado mínimo (px): por debajo el servidor responde 422; el cliente lo avisa antes de subir. */
export const AVATAR_MIN_SIDE = 64;
export const AVATAR_JPEG_QUALITY = 0.85;
/** Escalera de calidad al superar 2 MiB (0,85 -> 0,75 -> 0,65 -> 0,55) y, si aún no cabe, del lado mayor (1600 y 1280 px, a calidad 0,55). */
const QUALITY_LADDER = [AVATAR_JPEG_QUALITY, 0.75, 0.65, 0.55] as const;
const SIDE_LADDER = [1600, 1280] as const;
/** Paso de las flechas (5 % del recorrido del foco). */
export const FOCUS_KEY_STEP = 5;

export interface ImageSize {
  readonly width: number;
  readonly height: number;
}
/** Punto de encuadre: porcentaje entero 0..100 de `object-position`. */
export interface AvatarFocusValue {
  readonly x: number;
  readonly y: number;
}
export const CENTER_FOCUS: AvatarFocusValue = { x: 50, y: 50 };

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const clampPercent = (value: number): number => clamp(Math.round(value), 0, 100);

/** Foco de un valor desconocido del payload (`{x, y}` enteros 0..100) o `null`: lo que no cumple la forma se trata como sin foco (centrado). */
export function parseAvatarFocus(value: unknown): AvatarFocusValue | null {
  if (typeof value !== 'object' || value === null) return null;
  const { x, y } = value as { x?: unknown; y?: unknown };
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100;
  return ok(x) && ok(y) ? { x, y } : null;
}

/** `object-position` CSS del avatar: `50% 50%` sin foco (centrado, como las fotos anteriores a 021). */
export function objectPositionOf(focus: AvatarFocusValue | null | undefined): string {
  const f = focus ?? CENTER_FOCUS;
  return `${clampPercent(f.x)}% ${clampPercent(f.y)}%`;
}

/** Lado mínimo aceptable: ambos lados >= 64 px. */
export const isLargeEnough = (size: ImageSize): boolean => size.width >= AVATAR_MIN_SIDE && size.height >= AVATAR_MIN_SIDE;

/** Tamaño tras reducir SIN ampliar ni recortar: el lado mayor queda <= `maxSide` y se conserva la proporción. */
export function reducedSize(size: ImageSize, maxSide: number = AVATAR_EXPORT_MAX_SIDE): ImageSize {
  const longest = Math.max(size.width, size.height);
  if (longest <= maxSide) return { width: size.width, height: size.height };
  const scale = maxSide / longest;
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

/** Qué ejes tienen desbordamiento con `object-fit: cover` en una vista cuadrada: solo en ellos el foco tiene efecto visible. */
export function overflowAxes(size: ImageSize): { readonly x: boolean; readonly y: boolean } {
  return { x: size.width > size.height, y: size.height > size.width };
}

/** Cuadrado de origen que muestra `object-fit: cover` + `object-position` (el que se dibuja en la vista previa circular). */
export function coverSource(size: ImageSize, focus: AvatarFocusValue | null): { readonly sx: number; readonly sy: number; readonly side: number } {
  const f = focus ?? CENTER_FOCUS;
  const side = Math.min(size.width, size.height);
  return { sx: ((size.width - side) * clampPercent(f.x)) / 100, sy: ((size.height - side) * clampPercent(f.y)) / 100, side };
}

/** Teclado: las flechas mueven el foco un 5 % (acotado a 0..100); cualquier otra tecla devuelve el mismo objeto. */
export function focusFromKey(focus: AvatarFocusValue, key: string): AvatarFocusValue {
  switch (key) {
    case 'ArrowLeft':
      return { x: clampPercent(focus.x - FOCUS_KEY_STEP), y: focus.y };
    case 'ArrowRight':
      return { x: clampPercent(focus.x + FOCUS_KEY_STEP), y: focus.y };
    case 'ArrowUp':
      return { x: focus.x, y: clampPercent(focus.y - FOCUS_KEY_STEP) };
    case 'ArrowDown':
      return { x: focus.x, y: clampPercent(focus.y + FOCUS_KEY_STEP) };
    default:
      return focus;
  }
}

/**
 * Arrastre de `dx`,`dy` píxeles de pantalla sobre una vista cuadrada de `viewportPx`: la foto sigue al gesto (el foco va en sentido contrario). Solo el eje con desbordamiento cambia; el recorrido
 * del foco 0..100 equivale al desbordamiento en píxeles de pantalla (`lado mayor escalado - viewportPx`).
 */
export function focusFromDrag(size: ImageSize, focus: AvatarFocusValue, dx: number, dy: number, viewportPx: number): AvatarFocusValue {
  const shortest = Math.min(size.width, size.height);
  if (shortest <= 0 || viewportPx <= 0) return focus;
  const scale = viewportPx / shortest;
  const overflowX = size.width * scale - viewportPx;
  const overflowY = size.height * scale - viewportPx;
  return {
    x: overflowX > 0.5 ? clampPercent(focus.x - (dx / overflowX) * 100) : focus.x,
    y: overflowY > 0.5 ? clampPercent(focus.y - (dy / overflowY) * 100) : focus.y,
  };
}

/** Lienzo de salida: dibuja la imagen COMPLETA escalada a `width` x `height` y la codifica. */
export interface FullImageCanvasPort {
  drawScaled(width: number, height: number): void;
  toBlob(type: string, quality?: number): Promise<Blob | null>;
}

export class AvatarExportError extends Error {
  constructor() {
    super('No se pudo preparar la foto. Prueba con otra imagen.');
    this.name = 'AvatarExportError';
  }
}
export class AvatarTooHeavyError extends Error {
  constructor() {
    super('La foto sigue pesando más de 2 MB aun reducida. Prueba con otra foto.');
    this.name = 'AvatarTooHeavyError';
  }
}

export interface AvatarExport {
  readonly blob: Blob;
  readonly mime: 'image/webp' | 'image/jpeg';
  /** Tamaño en píxeles de lo exportado (lado mayor <= 2048). */
  readonly size: ImageSize;
}

/**
 * Exporta la imagen COMPLETA (sin recorte): reduce a <= 2048 px sin ampliar y reencoda a WebP (o JPEG si el navegador no codifica WebP) con calidad 0,85; si supera 2 MiB baja la calidad a 0,75 -> 0,65
 * -> 0,55 y, si aún supera, el lado mayor a 1600 y 1280 px. Si nada cabe, `AvatarTooHeavyError` (no se sube). Si el navegador no codifica ni WebP ni JPEG, `AvatarExportError`.
 */
export async function exportFullImage(canvas: FullImageCanvasPort, size: ImageSize): Promise<AvatarExport> {
  const first = reducedSize(size);
  const steps: Array<{ readonly size: ImageSize; readonly qualities: readonly number[] }> = [{ size: first, qualities: QUALITY_LADDER }];
  for (const side of SIDE_LADDER) if (side < Math.max(first.width, first.height)) steps.push({ size: reducedSize(size, side), qualities: [QUALITY_LADDER[QUALITY_LADDER.length - 1]!] });
  let type: 'image/webp' | 'image/jpeg' | null = null;
  for (const step of steps) {
    canvas.drawScaled(step.size.width, step.size.height);
    for (const quality of step.qualities) {
      if (type === null) {
        const webp = await canvas.toBlob('image/webp', quality);
        if (webp !== null && webp.type === 'image/webp') {
          type = 'image/webp';
          if (webp.size <= AVATAR_MAX_UPLOAD_BYTES) return { blob: webp, mime: type, size: step.size };
          continue;
        }
        type = 'image/jpeg'; // Safari: sin WebP en `toBlob`
      }
      const blob = await canvas.toBlob(type, quality);
      if (blob === null || blob.type !== type) {
        if (type === 'image/jpeg') throw new AvatarExportError();
        continue;
      }
      if (blob.size <= AVATAR_MAX_UPLOAD_BYTES) return { blob, mime: type, size: step.size };
    }
  }
  throw new AvatarTooHeavyError();
}
