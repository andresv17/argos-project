/**
 * Traductor ÚNICO de errores de la API a texto para la persona (017, Bloque A, T2315; `AD-17-02`, `INV-BUG17-003`, `REQ-BUG17-003`).
 *
 * El texto sale SIEMPRE del catálogo generado vigente (`generated/v42`, unión de los catálogos 004..017 + 020; 020 T2709 añade `ERR-SCENE-NO-PETS`), nunca de `problem.detail` del servidor (H-17-09); así todo código que el servidor
 * puede emitir es traducible (`código servidor ⊆ traducible`). Lo que NO es un código del catálogo (fallo de red, timeout, 502/503/504 con cuerpo que no es `problem+json`, 4xx sin
 * `code` como el 411 de protocolo) usa un TEXTO PROPIO de interfaz que no promete «sin cambios parciales» (puede haberse aplicado) y que no es un código de catálogo.
 * Lo usan `api.ts`, `record-actions.ts`, `user-avatar-api.ts`, `scene-view.ts` y `media-view.ts`.
 *
 * @implements REQ-BUG17-003, INV-BUG17-003, AD-17-02, ERR-INTERNAL-UNEXPECTED
 */
import { ERROR_CATALOG, type ErrorCode } from '../../generated/v42/errors/error-codes.ts';

export type { ErrorCode };

/** ¿Es un código del catálogo vigente? */
export const isCatalogCode = (code: unknown): code is ErrorCode => typeof code === 'string' && Object.prototype.hasOwnProperty.call(ERROR_CATALOG, code);

/** Texto del catálogo vigente para un código (`detailTemplate`). */
export const catalogText = (code: ErrorCode): string => ERROR_CATALOG[code].detailTemplate;

/** Código de interfaz (NO de catálogo) para un fallo sin respuesta utilizable: red, timeout, 502/503/504 o cuerpo que no es `problem+json`. */
export const CLIENT_UNAVAILABLE_CODE = 'CLIENT-UNAVAILABLE';
/** Código de interfaz (NO de catálogo) para un 4xx sin `code` del catálogo (p. ej. 411, 403/404 de plataforma, error de framework). */
export const CLIENT_REJECTED_CODE = 'CLIENT-REJECTED';

/** Texto propio de interfaz (copy ratificado por `/sati`, T2315-copy): no promete «sin cambios parciales» porque la acción pudo haberse aplicado. */
export const UNAVAILABLE_MESSAGE = 'No pudimos confirmar si la acción se completó. Comprueba tu conexión, recarga la pantalla para ver el estado actual y, si hace falta, inténtalo de nuevo.';
/** Texto propio de interfaz para un 4xx sin código del catálogo. */
export const REJECTED_MESSAGE = 'No pudimos completar la solicitud. Recarga la pantalla e inténtalo de nuevo.';

/** Texto propio según el código de interfaz (`undefined` si no es uno de ellos). */
export function interfaceText(code: unknown): string | undefined {
  if (code === CLIENT_UNAVAILABLE_CODE) return UNAVAILABLE_MESSAGE;
  if (code === CLIENT_REJECTED_CODE) return REJECTED_MESSAGE;
  return undefined;
}

/** Texto para la persona a partir del CÓDIGO: el del catálogo vigente; sin código del catálogo, el texto propio de interfaz (nunca el genérico por defecto). */
export function translateCode(code: string | undefined): string {
  if (isCatalogCode(code)) return catalogText(code);
  return interfaceText(code) ?? UNAVAILABLE_MESSAGE;
}
