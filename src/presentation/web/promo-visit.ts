/** @implements SC-015-048 */
/**
 * Captura de la visita promocional (015, Bloque G, T2095; REQ-PUB15-003, INV-PUB15-001, H-G1 de `/sati`). La landing no tiene ruta propia: `/` es la lista de mascotas tras `Guard`, y sin sesión
 * `Guard` redirige a `/login` SIN conservar la query. Por eso `App` llama a `capturePromoVisit` durante su PRIMER RENDER (por encima de `Guard`, antes de cualquier efecto de `Navigate`).
 * Un solo `POST /api/public/visits` `{ src }` sin cookie (`credentials: 'omit'`), sin `Referer` (`no-referrer`) y con `X-Argos-Request`; cualquier resultado se ignora en silencio.
 * La guarda de «una sola vez» vive en memoria del módulo (StrictMode y re-render no duplican); no se usa ningún almacenamiento del navegador.
 *
 * @implements REQ-PUB15-003, INV-PUB15-001
 */
const VISITS_PATH = '/api/public/visits';
const SRC_MAX = 64;

export interface PromoVisitEnv {
  readonly pathname: string;
  readonly search: string;
  readonly fetchImpl: typeof fetch;
  /** Reemplaza la URL visible (sin `src`); no navega ni recarga. */
  readonly replaceUrl: (url: string) => void;
}

let captured = false;

export function resetPromoVisitCaptureForTests(): void {
  captured = false;
}

/** `src` recortado a 64 caracteres, o `null` si está ausente o vacío (solo espacios incluido). */
function readSource(params: URLSearchParams): string | null {
  const raw = params.get('src');
  if (raw === null) return null;
  const trimmed = raw.trim().slice(0, SRC_MAX);
  return trimmed === '' ? null : trimmed;
}

export function capturePromoVisit(env: PromoVisitEnv): void {
  if (captured || env.pathname !== '/') return;
  const params = new URLSearchParams(env.search);
  const src = readSource(params);
  if (src === null) return;
  captured = true;
  try {
    void Promise.resolve(
      env.fetchImpl(VISITS_PATH, {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json', 'X-Argos-Request': '1' },
        body: JSON.stringify({ src }),
      }),
    ).catch(() => undefined);
  } catch {
    // Fallo síncrono del cliente: se ignora (no hay UI ni reintento).
  }
  params.delete('src');
  const rest = params.toString();
  try {
    env.replaceUrl(rest === '' ? env.pathname : `${env.pathname}?${rest}`);
  } catch {
    // La URL visible es solo comodidad.
  }
}
