/**
 * Textos y reglas puras de «Visitas y QR» en /admin (015, Bloque G, T2095; diseño de `/sati`: `.specify/memory/audits/sati-015-bloqueG-2026-11-29.md` §3-§4). El día civil es el de Bogotá (NFR-015-004);
 * el reloj llega inyectado. Los ayudantes del QR (SVG seguro, `data:` URI, PNG por canvas con `fillRect`) se replican aquí porque el portal /admin no importa de `web/` (t1235). Sin `Blob` ni `blob:`: la CSP solo admite `data:`.
 *
 * @implements REQ-PUB15-004, INV-PUB15-001, NFR-015-004
 */
import type { VisitRow } from './promo-api.ts';

export const PROMO_HEADING = 'Visitas y QR promocionales';
export const PROMO_INTRO = 'Cuenta cuántas veces se abrió Tipi desde cada enlace o QR. No guarda quién entró.';
export const VISITS_LOADING = 'Cargando visitas…';
export const VISITS_EMPTY = 'Aún no hay visitas registradas. Comparte un enlace con ?src= o descarga un QR más abajo.';
export const VISITS_ERROR = 'No pudimos cargar las visitas. Intenta de nuevo.';
export const VISITS_FORBIDDEN = 'No tienes permiso para ver esta sección.';
export const VISITS_REFRESHED = 'Visitas actualizadas.';
export const OTHER_SOURCES_LABEL = 'Otras fuentes';
export const QR_NO_SOURCES = 'Aún no hay fuentes. Agrega una en Parámetros.';
export const QR_NO_SOURCES_SUPPORT = 'Aún no hay fuentes. Pide a un administrador que agregue una en Parámetros.';
export const QR_INVALID = 'Esa fuente no es válida. Elige otra.';
export const QR_FAILED = 'No pudimos generar el QR. Intenta de nuevo.';
export const QR_SIZE_NOTE = 'Imprímelo a 3 cm o más de lado para que se lea bien.';
export const QR_URL_LABEL = 'Dirección que abre el QR';
export const QR_DOWNLOAD_READY = 'Descarga lista.';
export const QR_DOWNLOAD_FAILED = 'No pudimos preparar la descarga. Genera el QR de nuevo.';
export const QR_PRINTING = 'Preparando impresión…';
/** Leyenda impresa en la hoja A6 (no menciona la fuente: es un dato interno). */
export const PRINT_CAPTION = 'Escanéame para conocer Tipi';
export const PRINT_NAME = 'Tipi';

const DAY_MS = 86_400_000;
const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' });
const COUNT_FORMAT = new Intl.NumberFormat('es-CO');

export const formatVisits = (value: number): string => COUNT_FORMAT.format(value);

/** Día civil de Bogotá (`YYYY-MM-DD`) del instante `ms` (Bogotá no tiene horario de verano: restar días de 24 h es exacto). */
export const bogotaDay = (ms: number): string => DAY_FORMAT.format(ms);

export interface VisitRanges {
  readonly today: { readonly from: string; readonly to: string };
  readonly week: { readonly from: string; readonly to: string };
  readonly retention: { readonly from: string; readonly to: string };
}

/** Hoy = [hoy, hoy]; 7 días = [hoy-6, hoy]; 400 días = [hoy-399, hoy] (la retención es de 400 días). */
export function visitRanges(nowMs: number): VisitRanges {
  const to = bogotaDay(nowMs);
  return {
    today: { from: to, to },
    week: { from: bogotaDay(nowMs - 6 * DAY_MS), to },
    retention: { from: bogotaDay(nowMs - 399 * DAY_MS), to },
  };
}

export const isOtherBucket = (src: string): boolean => src.toLowerCase() === 'otras';

export interface SourceTotals {
  readonly src: string;
  readonly today: number;
  readonly week: number;
  readonly retention: number;
}

/** Une las tres lecturas por fuente; orden por total de 400 días descendente (empate: orden recibido) y «OTRAS» siempre al final. */
export function mergeVisits(today: readonly VisitRow[], week: readonly VisitRow[], retention: readonly VisitRow[]): readonly SourceTotals[] {
  const order: string[] = [];
  for (const row of [...retention, ...week, ...today]) if (!order.includes(row.src)) order.push(row.src);
  const pick = (rows: readonly VisitRow[], src: string): number => rows.find((r) => r.src === src)?.total ?? 0;
  const merged = order.map((src) => ({ src, today: pick(today, src), week: pick(week, src), retention: pick(retention, src) }));
  const regular = merged.filter((r) => !isOtherBucket(r.src));
  const other = merged.filter((r) => isOtherBucket(r.src));
  const index = new Map(regular.map((r, i) => [r.src, i]));
  regular.sort((a, b) => b.retention - a.retention || (index.get(a.src) ?? 0) - (index.get(b.src) ?? 0));
  return [...regular, ...other];
}

export const sourceLabel = (src: string): string => (isOtherBucket(src) ? OTHER_SOURCES_LABEL : src);
export const allZero = (rows: readonly SourceTotals[]): boolean => rows.every((r) => r.today === 0 && r.week === 0 && r.retention === 0);

