/**
 * Funciones puras de presentación de la ficha QR (Feature 012, Bloque D, T1676): textos de aviso de apagado, líneas de alergias, comprobación del SVG antes de descargarlo, nombres de archivo y
 * generación del PNG en el cliente. Sin reglas de negocio: la validación, la normalización y la guarda son del servidor.
 *
 * @implements REQ-QR12-005, REQ-QR12-010, SVG_DELIVERY
 */
import type { EmergencyCardOwnerView, EmergencyStatusReason } from './emergency-api.ts';

/** Aviso del apagado automático por causa (REQ-QR12-010); el apagado manual no es un aviso. */
export function autoOffNotice(reason: EmergencyStatusReason | null): string | null {
  switch (reason) {
    case 'AUTO_GUARD_LOST':
      return 'La ficha QR se apagó sola porque ya no hay alergias críticas ni teléfono visible. Agrega alguno y vuelve a activarla; el código anterior ya no funciona.';
    case 'AUTO_PET_DECEASED':
      return 'La ficha QR se apagó sola porque la mascota figura como fallecida. El código anterior ya no funciona.';
    case 'AUTO_NOTICE_CHANGED':
      return 'La ficha QR se apagó sola porque el aviso cambió y ya no queda nada visible. Confirma el aviso nuevo y vuelve a activarla; el código anterior ya no funciona.';
    default:
      return null;
  }
}

/** Aviso a los demás titulares cuando otro cambió la ficha (`lastChange.byMe = false`). */
export function otherOwnerNotice(view: Pick<EmergencyCardOwnerView, 'lastChange'>): string | null {
  const change = view.lastChange;
  if (change === null || change.byMe) return null;
  switch (change.kind) {
    case 'ACTIVATED':
      return 'Otro propietario activó la ficha QR.';
    case 'REGENERATED':
      return 'Otro propietario generó un código nuevo: el anterior dejó de funcionar.';
    case 'DEACTIVATED':
      return 'Otro propietario desactivó la ficha QR.';
    default:
      return null;
  }
}

/** Una alergia por línea; las líneas vacías se descartan. El servidor normaliza y valida (NFC, duplicados, caracteres). */
export const allergiesFromText = (text: string): string[] => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '');
export const allergiesToText = (list: readonly string[]): string => list.join('\n');

/** Solo `svg`, `rect` y `path` sin atributos peligrosos (SVG_DELIVERY): una defensa más antes de ofrecer el SVG, que nunca se inyecta como HTML. */
export function isSafeQrSvg(svg: string): boolean {
  if (!/^<svg[\s>]/.test(svg.trimStart())) return false;
  const tags = [...svg.matchAll(/<\/?\s*([A-Za-z][A-Za-z0-9:-]*)/g)].map((m) => (m[1] ?? '').toLowerCase());
  if (tags.some((tag) => tag !== 'svg' && tag !== 'rect' && tag !== 'path')) return false;
  return !/\son[a-z]+\s*=|href\s*=|<!|<\?|javascript:/i.test(svg);
}

export const qrFileName = (extension: 'svg' | 'png'): string => `ficha-qr-emergencia.${extension}`;

let pendingUrl: string | null = null;
let pagehideBound = false;
const releasePending = (): void => {
  if (pendingUrl !== null) URL.revokeObjectURL(pendingUrl);
  pendingUrl = null;
};

/**
 * Descarga por `Blob` y atributo `download` (jamás HTML en línea). La URL NO se revoca en el mismo turno que `click()` (algunos navegadores cancelan la descarga):
 * se revoca al empezar la descarga siguiente o al salir de la página (`pagehide`); sin temporizadores en la UI (REQ-UI-002).
 * Sin `rel="noopener"`: Safari macOS deja la descarga en un icono gris con ese atributo en un `<a download>` de `blob:`. La descarga por `<a download>` no pasa por `img-src` ni `connect-src`.
 */