/** Lista blanca vigente (texto canónico `a,b,c`) a lista de fuentes. */
export const parseSourceList = (value: string): readonly string[] => value.split(',').map((s) => s.trim()).filter((s) => s !== '');

/** Fuentes ofrecidas en el selector: la lista blanca vigente si se pudo leer; si no, las fuentes de la tabla sin la cubeta «OTRAS». */
export const qrSources = (whitelist: readonly string[] | null, rows: readonly SourceTotals[]): readonly string[] =>
  whitelist !== null ? whitelist : rows.filter((r) => !isOtherBucket(r.src)).map((r) => r.src);

export const qrFileName = (src: string, extension: 'svg' | 'png'): string => `tipi-qr-${src.replace(/[^a-z0-9_-]/gi, '')}.${extension}`;

/** Solo `svg`, `rect` y `path` sin atributos peligrosos; el SVG nunca se inyecta como HTML. */
export function isSafeQrSvg(svg: string): boolean {
  if (!/^<svg[\s>]/.test(svg.trimStart())) return false;
  const tags = [...svg.matchAll(/<\/?\s*([A-Za-z][A-Za-z0-9:-]*)/g)].map((m) => (m[1] ?? '').toLowerCase());
  if (tags.some((tag) => tag !== 'svg' && tag !== 'rect' && tag !== 'path')) return false;
  return !/\son[a-z]+\s*=|href\s*=|<!|<\?|javascript:/i.test(svg);
}

/** `data:` URI del SVG (la CSP admite `img-src 'self' data:`, no `blob:`); `null` si el SVG no es seguro. */
export const svgDataUri = (svg: string): string | null => (isSafeQrSvg(svg) ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null);

/** PNG `data:` URI: dibuja los módulos del QR con `fillRect` en un canvas (sin `new Image()` ni `Blob`). `null` si el SVG no es seguro o no es un QR válido. */
export function svgToPngDataUrl(svg: string, size = 490): string | null {
  try {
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
    if (drawn === 0) return null;
    const url = canvas.toDataURL('image/png');
    return url.startsWith('data:image/png;base64,') ? url : null;
  } catch {
    return null;
  }
}

/** Descarga por `<a download href="data:...">` (sin `Blob`, sin `blob:`). */
export function downloadDataUri(href: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/* Editores de las claves `public.stats_threshold` y `public.promo_sources` (REQ-PUB15-002, REQ-PUB15-004; Q15-12, Q15-13). */
export const THRESHOLD_HEADING = 'Umbral de cifras públicas';
export const THRESHOLD_LABEL = 'Mínimo de cuentas para mostrar las cifras';
export const THRESHOLD_RANGE_FALLBACK = { min: 10, max: 10000 } as const;
export const thresholdHelp = (current: string, min: number, max: number): string =>
  `Las cifras de /login se muestran solo si hay al menos este número de dueños y de mascotas. Valor actual: ${current}. Debe estar entre ${min} y ${max}.`;
export const thresholdFormatError = (min: number, max: number): string => `Escribe un número entero entre ${min} y ${max}, sin espacios.`;
export const THRESHOLD_SAVED = 'Umbral guardado.';
export const SOURCES_HEADING = 'Fuentes de visita';
export const SOURCES_LABEL = 'Fuentes permitidas';
export const SOURCES_HELP = 'Separa las fuentes con comas. Usa el nombre del canal, no el de una persona. Hasta 20 fuentes; cada una con letras minúsculas sin tilde, números, guion o guion bajo (hasta 24 caracteres).';
export const SOURCES_FORMAT_ERROR = 'Revisa la lista: de 1 a 20 fuentes distintas, cada una con a-z, 0-9, guion o guion bajo (hasta 24 caracteres). «otras» está reservada.';
export const SOURCES_SAVED = 'Fuentes guardadas.';
export const PROMO_SAVE_INVALID = 'El servidor no aceptó ese valor. Revisa el formato e inténtalo de nuevo.';
export const SOURCE_MAX_COUNT = 20;
const SOURCE_PATTERN = /^[a-z0-9_-]{1,24}$/;

/** Entero canónico sin signo ni ceros a la izquierda dentro del rango publicado por el servidor; devuelve el mensaje o `null` si es válido. */
export function validateThreshold(raw: string, min: number, max: number): string | null {
  if (!/^[1-9]\d*$/.test(raw)) return thresholdFormatError(min, max);
  const n = Number(raw);
  return n >= min && n <= max ? null : thresholdFormatError(min, max);
}

/** Texto canónico (`a,b,c`) o `null` si la lista no es válida; recorta y pasa a minúsculas lo escrito por la persona. */
export function canonicalSources(raw: string): string | null {
  const list = parseSourceList(raw.toLowerCase());
  if (list.length < 1 || list.length > SOURCE_MAX_COUNT) return null;
  if (new Set(list).size !== list.length) return null;
  if (!list.every((src) => SOURCE_PATTERN.test(src) && src !== 'otras')) return null;
  return list.join(',');
}