export function downloadBlobAs(blob: Blob, fileName: string): void {
  releasePending();
  const url = URL.createObjectURL(blob);
  pendingUrl = url;
  if (!pagehideBound) {
    pagehideBound = true;
    window.addEventListener('pagehide', releasePending);
  }
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** `data:` URI del SVG: la CSP de producción (`img-src 'self' data:`) NO admite `blob:`. Solo tras `isSafeQrSvg`; devuelve `null` si el SVG no es seguro. */
export const svgDataUri = (svg: string): string | null => (isSafeQrSvg(svg) ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null);

export const svgBlob = (svg: string): Blob => new Blob([svg], { type: 'image/svg+xml' });

/**
 * Dibuja los módulos del QR (`viewBox="0 0 N N"` y `M<x> <y>h1v1h-1z`) directamente en un `<canvas>` con `fillRect`,
 * sin pasar el SVG por `new Image()` ni por el rasterizador SVG del navegador (evita bloqueos de CPU/Safari y toma < 1 ms).
 */
function drawQrSvgToCanvas(svg: string, size: number): HTMLCanvasElement | null {
  if (!isSafeQrSvg(svg)) return null;
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  const dim = vb !== null ? Number(vb[1]) : 0;
  if (!Number.isInteger(dim) || dim <= 0 || Number(vb?.[2]) !== dim) return null;
  const canvas = document.createElement('canvas');
  const scale = Math.max(1, Math.round(size / dim));
  const px = dim * scale;
  canvas.width = px;
  canvas.height = px;
  const context = canvas.getContext('2d');
  if (context === null) return null;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, px, px);
  context.fillStyle = '#000000';
  let drawn = 0;
  for (const match of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    const x = Number(match[1]);
    const y = Number(match[2]);
    if (x >= 0 && x < dim && y >= 0 && y < dim) {
      context.fillRect(x * scale, y * scale, scale, scale);
      drawn += 1;
    }
  }
  return drawn > 0 ? canvas : null;
}

/**
 * Módulos oscuros del QR (`viewBox="0 0 N N"` y `M<x> <y>h1v1h-1z`) como datos, para dibujarlos con `fillRect` sobre un canvas ajeno (carné digital, T3672).
 * `null` si el SVG no es seguro, no es cuadrado o no trae módulos.
 */
export function parseQrModules(svg: string): { readonly dim: number; readonly modules: ReadonlyArray<readonly [number, number]> } | null {
  if (!isSafeQrSvg(svg)) return null;
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  const dim = vb !== null ? Number(vb[1]) : 0;
  if (!Number.isInteger(dim) || dim <= 0 || Number(vb?.[2]) !== dim) return null;
  const modules: Array<readonly [number, number]> = [];
  for (const match of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    const x = Number(match[1]);
    const y = Number(match[2]);
    if (x >= 0 && x < dim && y >= 0 && y < dim) modules.push([x, y]);
  }
  return modules.length > 0 ? { dim, modules } : null;
}

/** Genera `data:image/png;base64,...` de forma síncrona (< 1 ms) desde los módulos del QR, sin `blob:` ni `new Image()`. */
export function svgToPngDataUrl(svg: string, size = 490): string | null {
  try {
    const canvas = drawQrSvgToCanvas(svg, size);
    if (canvas === null) return null;
    const url = canvas.toDataURL('image/png');
    return url.startsWith('data:image/png;base64,') ? url : null;
  } catch {
    return null;
  }
}

/** Helper único base64 → bytes → `Blob` para un `data:image/png;base64,...` (mismo camino síncrono `atob`; lección 2026-11-28: sin `toBlob` ni `new Image()`); `null` si no es un PNG en data URI o no decodifica. */
export function pngDataUrlToBlob(dataUrl: string, type = 'image/png'): Blob | null {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) return null;
  try {
    const bin = atob(dataUrl.slice(prefix.length));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes as BlobPart], { type });
  } catch {
    return null;
  }
}

/** PNG en el cliente desde los módulos del QR (canvas directo, sin `new Image()` ni `canvas.toBlob`); devuelve `null` si el SVG no es seguro o no es un QR válido. */
export async function svgToPngBlob(svg: string, size = 490): Promise<Blob | null> {
  const dataUrl = svgToPngDataUrl(svg, size);
  return dataUrl === null ? null : pngDataUrlToBlob(dataUrl);
}

const octetBlob = (bytes: Uint8Array): Blob => new Blob([bytes as BlobPart], { type: 'application/octet-stream' });

/** Bytes del SVG como `Blob` genérico (`application/octet-stream`) para `downloadBlobAs`; `null` si el SVG no es seguro. */
export function svgDownloadBlob(svg: string): Blob | null {
  return isSafeQrSvg(svg) ? octetBlob(new TextEncoder().encode(svg)) : null;
}

/** Bytes del PNG (canvas directo, < 1 ms) como `Blob` genérico para `downloadBlobAs`; `null` si el SVG no es seguro o no es un QR válido. */
export function pngDownloadBlob(svg: string, size = 490): Blob | null {
  const dataUrl = svgToPngDataUrl(svg, size);
  return dataUrl === null ? null : pngDataUrlToBlob(dataUrl, 'application/octet-stream');
}
